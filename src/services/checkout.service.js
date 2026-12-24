'use strict'

const { BadRequestError, NotFoundError } = require('../core/error.response')
const { withTransaction } = require('../helpers/transaction')
const { order } = require('../models/order.model')
const { findActiveCart, completeCart } = require('../models/repositories/cart.repo')
const { reserveStock, findShortItem, lowerShownQuantity } = require('../models/repositories/inventory.repo')
const { findProductsOnSale } = require('../models/repositories/product.repo')
const { roundMoney } = require('../utils')
const { toObjectId, toPaging, toText } = require('../utils/validate')
const DiscountService = require('./discount.service')
const { pushNotiToSystem } = require('./notification.service')

const sum = (list, key) => roundMoney(list.reduce((total, item) => total + item[key], 0))

/** [{ shopId, codeId }] → Map, one code per shop */
const readDiscounts = (discounts = []) => {
    if (!Array.isArray(discounts)) throw new BadRequestError('discounts must be a list')
    return new Map(discounts.map(item => [
        toObjectId(item?.shopId, 'shopId').toString(),
        toText(item?.codeId, 'codeId').toUpperCase()
    ]))
}

/** Groups the cart by shop, with the names and prices the products have right now */
const priceCart = async (cart, session) => {
    const products = await findProductsOnSale(cart.cart_products.map(p => p.productId), session)
    const byId = new Map(products.map(p => [p._id.toString(), p]))
    const shops = new Map()
    for (const { productId, quantity } of cart.cart_products) {
        const found = byId.get(productId.toString())
        if (!found) throw new BadRequestError(`Product ${productId} is no longer sold. Remove it from the cart`)
        const shopId = found.product_shop.toString()
        if (!shops.has(shopId)) shops.set(shopId, [])
        shops.get(shopId).push({ productId, name: found.product_name, price: found.product_price, quantity })
    }
    return shops
}

class CheckoutService {
    /** What the buyer would pay. Changes nothing. */
    static async checkoutReview({ userId, discounts, session }) {
        const codes = readDiscounts(discounts)
        const cart = await findActiveCart({ userId, session })
        if (!cart?.cart_products.length) throw new BadRequestError('The cart is empty')

        const shops = await priceCart(cart, session)
        for (const shopId of codes.keys()) {
            if (!shops.has(shopId)) throw new BadRequestError(`Nothing in the cart is from shop ${shopId}`)
        }

        const shopOrders = []
        // One after another: a transaction cannot run queries in parallel
        for (const [shopId, items] of shops) {
            const priceRaw = roundMoney(items.reduce((total, p) => total + p.price * p.quantity, 0))
            const codeId = codes.get(shopId) ?? null
            const applied = codeId
                ? await DiscountService.applyDiscount({ codeId, userId, shopId, products: items, session })
                : { discount: 0, discountId: null }
            shopOrders.push({
                shopId,
                codeId,
                discountId: applied.discountId,
                priceRaw,
                discount: applied.discount,
                priceApplyDiscount: roundMoney(priceRaw - applied.discount),
                item_products: items
            })
        }

        const totalPrice = sum(shopOrders, 'priceRaw')
        const totalDiscount = sum(shopOrders, 'discount')
        const feeShip = 0
        return {
            cartId: cart._id,
            checkoutOrder: {
                totalPrice,
                feeShip,
                totalDiscount,
                totalCheckout: roundMoney(totalPrice + feeShip - totalDiscount)
            },
            shopOrders
        }
    }

    /**
     * Places the order. Stock, discount codes, the cart and the order change together:
     * if one item is sold out, nothing is taken.
     */
    static async orderByUser({ userId, discounts, address }) {
        const order_address = toText(address, 'address')

        const newOrder = await withTransaction(async session => {
            const { cartId, checkoutOrder, shopOrders } = await CheckoutService.checkoutReview({ userId, discounts, session })

            const items = shopOrders.flatMap(shop => shop.item_products)
            if (!await reserveStock({ items, session })) {
                const short = await findShortItem(items)
                // Another order may have been undone since, and then nothing is short any more
                throw new BadRequestError(short ? `Not enough stock for ${short.name}` : 'Not enough stock. Please try again')
            }
            for (const { discountId } of shopOrders) {
                if (discountId) await DiscountService.useDiscount({ discountId, userId, session })
            }
            if (!await completeCart({ cartId, session })) throw new BadRequestError('This cart was already ordered')

            const [created] = await order.create([{
                order_userId: userId,
                order_checkout: checkoutOrder,
                order_shops: shopOrders,
                order_address
            }], { session })
            return created
        })

        lowerShownQuantity(newOrder.order_shops.flatMap(shop => shop.item_products)).catch(console.error)
        for (const { shopId } of newOrder.order_shops) {
            pushNotiToSystem({
                type: 'ORDER-01',
                receiveId: shopId,
                senderId: userId,
                options: { orderId: newOrder._id }
            }).catch(console.error)
        }
        return newOrder
    }

    static async getOrdersByUser({ userId, ...paging }) {
        const { limit, page } = toPaging(paging)
        return await order.find({ order_userId: userId })
            .sort({ _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean()
    }

    static async getOneOrderByUser({ userId, orderId }) {
        const found = await order.findOne({ _id: toObjectId(orderId, 'orderId'), order_userId: userId }).lean()
        if (!found) throw new NotFoundError('Order not found')
        return found
    }
}

module.exports = CheckoutService
