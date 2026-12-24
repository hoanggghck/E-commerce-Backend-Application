'use strict'

/*
    Fills a MongoDB in memory with enough data to make a slow query show.
    The other bench scripts call startSeededDatabase(). `node bench/seed.js` runs it alone
    and prints what was stored.

    Every value comes from the position of its document, never from chance, so each run
    stores the same data. A number measured before a change and a number measured after it
    are then numbers about the same thing.
*/

const bcrypt = require('bcrypt')
const mongoose = require('mongoose')
const { MongoMemoryReplSet } = require('mongodb-memory-server')
const slugify = require('slugify')
const { createTokenPair } = require('../src/auth/authUtils')
const { connectMongo, disconnectMongo } = require('../src/dbs/init.mongodb')
const { comment } = require('../src/models/comment.model')
const { discount, ENUM_DISCOUNT_APPLIES_TO, ENUM_DISCOUNT_TYPE } = require('../src/models/discount.model')
const { discountUsage } = require('../src/models/discountUsage.model')
const { inventory } = require('../src/models/inventory.model')
const keyTokenModel = require('../src/models/keyToken.model')
const { notification } = require('../src/models/notification.model')
const { order } = require('../src/models/order.model')
const { product, clothing, electronic, furniture } = require('../src/models/product.model')
const shopModel = require('../src/models/shop.model')
const { createApiKey } = require('../src/services/apiKey.service')
const { generateToken } = require('../src/utils/token')
// Nothing is stored in it, but its indexes are built as in the server
require('../src/models/cart.model')

const { ObjectId } = mongoose.Types

const SIZE = {
    shops: 200,
    buyers: 1000,
    products: 100000,
    comments: 10000,
    discountUses: 50000,
    heavyOrders: 50000,
    heavyNotifications: 50000
}

const BATCH = 5000
const PASSWORD = 'bench-password'
const DISCOUNT_CODE = 'BENCH50K'
// Enough that a load run never sells a product out
const STOCK = 10000
// One top comment and its replies
const THREAD = 5
// The first published product of the first shop, which also owns the discount code
const HOT_PRODUCT = SIZE.shops
const START = new Date('2026-01-01T00:00:00Z')
const FAR_AWAY = new Date('2099-01-01T00:00:00Z')
const MINUTE = 60000

const ADJECTIVES = ['warm', 'quiet', 'bright', 'soft', 'solid', 'light', 'tall', 'narrow', 'round', 'smooth',
    'simple', 'modern', 'classic', 'compact', 'sturdy', 'slim', 'wide', 'deep', 'clean', 'bold']
const NOUNS = ['lamp', 'chair', 'table', 'shelf', 'sofa', 'desk', 'jacket', 'shirt', 'scarf', 'coat', 'dress', 'boots',
    'phone', 'radio', 'speaker', 'camera', 'laptop', 'monitor', 'keyboard', 'clock', 'mirror', 'rug', 'bench', 'cabinet', 'drawer']
const COLORS = ['red', 'blue', 'green', 'black', 'white', 'grey', 'yellow', 'brown']
const MATERIALS = ['oak', 'steel', 'cotton', 'wool', 'glass', 'leather', 'linen', 'pine']
const BRANDS = ['Acme', 'Northwind', 'Umbra', 'Fjord', 'Kestrel', 'Lumen', 'Maple', 'Orbit']
const SIZES = ['S', 'M', 'L', 'XL']
const PRODUCT_TYPES = ['Electronic', 'Clothing', 'Furniture']
const NOTIFICATION_TYPES = ['ORDER-01', 'ORDER-02', 'PROMOTION-01', 'SHOP-01']
const ORDER_STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled']

/** A number that looks picked by chance but depends only on `i` and `salt` */
const spread = (i, salt = 0) => {
    let n = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)
    n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d)
    n = Math.imul(n ^ (n >>> 12), 0x297a2d39)
    return (n ^ (n >>> 15)) >>> 0
}

const pick = (list, i, salt) => list[spread(i, salt) % list.length]
const minutesAfterStart = (minutes) => new Date(START.getTime() + minutes * MINUTE)
const stamps = (createdAt, updatedAt = createdAt) => ({ createdAt, updatedAt, __v: 0 })

function* batches(count) {
    for (let start = 0; start < count; start += BATCH) yield [start, Math.min(start + BATCH, count)]
}

const checked = new Set()

/** Sends documents straight to the collection. The driver skips the schema, so the first of each model is checked here. */
const store = async (Model, docs) => {
    if (!docs.length) return
    if (!checked.has(Model)) {
        checked.add(Model)
        await new Model(docs[0]).validate()
    }
    await Model.collection.insertMany(docs, { ordered: false })
}

/** Shops and buyers are the same kind of account. Each one is logged in, so every private route can be called. */
const seedAccounts = async () => {
    // One hash for all: hashing 1,201 passwords would take longer than the rest of the seed
    const password = await bcrypt.hash(PASSWORD, 10)
    const emails = [
        ...Array.from({ length: SIZE.shops }, (_, i) => `shop-${i}@bench.example`),
        ...Array.from({ length: SIZE.buyers }, (_, i) => `buyer-${i}@bench.example`),
        'heavy-buyer@bench.example'
    ]
    const accounts = []
    const shops = []
    const keys = []
    for (const email of emails) {
        const _id = new ObjectId()
        const { privateKey, publicKey } = generateToken()
        const tokens = await createTokenPair({ userID: _id, email }, publicKey, privateKey)
        accounts.push({ _id, id: _id.toString(), email, accessToken: tokens.accessToken })
        shops.push({
            _id,
            name: email.split('@')[0],
            email,
            password,
            status: 'inactive',
            verify: false,
            roles: ['SHOP'],
            ...stamps(START)
        })
        keys.push({
            user: _id,
            publicKey,
            privateKey,
            refreshTokensUsed: [],
            refreshToken: tokens.refreshToken,
            ...stamps(START)
        })
    }
    await store(shopModel, shops)
    await store(keyTokenModel, keys)
    return {
        shops: accounts.slice(0, SIZE.shops),
        buyers: accounts.slice(SIZE.shops, -1),
        heavyBuyer: accounts.at(-1)
    }
}

const attributesOf = (type, i) => {
    const brand = pick(BRANDS, i, 3)
    const material = pick(MATERIALS, i, 4)
    const size = pick(SIZES, i, 5)
    if (type === 'Electronic') return { manufacturer: brand, model: `M-${i}`, color: pick(COLORS, i, 6) }
    if (type === 'Clothing') return { brand, size, meterial: material }
    return { manufacturer: brand, brand, meterial: material, size }
}

/**
 * A product is three documents with one id: its attributes, the product, its stock.
 * Every shop gets the same number of products, and one in ten of them is a draft.
 */
const seedProducts = async (shops) => {
    const attributeModels = { Electronic: electronic, Clothing: clothing, Furniture: furniture }
    const catalog = []
    let hotProduct

    for (const [start, end] of batches(SIZE.products)) {
        const products = []
        const inventories = []
        const attributes = { Electronic: [], Clothing: [], Furniture: [] }

        for (let i = start; i < end; i++) {
            const _id = new ObjectId()
            const shop = shops[i % SIZE.shops]
            // Counted per shop, so that every shop has drafts
            const isPublish = Math.floor(i / SIZE.shops) % 10 !== 0
            const type = pick(PRODUCT_TYPES, i, 0)
            const adjective = pick(ADJECTIVES, i, 1)
            const noun = pick(NOUNS, i, 2)
            const name = `${adjective} ${noun} ${i}`
            const price = 5 + spread(i, 7) % 496
            const product_attributes = attributesOf(type, i)
            const createdAt = minutesAfterStart(i)
            // Products are not updated in the order they were made, so the two sort orders differ
            const updatedAt = minutesAfterStart(i + spread(i, 8) % SIZE.products)

            attributes[type].push({ _id, ...product_attributes, product_shop: shop._id, ...stamps(createdAt, updatedAt) })
            products.push({
                _id,
                product_name: name,
                product_thumb: `https://img.bench.example/${i}.jpg`,
                // One product in a thousand carries a rare word, for a search with few matches
                product_description: `A ${adjective} ${noun} by ${pick(BRANDS, i, 3)}${i % 1000 === 0 ? ', aurora edition' : ''}`,
                product_price: price,
                product_quantity: STOCK,
                product_type: type,
                product_shop: shop._id,
                product_attributes,
                product_slug: slugify(name, { lower: true }),
                product_rating: 3 + spread(i, 9) % 21 / 10,
                product_variations: [],
                isDraft: !isPublish,
                isPublish,
                ...stamps(createdAt, updatedAt)
            })
            inventories.push({
                inven_productId: _id,
                inven_location: 'unKnown',
                inven_stock: STOCK,
                inven_shopId: shop._id,
                ...stamps(createdAt)
            })

            if (i === HOT_PRODUCT) hotProduct = { id: _id.toString(), shopId: shop.id }
            if (isPublish && catalog.length < 1000) catalog.push({ _id, name, price, shopId: shop._id })
        }

        await Promise.all([
            store(product, products),
            store(inventory, inventories),
            ...PRODUCT_TYPES.map(type => store(attributeModels[type], attributes[type]))
        ])
    }
    return { hotProduct, catalog }
}

/** One long thread on the hot product, numbered as a nested set the way comment.service.js does */
const seedComments = async ({ hotProduct, buyers }) => {
    const productId = new ObjectId(hotProduct.id)
    let parentId
    for (const [start, end] of batches(SIZE.comments)) {
        const comments = []
        for (let i = start; i < end; i++) {
            const _id = new ObjectId()
            const reply = i % THREAD
            const first = Math.floor(i / THREAD) * THREAD * 2
            if (!reply) parentId = _id
            const left = reply ? first + reply * 2 : first + 1
            comments.push({
                _id,
                comment_productId: productId,
                comment_userId: buyers[spread(i) % buyers.length]._id,
                comment_content: `Comment ${i} on the ${pick(ADJECTIVES, i, 1)} one`,
                comment_left: left,
                comment_right: reply ? left + 1 : first + THREAD * 2,
                comment_parentId: reply ? parentId : null,
                isDeleted: false,
                ...stamps(minutesAfterStart(i))
            })
        }
        await store(comment, comments)
    }
}

/** One code that many buyers used. Its limits are far away, so a load run is never refused by them. */
const seedDiscount = async ({ shop, buyers }) => {
    const _id = new ObjectId()
    await store(discount, [{
        _id,
        discount_name: 'Bench sale',
        discount_description: 'Ten percent off, used many times',
        discount_type: ENUM_DISCOUNT_TYPE.percentage,
        discount_value: 10,
        discount_code: DISCOUNT_CODE,
        discount_start_date: START,
        discount_end_date: FAR_AWAY,
        discount_max_use: 1000000,
        discount_use_count: SIZE.discountUses,
        discount_max_user_per_use: 1000000,
        discount_min_order_value: 0,
        discount_shopid: shop._id,
        discount_is_active: true,
        discount_applies_to: ENUM_DISCOUNT_APPLIES_TO.all,
        discount_product_ids: [],
        ...stamps(START)
    }])
    for (const [start, end] of batches(SIZE.discountUses)) {
        await store(discountUsage, Array.from({ length: end - start }, (_, i) => ({
            usage_discountId: _id,
            usage_userId: buyers[(start + i) % buyers.length]._id,
            ...stamps(START)
        })))
    }
    return { code: DISCOUNT_CODE, shopId: shop.id }
}

/*
    Orders and notifications are stored in turns: one for the heavy buyer, one for an ordinary
    buyer. With the heavy buyer alone in the collection, walking it by _id would answer the
    history query as well as any index, and the measurement would say nothing.
*/
const ownerOf = (i, { heavyBuyer, buyers }) => i % 2 ? buyers[(i >> 1) % buyers.length] : heavyBuyer

const seedOrders = async ({ catalog, ...accounts }) => {
    for (const [start, end] of batches(SIZE.heavyOrders * 2)) {
        const orders = []
        for (let i = start; i < end; i++) {
            const item = catalog[spread(i) % catalog.length]
            const quantity = 1 + spread(i, 1) % 3
            const priceRaw = item.price * quantity
            orders.push({
                _id: new ObjectId(),
                order_userId: ownerOf(i, accounts)._id,
                order_checkout: { totalPrice: priceRaw, feeShip: 0, totalDiscount: 0, totalCheckout: priceRaw },
                order_shops: [{
                    shopId: item.shopId,
                    codeId: null,
                    priceRaw,
                    discount: 0,
                    priceApplyDiscount: priceRaw,
                    item_products: [{ productId: item._id, name: item.name, price: item.price, quantity }]
                }],
                order_address: `${1 + spread(i, 2) % 99} Bench Street`,
                order_status: pick(ORDER_STATUSES, i, 3),
                ...stamps(minutesAfterStart(i))
            })
        }
        await store(order, orders)
    }
}

const seedNotifications = async ({ shops, ...accounts }) => {
    for (const [start, end] of batches(SIZE.heavyNotifications * 2)) {
        const notifications = []
        for (let i = start; i < end; i++) {
            notifications.push({
                _id: new ObjectId(),
                noti_type: pick(NOTIFICATION_TYPES, i, 0),
                noti_senderId: pick(shops, i, 1)._id,
                noti_receiveId: ownerOf(i, accounts)._id,
                noti_content: `Notification ${i}`,
                noti_options: {},
                ...stamps(minutesAfterStart(i))
            })
        }
        await store(notification, notifications)
    }
}

// Callers send requests, so they get ids as text and tokens, not documents
const forCaller = ({ id, email, accessToken }) => ({ id, email, accessToken })

/**
 * Starts a MongoDB in memory, connects the app's models to it and stores the data.
 * Answers with what a bench script needs to send requests, and `stop()` to end it.
 */
const startSeededDatabase = async () => {
    // Hard rule 2: this writes several hundred thousand documents, so it only talks to a server it started itself
    if (mongoose.connection.readyState !== 0) {
        throw new Error('bench/seed.js starts its own MongoDB in memory, but something is connected already.')
    }
    // The dates of the data are fixed, so MongoDB would remove the notifications as too old during a run
    const args = ['--setParameter', 'ttlMonitorEnabled=false']
    const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger', args } })
    const stop = async () => {
        await disconnectMongo()
        await mongo.stop()
    }

    try {
        process.env.MONGODB_URI = mongo.getUri()
        await connectMongo()

        const apiKey = (await createApiKey()).key
        const { shops, buyers, heavyBuyer } = await seedAccounts()
        const { hotProduct, catalog } = await seedProducts(shops)
        await seedComments({ hotProduct, buyers })
        const discountCode = await seedDiscount({ shop: shops[0], buyers })
        await seedOrders({ catalog, heavyBuyer, buyers })
        await seedNotifications({ shops, heavyBuyer, buyers })

        return {
            uri: mongo.getUri(),
            apiKey,
            password: PASSWORD,
            shops: shops.map(forCaller),
            buyers: buyers.map(forCaller),
            heavyBuyer: forCaller(heavyBuyer),
            hotProduct,
            discount: discountCode,
            stop
        }
    } catch (error) {
        await stop()
        throw error
    }
}

/** Counts what is in the database now, so the lines below are read from it and not from SIZE */
const report = async ({ heavyBuyer, hotProduct, discount: code }) => {
    const [perShop] = await product.aggregate([
        { $group: { _id: '$product_shop', products: { $sum: 1 } } },
        { $group: { _id: null, shops: { $sum: 1 }, least: { $min: '$products' }, most: { $max: '$products' } } }
    ])
    const { _id: discountId } = await discount.findOne({ discount_code: code.code }).select('_id').lean()
    return [
        ['accounts', await shopModel.countDocuments()],
        ['key stores', await keyTokenModel.countDocuments()],
        ['products', await product.countDocuments()],
        ['  published', await product.countDocuments({ isPublish: true })],
        ['  drafts', await product.countDocuments({ isDraft: true })],
        ['  shops that own them', perShop.shops],
        ['  fewest in one shop', perShop.least],
        ['  most in one shop', perShop.most],
        ['attribute documents', await electronic.countDocuments() + await clothing.countDocuments() + await furniture.countDocuments()],
        ['inventories', await inventory.countDocuments()],
        ['comments on the hot product', await comment.countDocuments({ comment_productId: hotProduct.id })],
        ['  top comments', await comment.countDocuments({ comment_productId: hotProduct.id, comment_parentId: null })],
        [`uses of ${code.code}`, await discountUsage.countDocuments({ usage_discountId: discountId })],
        ['orders', await order.countDocuments()],
        ['  of the heavy buyer', await order.countDocuments({ order_userId: heavyBuyer.id })],
        ['notifications', await notification.countDocuments()],
        ['  of the heavy buyer', await notification.countDocuments({ noti_receiveId: heavyBuyer.id })]
    ]
}

const run = async () => {
    const startedAt = Date.now()
    const seeded = await startSeededDatabase()
    try {
        console.log(`Seeded in ${((Date.now() - startedAt) / 1000).toFixed(1)} s`)
        for (const [label, count] of await report(seeded)) {
            console.log(`${label.padEnd(30)}${count.toLocaleString('en-US').padStart(9)}`)
        }
    } finally {
        await seeded.stop()
    }
}

if (require.main === module) {
    run().catch(error => {
        console.error(error)
        process.exit(1)
    })
}

module.exports = { startSeededDatabase, SIZE }
