'use strict'

/*
    Prints how MongoDB answers the queries of the API on the data of bench/seed.js: the plan
    it picks, and how much it reads for what comes back. Run it with `node bench/explain.js`.

    No query is written down here. A case calls the function a request would call, and the
    commands the driver sends for it are the ones that get explained. When a query changes
    in src/, the next run measures the new one.
*/

const { inspect } = require('node:util')
const mongoose = require('mongoose')
const { startSeededDatabase } = require('./seed')
const { connectMongo, disconnectMongo } = require('../src/dbs/init.mongodb')
const { cart } = require('../src/models/cart.model')
const { comment } = require('../src/models/comment.model')
const AccessService = require('../src/services/access.service')
const { findByID } = require('../src/services/apiKey.service')
const CartService = require('../src/services/cart.service')
const CheckoutService = require('../src/services/checkout.service')
const CommentService = require('../src/services/comment.service')
const DiscountService = require('../src/services/discount.service')
const KeyTokenService = require('../src/services/keyToken.service')
const { listUserById } = require('../src/services/notification.service')
const ProductService = require('../src/services/product.service')

// What MongoDB can explain. An insert or a commit has no plan.
const PLANNED = new Set(['aggregate', 'count', 'delete', 'distinct', 'find', 'findAndModify', 'update'])

const UNDO = new Error('undo')

/** What the cases need besides the seed: a cart for every buyer, and a few things to look up */
const prepare = async ({ buyers, heavyBuyer, hotProduct }) => {
    await cart.insertMany(buyers.map(({ id }) => ({
        cart_userID: id,
        cart_products: [{ productId: hotProduct.id, shopId: hotProduct.shopId, quantity: 1 }]
    })))
    const [newest] = await ProductService.findAllProduct({ limit: 1 })
    const [lastOrder] = await CheckoutService.getOrdersByUser({ userId: heavyBuyer.id, limit: 1 })
    return {
        newProductId: newest._id.toString(),
        orderId: lastOrder._id.toString(),
        firstComment: await comment.findOne({ comment_productId: hotProduct.id }).sort({ comment_path: 1 }).lean(),
        keyStore: await KeyTokenService.findUserID(heavyBuyer.id)
    }
}

/*
    [name, call], where the name is the function in src/services/ and the case it is in.
    Together the calls reach every query of the repositories and of the services that hold
    their own. Call services, not repositories: a service brings its own filter and paging,
    and a repository called without its `session` writes where nothing undoes it.
*/
const casesOf = ({
    apiKey, password, shops: [shop], buyers: [buyer], heavyBuyer, hotProduct, discount: { code },
    newProductId, orderId, firstComment, keyStore
}) => {
    const productId = hotProduct.id
    const userId = buyer.id
    const parentId = firstComment._id
    const content = 'A comment'
    return [
        ['apiKey.findByID', () => findByID(apiKey)],
        ['keyToken.findPublicKey', () => KeyTokenService.findPublicKey(heavyBuyer.id)],
        ['keyToken.findUserID', () => KeyTokenService.findUserID(heavyBuyer.id)],
        ['access.logIn', () => AccessService.logIn({ email: heavyBuyer.email, password })],
        ['access.signUp', () => AccessService.signUp({ name: 'New', email: 'new@bench.example', password })],
        ['access.handleRefreshToken', () => AccessService.handleRefreshToken({
            keyStore, user: { userID: heavyBuyer.id, email: heavyBuyer.email }, refreshToken: keyStore.refreshToken
        })],
        ['access.logOut', () => AccessService.logOut({ keyStore })],

        ['product.findAllProduct, newest first', () => ProductService.findAllProduct({})],
        ['product.findAllProduct, page 1000', () => ProductService.findAllProduct({ page: 1000 })],
        ['product.findAllProduct, oldest first', () => ProductService.findAllProduct({ sort: 'oldest' })],
        ['product.findAllPublishForShop', () => ProductService.findAllPublishForShop({ product_shop: shop.id })],
        ['product.findAllDraftForShop', () => ProductService.findAllDraftForShop({ product_shop: shop.id })],
        ['product.searchProductsByKeyword, common word', () => ProductService.searchProductsByKeyword({ keySearch: 'lamp' })],
        ['product.searchProductsByKeyword, two words', () => ProductService.searchProductsByKeyword({ keySearch: 'warm lamp' })],
        ['product.searchProductsByKeyword, rare word', () => ProductService.searchProductsByKeyword({ keySearch: 'aurora' })],
        ['product.findProduct', () => ProductService.findProduct({ product_id: productId })],
        ['product.unPublishProductByShop', () => ProductService.unPublishProductByShop({ product_shop: shop.id, product_id: productId })],
        ['product.updateProduct', () => ProductService.updateProduct({
            product_shop: shop.id,
            product_id: productId,
            payload: { product_name: 'New name', product_quantity: 1, product_attributes: { size: 'M' } }
        })],

        ['discount.getAllDiscountCodeByShop', () => DiscountService.getAllDiscountCodeByShop({ shopId: shop.id })],
        ['discount.getAllDiscountAvailableWithProduct', () => DiscountService.getAllDiscountAvailableWithProduct({ code, shopId: shop.id })],
        ['discount.deleteDiscount', () => DiscountService.deleteDiscount({ shopId: shop.id, codeId: code })],

        ['cart.getCart', () => CartService.getCart({ userId })],
        ['cart.addToCart, product not in it yet', () => CartService.addToCart({ userId, productId: newProductId })],
        ['cart.updateQuantity', () => CartService.updateQuantity({ userId, productId, quantity: 2 })],
        ['cart.deleteFromCart', () => CartService.deleteFromCart({ userId, productId })],

        ['checkout.orderByUser', () => CheckoutService.orderByUser({
            userId, discounts: [{ shopId: shop.id, codeId: code }], address: '1 Bench Street'
        })],
        ['checkout.getOrdersByUser, heavy buyer', () => CheckoutService.getOrdersByUser({ userId: heavyBuyer.id })],
        ['checkout.getOrdersByUser, heavy buyer, page 500', () => CheckoutService.getOrdersByUser({ userId: heavyBuyer.id, page: 500 })],
        ['checkout.getOrdersByUser, ordinary buyer', () => CheckoutService.getOrdersByUser({ userId })],
        ['checkout.getOneOrderByUser', () => CheckoutService.getOneOrderByUser({ userId: heavyBuyer.id, orderId })],

        ['comment.getCommentByParentId, top comments', () => CommentService.getCommentByParentId({ productId })],
        ['comment.getCommentByParentId, replies of one', () => CommentService.getCommentByParentId({ productId, parentId })],
        ['comment.createComment, top comment', () => CommentService.createComment({ productId, userId, content })],
        ['comment.createComment, reply to the first', () => CommentService.createComment({ productId, userId, content, parentId })],
        ['comment.deleteComment, the first', () => CommentService.deleteComment({ commentId: parentId, productId, userId: shop.id })],

        ['notification.listUserById, heavy buyer', () => listUserById({ userId: heavyBuyer.id })],
        ['notification.listUserById, heavy buyer, one type', () => listUserById({ userId: heavyBuyer.id, type: 'SHOP-01' })],
        ['notification.listUserById, ordinary buyer', () => listUserById({ userId })]
    ]
}

/**
 * Runs `work` for real and answers with the commands it sent. What it wrote is undone, so
 * every case meets the same data, and a document it deletes is there again to be explained.
 */
const commandsOf = async (work) => {
    const { connection } = mongoose
    const client = connection.getClient()
    const commands = []
    const listen = ({ commandName, command }) => {
        if (PLANNED.has(commandName)) commands.push({ commandName, command })
    }
    client.on('commandStarted', listen)
    try {
        await connection.transaction(async session => {
            // A service with a transaction of its own runs it in this one, and stops where it would
            // commit. What it does after that, such as sending a notice, does not happen.
            connection.transaction = async (inner) => {
                await inner(session)
                throw UNDO
            }
            await work()
            throw UNDO
        })
    } catch (error) {
        if (error !== UNDO) throw error
    } finally {
        delete connection.transaction
        client.off('commandStarted', listen)
    }
    return commands
}

/** The stages in the order they run: `IXSCAN { user: 1 } > FETCH` */
const stagesOf = ({ stage, keyPattern, inputStage, inputStages = inputStage ? [inputStage] : [] }) => {
    // The EXPRESS stages, for a lookup by one unique key, give the pattern as text already
    const keys = typeof keyPattern === 'object' ? inspect(keyPattern, { breakLength: Infinity }) : keyPattern
    const own = keys ? `${stage} ${keys}` : stage
    // A search for two words scans the same index twice. Naming it once is enough.
    const inputs = [...new Set(inputStages.map(stagesOf))]
    return inputs.length ? `${inputs.join(' + ')} > ${own}` : own
}

/** How many documents a write is for, which `nReturned` does not say. Undefined for a read. */
const matchedBy = ({ nMatched, nWouldModify, nWouldDelete, inputStage }) =>
    nMatched ?? (nWouldModify || nWouldDelete) ?? (inputStage && matchedBy(inputStage))

const explain = async ({ commandName, command }) => {
    // The session and the transaction are not part of the query
    const { lsid, txnNumber, autocommit, startTransaction, $clusterTime, $db, ...query } = command
    const { db } = mongoose.connection
    const { queryPlanner: { winningPlan }, executionStats } = await db.command({ explain: query, verbosity: 'executionStats' })
    const collection = command[commandName]
    return {
        command: `${commandName} ${collection}`,
        stored: await db.collection(collection).estimatedDocumentCount(),
        keys: executionStats.totalKeysExamined,
        docs: executionStats.totalDocsExamined,
        returned: matchedBy(executionStats.executionStages) ?? executionStats.nReturned,
        // A count runs in the newer engine of MongoDB, which puts the plan one level down
        plan: stagesOf(winningPlan.queryPlan ?? winningPlan)
    }
}

const print = (rows) => {
    const table = [
        ['Query', 'Command', 'Stored', 'Keys', 'Docs', 'Returned', 'Plan'],
        ...rows.map(({ name, command, stored, keys, docs, returned, plan }) =>
            [name, command, ...[stored, keys, docs, returned].map(count => count.toLocaleString('en-US')), plan])
    ]
    const widths = table[0].map((_, i) => Math.max(...table.map(cells => cells[i].length)))
    for (const cells of table) {
        // Text lines up on the left, the four numbers on the right
        const line = cells.map((cell, i) => i > 1 && i < 6 ? cell.padStart(widths[i]) : cell.padEnd(widths[i]))
        console.log(line.join('  ').trimEnd())
    }
}

const run = async () => {
    // Hands the session of a transaction to every query inside it, also to one that takes none
    mongoose.set('transactionAsyncLocalStorage', true)
    const seeded = await startSeededDatabase()
    try {
        // The driver reports its commands only when it is told to before it connects
        await disconnectMongo()
        process.env.MONGODB_URI = `${seeded.uri}&monitorCommands=true`
        await connectMongo()

        const rows = []
        for (const [name, work] of casesOf({ ...seeded, ...await prepare(seeded) })) {
            const commands = await commandsOf(work)
            if (!commands.length) throw new Error(`${name} sent no query`)
            for (const [i, command] of commands.entries()) {
                rows.push({ name: i ? '' : name, ...await explain(command) })
            }
        }

        const { version } = await mongoose.connection.db.admin().serverInfo()
        console.log(`MongoDB ${version}`)
        console.log('Stored: documents in the collection. Keys, Docs: read to answer. Returned: given back by a read, matched by a write.\n')
        print(rows)
    } finally {
        await seeded.stop()
    }
}

run().catch(error => {
    console.error(error)
    process.exit(1)
})
