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
 * Takes stock for every item of an order, [{ productId, quantity }]. The check and the change are
 * one update, so two buyers can never get the same last item. False when an item is short: then
 * the others are taken all the same, and the caller has to undo its transaction.
 */
const reserveStock = async ({ items, session }) => {
    const { modifiedCount } = await inventory.bulkWrite(items.map(({ productId, quantity }) => ({
        updateOne: {
            filter: { inven_productId: productId, inven_stock: { $gte: quantity } },
            update: { $inc: { inven_stock: -quantity } }
        }
    })), { session })
    return modifiedCount === items.length
}

/** The first item there is not enough of. For the message of a refused order, so outside its transaction. */
const findShortItem = async (items) => {
    const short = await inventory.findOne({
        $or: items.map(({ productId, quantity }) => ({ inven_productId: productId, inven_stock: { $lt: quantity } }))
    }).select('inven_productId').lean()
    return items.find(({ productId }) => productId.toString() === short?.inven_productId.toString())
}

/** The quantity on a product is for showing only. Inventories decides what can be sold. */
const lowerShownQuantity = async (items) => {
    await product.bulkWrite(items.map(({ productId, quantity }) => ({
        updateOne: { filter: { _id: productId }, update: { $inc: { product_quantity: -quantity } } }
    })), { ordered: false })
}

module.exports = {
    insertInventory,
    setStock,
    reserveStock,
    findShortItem,
    lowerShownQuantity
}
