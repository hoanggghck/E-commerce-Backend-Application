'use strict'

const { model, Schema } = require('mongoose')

const DOCUMENT_NAME = 'Order'
const COLLECTION_NAME = 'Orders'

// Names and prices are copied, so an old order never changes when a product does
const orderItemSchema = new Schema({
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true }
}, { _id: false })

const shopOrderSchema = new Schema({
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    codeId: { type: String, default: null },
    priceRaw: { type: Number, required: true },
    discount: { type: Number, required: true },
    priceApplyDiscount: { type: Number, required: true },
    item_products: { type: [orderItemSchema], required: true }
}, { _id: false })

const orderSchema = new Schema({
    order_userId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    order_checkout: {
        totalPrice: { type: Number, required: true },
        feeShip: { type: Number, required: true },
        totalDiscount: { type: Number, required: true },
        totalCheckout: { type: Number, required: true }
    },
    order_shops: { type: [shopOrderSchema], required: true },
    order_address: { type: String, required: true },
    order_status: {
        type: String,
        enum: ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'],
        default: 'pending'
    }
}, {
    timestamps: true,
    collection: COLLECTION_NAME
})
// The orders of an account, newest first
orderSchema.index({ order_userId: 1, _id: -1 })

module.exports = {
    order: model(DOCUMENT_NAME, orderSchema)
}
