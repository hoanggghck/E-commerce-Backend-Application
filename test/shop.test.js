'use strict'

const assert = require('node:assert/strict')
const { describe, it } = require('node:test')
const { useDatabase, call, signUp, addProduct, addDiscount } = require('./helper')
const { comment } = require('../src/models/comment.model')
const { inventory } = require('../src/models/inventory.model')
const CommentService = require('../src/services/comment.service')

describe('products', () => {
    useDatabase()

    it('creates every type together with its stock', async () => {
        const shop = await signUp()
        for (const [type, attributes] of [['Electronic', { manufacturer: 'A' }], ['Clothing', { brand: 'B' }], ['Furniture', { manufacturer: 'C' }]]) {
            const created = await addProduct(shop, { product_type: type, product_attributes: attributes, product_quantity: 7 })
            assert.equal((await inventory.findOne({ inven_productId: created._id })).inven_stock, 7)
        }
    })

    it('refuses an unknown type and leaves nothing behind when a product is invalid', async () => {
        const shop = await signUp()
        const create = (fields) => call('post', '/product/create', {
            shop,
            body: { product_name: 'X', product_thumb: 'x', product_price: 1, product_quantity: 1, product_type: 'Electronic', product_attributes: { manufacturer: 'A' }, ...fields }
        })
        const before = await inventory.countDocuments()
        assert.equal((await create({ product_type: 'constructor' })).status, 400)
        assert.equal((await create({ product_price: -1 })).status, 400)
        assert.equal((await create({ product_attributes: {} })).status, 400)
        assert.equal(await inventory.countDocuments(), before)
    })

    it('shows a product to buyers only while it is published', async () => {
        const shop = await signUp()
        const { _id } = await addProduct(shop, { product_name: 'Telescope' }, false)
        const status = async () => (await call('get', `/product/get/${_id}`)).status
        const found = async () => (await call('get', '/product/search/telescope')).body.metadata.length
        assert.equal(await status(), 404)
        assert.equal(await found(), 0)
        await call('post', `/product/publish/${_id}`, { shop })
        assert.equal(await status(), 200)
        assert.equal(await found(), 1)
        assert.equal((await call('get', '/product/publish/all', { shop })).body.metadata.length, 1)
        assert.equal((await call('get', '/product/draft/all', { shop })).body.metadata.length, 0)
        await call('post', `/product/unpublish/${_id}`, { shop })
        assert.equal(await status(), 404)
    })

    it('updates only what was sent, and the stock with it', async () => {
        const shop = await signUp()
        const { _id } = await addProduct(shop)
        const { status, body } = await call('patch', `/product/update/${_id}`, {
            shop,
            body: { product_name: 'Blue Lamp', product_quantity: 0, product_attributes: { color: 'blue' } }
        })
        assert.equal(status, 200)
        assert.equal(body.metadata.product_slug, 'blue-lamp')
        assert.equal(body.metadata.product_price, 100)
        assert.equal(body.metadata.product_quantity, 0)
        assert.deepEqual(body.metadata.product_attributes, { manufacturer: 'Acme', color: 'blue' })
        assert.equal((await inventory.findOne({ inven_productId: _id })).inven_stock, 0)
    })

    it('keeps other shops away from a product', async () => {
        const [owner, other] = [await signUp(), await signUp()]
        const { _id } = await addProduct(owner)
        assert.equal((await call('patch', `/product/update/${_id}`, { shop: other, body: { product_price: 1 } })).status, 404)
        assert.equal((await call('post', `/product/unpublish/${_id}`, { shop: other })).status, 404)
    })

    it('shows only the fields of a card in the public list and the search', async () => {
        const shop = await signUp()
        await addProduct(shop, { product_name: 'Periscope' })
        const fields = ['_id', 'product_name', 'product_price', 'product_rating', 'product_shop', 'product_slug', 'product_thumb']
        for (const path of ['/product/get', '/product/search/periscope']) {
            const [first] = (await call('get', path)).body.metadata
            assert.equal(first.product_name, 'Periscope')
            assert.deepEqual(Object.keys(first).sort(), fields)
        }
    })

    it('checks ids and pages', async () => {
        assert.equal((await call('get', '/product/get/123')).status, 400)
        assert.equal((await call('get', '/product/get?limit=0')).status, 400)
        assert.equal((await call('get', '/product/get?limit=1&page=1')).body.metadata.length, 1)
    })

    it('creates, lists and deletes discount codes', async () => {
        const shop = await signUp()
        const { _id } = await addProduct(shop)
        assert.equal((await addDiscount(shop, { code: 'ten' })).status, 201)
        assert.equal((await addDiscount(shop)).status, 409)
        assert.equal((await addDiscount(shop, { code: 'BAD', value: 101 })).status, 400)
        assert.equal((await addDiscount(shop, { code: 'BAD', endDate: new Date(0) })).status, 400)
        assert.equal((await call('get', '/discount', { shop })).body.metadata.length, 1)
        const products = await call('get', `/discount/list-product-code?code=TEN&shopId=${shop.id}`)
        assert.deepEqual(products.body.metadata.map(p => p._id), [_id])
        assert.equal((await call('delete', '/discount', { shop, body: { codeId: 'TEN' } })).status, 200)
        assert.equal((await call('get', '/discount', { shop })).body.metadata.length, 0)
    })

    it('refuses a discount code whose products are not a list of ids', async () => {
        const shop = await signUp()
        for (const productIds of ['abc', null, {}, ['abc']]) {
            assert.equal((await addDiscount(shop, { productIds })).status, 400, JSON.stringify(productIds))
        }
        assert.equal((await call('get', '/discount', { shop })).body.metadata.length, 0)
    })

    it('works out a discount from database prices', async () => {
        const [shop, buyer] = [await signUp(), await signUp()]
        const cheap = await addProduct(shop, { product_price: 20 })
        const dear = await addProduct(shop, { product_price: 100 })
        const amount = (codeId) => call('post', '/discount/amount', {
            shop: buyer,
            body: { codeId, shopId: shop.id, products: [{ productId: cheap._id, quantity: 2, price: 1 }, { productId: dear._id, quantity: 1 }] }
        })
        await addDiscount(shop)
        await addDiscount(shop, { code: 'ONE', applieTo: 'specific', productIds: [cheap._id], value: 50 })
        await addDiscount(shop, { code: 'HUGE', type: 'fixed_amount', value: 9999 })
        await addDiscount(shop, { code: 'MIN', minOrderValue: 141 })
        assert.deepEqual((await amount('TEN')).body.metadata, { totalOrder: 140, discount: 14, totalPrice: 126 })
        assert.equal((await amount('ONE')).body.metadata.discount, 20)
        assert.equal((await amount('HUGE')).body.metadata.totalPrice, 0)
        assert.equal((await amount('MIN')).status, 400)
        assert.equal((await amount('NONE')).status, 404)
    })

    it('keeps a comment thread in order, also when replies arrive together', async () => {
        const [shop, reader] = [await signUp(), await signUp()]
        const productId = (await addProduct(shop))._id
        const write = async (content, parentId) => (await call('post', '/comment', { shop: reader, body: { productId, content, parentId } })).body.metadata
        const root = await write('root')
        const replies = await Promise.all(['a', 'b', 'c', 'd'].map(text => write(text, root._id)))
        const below = await write('below a', replies[0]._id)
        const other = await write('second root')

        const read = async (parentId = '') => (await call('get', `/comment?productId=${productId}&parentId=${parentId}`, { shop: reader })).body.metadata
        assert.equal((await read(root._id)).length, 5)
        const ids = (comments) => comments.map(c => c._id)
        const inOrder = ids(replies).sort().flatMap(id => id === replies[0]._id ? [id, below._id] : [id])
        assert.deepEqual(ids(await read(root._id)), inOrder)
        assert.deepEqual(ids(await read(replies[0]._id)), [below._id])
        assert.deepEqual(ids(await read()), [root._id, other._id])

        const stranger = await signUp()
        const remove = (login, commentId) => call('delete', '/comment', { shop: login, body: { productId, commentId } })
        assert.equal((await remove(stranger, replies[0]._id)).status, 403)
        assert.equal((await remove(reader, replies[0]._id)).body.metadata.deletedCount, 2)
        assert.equal((await read(root._id)).length, 3)
        assert.equal((await remove(shop, other._id)).status, 200)
        assert.deepEqual(ids(await read()), [root._id])
        assert.deepEqual(ids(await read(root._id)), inOrder.filter(id => ![replies[0]._id, below._id].includes(id)))
    })

    it('leaves no reply behind when its thread is deleted at the same moment', async () => {
        const shop = await signUp()
        const productId = (await addProduct(shop))._id
        const send = (method, body) => call(method, '/comment', { shop, body: { productId, ...body } })
        for (let round = 0; round < 5; round++) {
            const top = (await send('post', { content: 'top' })).body.metadata
            const middle = (await send('post', { content: 'middle', parentId: top._id })).body.metadata
            const [removed, ...replies] = await Promise.all([
                send('delete', { commentId: top._id }),
                ...Array.from({ length: 5 }, () => send('post', { content: 'late', parentId: middle._id }))
            ])
            assert.equal(removed.status, 200)
            assert.ok(replies.every(({ status }) => [201, 404].includes(status)))
            assert.equal(await comment.countDocuments({ comment_productId: productId }), 0)
        }
    })

    it('gives comments from before the paths their place in the thread', async () => {
        const shop = await signUp()
        const oldThread = async () => {
            const productId = (await addProduct(shop))._id
            const write = async (content, parentId) => (await call('post', '/comment', { shop, body: { productId, content, parentId } })).body.metadata._id
            const root = await write('root')
            const first = await write('first', root)
            const last = await write('last', root)
            const below = await write('below first', first)
            // What the older code stored
            for (const [id, left, right] of [[root, 1, 8], [first, 2, 5], [below, 3, 4], [last, 6, 7]]) {
                await comment.updateOne({ _id: id }, { $set: { comment_left: left, comment_right: right }, $unset: { comment_path: '' } }, { strict: false })
            }
            const read = async (parentId) => (await call('get', `/comment?productId=${productId}&parentId=${parentId}`, { shop })).body.metadata.map(c => c._id)
            return { productId, write, read, root, first, last, below }
        }
        const left = (productId) => comment.countDocuments({ comment_productId: productId, $or: [{ comment_path: null }, { comment_left: { $exists: true } }] })

        const used = await oldThread()
        const reply = await used.write('new', used.first)
        assert.deepEqual(await used.read(used.root), [used.first, used.below, reply, used.last])
        assert.equal(await left(used.productId), 0)

        const listed = await oldThread()
        assert.deepEqual(await listed.read(listed.first), [listed.below])

        const deleted = await oldThread()
        const { body } = await call('delete', '/comment', { shop, body: { productId: deleted.productId, commentId: deleted.first } })
        assert.equal(body.metadata.deletedCount, 2)

        const unused = await oldThread()
        assert.equal(await CommentService.addOldPaths(), 1)
        assert.equal(await CommentService.addOldPaths(), 0)
        assert.equal(await left(unused.productId), 0)
        assert.deepEqual(await unused.read(unused.root), [unused.first, unused.below, unused.last])
    })
})
