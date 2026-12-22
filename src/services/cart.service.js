'use strict'

const { NotFoundError } = require('../core/error.response')
const { findProductsOnSale } = require('../models/repositories/product.repo')
const { findActiveCart, addQuantity, setQuantity, removeProduct } = require('../models/repositories/cart.repo')
const { toObjectId, toQuantity } = require('../utils/validate')

/** The cart keeps product ids and quantities only. Prices are read at checkout, so they are never stale. */
class CartService {
    static async addToCart({ userId, productId, quantity = 1 }) {
        const id = toObjectId(productId, 'productId')
        const amount = toQuantity(quantity)
        const [found] = await findProductsOnSale([id])
        if (!found) throw new NotFoundError('Product not found')

        return await addQuantity({ userId, productId: id, shopId: found.product_shop, quantity: amount })
    }

    /** Sets the quantity of a product that is in the cart. 0 removes it. */
    static async updateQuantity({ userId, productId, quantity }) {
        const id = toObjectId(productId, 'productId')
        const amount = toQuantity(quantity, 'quantity', 0)
        const updated = amount
            ? await setQuantity({ userId, productId: id, quantity: amount })
            : await removeProduct({ userId, productId: id })
        if (!updated) throw new NotFoundError('This product is not in the cart')
        return updated
    }

    static async deleteFromCart({ userId, productId }) {
        return await CartService.updateQuantity({ userId, productId, quantity: 0 })
    }

    static async getCart({ userId }) {
        return await findActiveCart({ userId }) ?? { cart_userID: userId, cart_products: [] }
    }
}

module.exports = CartService
