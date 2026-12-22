'use strict'

const { inventory } = require('../inventory.model')
const { product } = require('../product.model')

const insertInventory = async ({ productId, shopId, stock, location = 'unKnown', session }) => {
    return await inventory.create([{
        inven_productId: productId,
        inven_shopId: shopId,
        inven_stock: stock,
        inven_location: location,
    }], { session })
}

const setStock = async ({ productId, stock, session }) => {
    return await inventory.updateOne({ inven_productId: productId }, { inven_stock: stock }, { session })
}

/**
 * Takes stock for an order. The check and the change are one update,
 * so two buyers can never get the same last item.
 */
const reserveStock = async ({ productId, quantity, orderId, session }) => {
    const { modifiedCount } = await inventory.updateOne(
        { inven_productId: productId, inven_stock: { $gte: quantity } },
        {
            $inc: { inven_stock: -quantity },
            $push: { inven_reservations: { orderId, quantity, createdOn: new Date() } }
        },
        { session }
    )
    if (!modifiedCount) return false
    await product.updateOne({ _id: productId }, { $inc: { product_quantity: -quantity } }, { session })
    return true
}

module.exports = {
    insertInventory,
    setStock,
    reserveStock
}
