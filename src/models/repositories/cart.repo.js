'use strict'

const { cart } = require('../cart.model')
const { isDuplicateKey } = require('../../utils')

const active = (userId) => ({ cart_userID: userId, cart_state: 'active' })

const findActiveCart = async ({ userId, session }) => {
    return await cart.findOne(active(userId)).session(session ?? null).lean()
}

const addQuantity = async ({ userId, productId, shopId, quantity, retries = 5 }) => {
    const increased = await cart.findOneAndUpdate(
        { ...active(userId), 'cart_products.productId': productId },
        { $inc: { 'cart_products.$.quantity': quantity } },
        { returnDocument: 'after' }
    )
    if (increased) return increased
    try {
        return await cart.findOneAndUpdate(
            { ...active(userId), 'cart_products.productId': { $ne: productId } },
            { $push: { cart_products: { productId, shopId, quantity } } },
            { returnDocument: 'after', upsert: true }
        )
    } catch (error) {
        // Another request opened the cart or added this product in the meantime
        if (!isDuplicateKey(error) || !retries) throw error
        return await addQuantity({ userId, productId, shopId, quantity, retries: retries - 1 })
    }
}

const setQuantity = async ({ userId, productId, quantity }) => {
    return await cart.findOneAndUpdate(
        { ...active(userId), 'cart_products.productId': productId },
        { $set: { 'cart_products.$.quantity': quantity } },
        { returnDocument: 'after' }
    )
}

const removeProduct = async ({ userId, productId }) => {
    return await cart.findOneAndUpdate(
        { ...active(userId), 'cart_products.productId': productId },
        { $pull: { cart_products: { productId } } },
        { returnDocument: 'after' }
    )
}

const completeCart = async ({ cartId, session }) => {
    const { modifiedCount } = await cart.updateOne(
        { _id: cartId, cart_state: 'active' },
        { cart_state: 'completed' },
        { session }
    )
    return modifiedCount > 0
}

module.exports = {
    findActiveCart,
    addQuantity,
    setQuantity,
    removeProduct,
    completeCart
}
