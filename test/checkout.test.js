'use strict'

const assert = require('node:assert/strict')
const { describe, it } = require('node:test')
const { useDatabase, call, signUp, addProduct, addDiscount } = require('./helper')
const { inventory } = require('../src/models/inventory.model')
const { product } = require('../src/models/product.model')
const { discount } = require('../src/models/discount.model')
const { discountUsage } = require('../src/models/discountUsage.model')
const DiscountService = require('../src/services/discount.service')

const add = (shop, productId, quantity = 1) => call('post', '/cart', { shop, body: { productId, quantity } })
const order = (shop, discounts) => call('post', '/checkout/order', { shop, body: { address: '1 Main Street', discounts } })
/** For what happens after the answer was sent */
const eventually = async (read, expected) => {
    for (let i = 0; i < 100 && await read() !== expected; i++) await new Promise(resolve => setTimeout(resolve, 20))
    assert.equal(await read(), expected)
}
const stockOf = async (id) => (await inventory.findOne({ inven_productId: id })).inven_stock

describe('cart and checkout', () => {
    useDatabase()

    it('adds, merges, changes and removes products', async () => {
        const [shop, buyer] = [await signUp(), await signUp()]
        const [a, b] = [await addProduct(shop), await addProduct(shop)]
        await add(buyer, a._id, 2)
        await add(buyer, a._id, 3)
        await add(buyer, b._id)
        const quantities = async () => (await call('get', '/cart/get-list', { shop: buyer })).body.metadata.cart_products.map(p => p.quantity)
        assert.deepEqual(await quantities(), [5, 1])
        await call('post', '/cart/update', { shop: buyer, body: { productId: a._id, quantity: 4 } })
        assert.deepEqual(await quantities(), [4, 1])
        await call('post', '/cart/update', { shop: buyer, body: { productId: a._id, quantity: 0 } })
        assert.deepEqual(await quantities(), [1])
        await call('delete', '/cart', { shop: buyer, body: { productId: b._id } })
        assert.deepEqual(await quantities(), [])
    })

    it('keeps one line per product when requests arrive together', async () => {
        const [shop, buyer] = [await signUp(), await signUp()]
        const [a, b] = [await addProduct(shop), await addProduct(shop)]
        const statuses = (await Promise.all([a, a, a, b, b].map(p => add(buyer, p._id)))).map(res => res.status)
        assert.deepEqual(statuses, [200, 200, 200, 200, 200])
        const { cart_products } = (await call('get', '/cart/get-list', { shop: buyer })).body.metadata
        assert.deepEqual(cart_products.map(p => p.quantity).sort(), [2, 3])
    })

    it('refuses bad quantities, drafts and an empty cart', async () => {
        const [shop, buyer] = [await signUp(), await signUp()]
        const [open, draft] = [await addProduct(shop), await addProduct(shop, {}, false)]
        for (const quantity of [0, -1, 1.5, 'x']) assert.equal((await add(buyer, open._id, quantity)).status, 400)
        assert.equal((await add(buyer, draft._id)).status, 404)
        assert.equal((await call('post', '/checkout/review', { shop: buyer, body: {} })).status, 400)
    })

    it('reviews a cart from two shops with one discount and changes nothing', async () => {
        const [first, second, buyer] = [await signUp(), await signUp(), await signUp()]
        const [a, b] = [await addProduct(first, { product_price: 19.99 }), await addProduct(second, { product_price: 50 })]
        await addDiscount(first)
        await add(buyer, a._id, 3)
        await add(buyer, b._id, 2)
        const { status, body } = await call('post', '/checkout/review', {
            shop: buyer,
            body: { discounts: [{ shopId: first.id, codeId: 'TEN' }] }
        })
        assert.equal(status, 200)
        assert.deepEqual(body.metadata.checkoutOrder, { totalPrice: 159.97, feeShip: 0, totalDiscount: 6, totalCheckout: 153.97 })
        assert.equal(body.metadata.shopOrders.length, 2)
        assert.equal(await stockOf(a._id), 10)
    })

    it('places an order: stock, discount, cart, history and the notice to the shop', async () => {
        const [shop, buyer] = [await signUp(), await signUp()]
        const item = await addProduct(shop)
        await addDiscount(shop)
        await add(buyer, item._id, 4)
        const code = [{ shopId: shop.id, codeId: 'TEN' }]
        const { status, body } = await order(buyer, code)
        assert.equal(status, 201)
        assert.equal(body.metadata.order_checkout.totalCheckout, 360)
        assert.equal(await stockOf(item._id), 6)
        // The product shows its stock a moment late. The inventory above decides what can be sold.
        await eventually(async () => (await product.findById(item._id)).product_quantity, 6)
        assert.equal((await discount.findOne({ discount_shopid: shop.id })).discount_use_count, 1)
        assert.deepEqual((await call('get', '/cart/get-list', { shop: buyer })).body.metadata.cart_products, [])

        const id = body.metadata._id
        assert.equal((await call('get', '/checkout/order', { shop: buyer })).body.metadata.length, 1)
        assert.equal((await call('get', `/checkout/order/${id}`, { shop: buyer })).status, 200)
        assert.equal((await call('get', `/checkout/order/${id}`, { shop })).status, 404)
        const notices = await call('get', '/notification?type=ORDER-01', { shop })
        assert.equal(notices.body.metadata[0].noti_options.orderId, id)

        // One use per account
        await add(buyer, item._id)
        assert.equal((await order(buyer, code)).status, 400)
    })

    it('lets an account use a code as often as allowed, also when it orders many times at once', async () => {
        const [shop, buyer] = [await signUp(), await signUp()]
        const item = await addProduct(shop)
        await addDiscount(shop, { maxUserPerUse: 2 })
        const code = [{ shopId: shop.id, codeId: 'TEN' }]
        const statuses = []
        for (let i = 0; i < 3; i++) {
            await add(buyer, item._id)
            statuses.push(...(await Promise.all([order(buyer, code), order(buyer, code)])).map(res => res.status))
        }
        assert.equal(statuses.filter(status => status === 201).length, 2)
        assert.equal((await discount.findOne({ discount_shopid: shop.id })).discount_use_count, 2)
        assert.equal(await discountUsage.countDocuments({ usage_userId: buyer.id }), 2)
    })

    it('never lets a code go over its limit when many buyers use it at once', async () => {
        const shop = await signUp()
        const item = await addProduct(shop)
        await addDiscount(shop, { maxUse: 2 })
        const code = [{ shopId: shop.id, codeId: 'TEN' }]
        const buyers = await Promise.all(Array.from({ length: 6 }, () => signUp('buyer')))
        await Promise.all(buyers.map(buyer => add(buyer, item._id)))
        const statuses = (await Promise.all(buyers.map(buyer => order(buyer, code)))).map(res => res.status)
        assert.deepEqual(statuses.sort(), [201, 201, 400, 400, 400, 400])
        const stored = await discount.findOne({ discount_shopid: shop.id })
        assert.deepEqual([stored.discount_max_use, stored.discount_use_count], [0, 2])
        assert.equal(await discountUsage.countDocuments({ usage_discountId: stored._id }), 2)
        assert.equal(await stockOf(item._id), 8)
    })

    it('refuses a code outside its dates and leaves the cart as it was', async () => {
        const [shop, buyer] = [await signUp(), await signUp()]
        const item = await addProduct(shop)
        const daysFromNow = (days) => new Date(Date.now() + days * 86400000)
        assert.equal((await addDiscount(shop, { code: 'OVER', startDate: daysFromNow(-2), endDate: daysFromNow(-1) })).status, 201)
        assert.equal((await addDiscount(shop, { code: 'SOON', startDate: daysFromNow(1), endDate: daysFromNow(2) })).status, 201)
        await add(buyer, item._id)
        for (const codeId of ['OVER', 'SOON']) {
            assert.equal((await order(buyer, [{ shopId: shop.id, codeId }])).status, 400, codeId)
        }
        assert.equal(await stockOf(item._id), 10)
        assert.equal((await call('get', '/cart/get-list', { shop: buyer })).body.metadata.cart_products.length, 1)
    })

    it('counts the uses a code still keeps in itself, before and after they are moved', async () => {
        const [shop, buyer] = [await signUp(), await signUp()]
        const item = await addProduct(shop)
        const { _id } = (await addDiscount(shop, { maxUserPerUse: 3 })).body.metadata
        const code = [{ shopId: shop.id, codeId: 'TEN' }]
        const statusOfOrder = async () => {
            await add(buyer, item._id)
            return (await order(buyer, code)).status
        }
        // No request can store the older shape any more, so the test writes it
        await discount.updateOne({ _id }, { discount_users_used: [buyer.id, shop.id, buyer.id] })
        assert.equal(await statusOfOrder(), 201)
        assert.equal(await statusOfOrder(), 400)
        assert.equal(await DiscountService.moveOldUses({ limit: 2 }), 3)
        assert.equal(await DiscountService.moveOldUses(), 0)
        assert.equal((await discount.findById(_id)).discount_users_used.length, 0)
        assert.equal(await discountUsage.countDocuments({ usage_discountId: _id, usage_userId: buyer.id }), 3)
        assert.equal(await statusOfOrder(), 400)

        const removed = await call('delete', '/discount', { shop, body: { codeId: 'TEN' } })
        assert.equal(removed.body.metadata.discount_users_used.length, 4)
        assert.equal(await discountUsage.countDocuments({ usage_discountId: _id }), 0)
    })

    it('takes nothing when one product is sold out', async () => {
        const [shop, buyer] = [await signUp(), await signUp()]
        const [plenty, scarce] = [await addProduct(shop), await addProduct(shop, { product_quantity: 1 })]
        await addDiscount(shop)
        await add(buyer, plenty._id, 2)
        await add(buyer, scarce._id, 2)
        const { status, body } = await order(buyer, [{ shopId: shop.id, codeId: 'TEN' }])
        assert.equal(status, 400)
        assert.match(body.message, /Not enough stock/)
        assert.equal(await stockOf(plenty._id), 10)
        assert.equal((await product.findById(plenty._id)).product_quantity, 10)
        assert.equal((await discount.findOne({ discount_shopid: shop.id })).discount_use_count, 0)
        assert.equal((await call('get', '/cart/get-list', { shop: buyer })).body.metadata.cart_products.length, 2)
    })

    it('never sells more than there is when many buyers order at once', async () => {
        const shop = await signUp()
        const item = await addProduct(shop, { product_quantity: 3 })
        const buyers = await Promise.all(Array.from({ length: 8 }, () => signUp('buyer')))
        await Promise.all(buyers.map(buyer => add(buyer, item._id)))
        const statuses = (await Promise.all(buyers.map(buyer => order(buyer)))).map(res => res.status)
        assert.equal(statuses.filter(status => status === 201).length, 3)
        assert.equal(statuses.filter(status => status === 400).length, 5)
        assert.equal(await stockOf(item._id), 0)
    })

    it('makes one order when the buyer clicks twice', async () => {
        const [shop, buyer] = [await signUp(), await signUp()]
        const item = await addProduct(shop)
        await add(buyer, item._id)
        const statuses = (await Promise.all([order(buyer), order(buyer)])).map(res => res.status).sort()
        assert.deepEqual(statuses, [201, 400])
        assert.equal(await stockOf(item._id), 9)
    })
})
