'use strict'

const { model, Schema } = require("mongoose");

const DOCUMENT_NAME = 'Cart'
const COLLECTION_NAME = 'Carts'

const cartProductSchema = new Schema({
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    quantity: { type: Number, required: true, min: 1 }
}, { _id: false })

const cartSchema = new Schema({
    cart_state: {
        type: String,
        required: true,
        enum: ['active', 'completed', 'failed', 'pending'],
        default: 'active'
    },
    cart_products: {
        type: [cartProductSchema],
        default: []
    },
    cart_userID: {
        type: Schema.Types.ObjectId,
        ref: 'Shop',
        required: true
    }
}, {
    collection: COLLECTION_NAME,
    timestamps: {
        createdAt: 'createdOn',
        updatedAt: 'modifiedOn'
    }
})
// One open cart per account
cartSchema.index({ cart_userID: 1 }, { unique: true, partialFilterExpression: { cart_state: 'active' } })

module.exports = {
    cart: model(DOCUMENT_NAME, cartSchema),
}
