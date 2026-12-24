'use strict'

const { model, Schema } = require('mongoose')

const DOCUMENT_NAME = 'DiscountUsage'
const COLLECTION_NAME = 'DiscountUsages'

const discountUsageSchema = new Schema({
    usage_discountId: { type: Schema.Types.ObjectId, ref: 'Discount', required: true },
    usage_userId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true }
}, {
    timestamps: true,
    collection: COLLECTION_NAME
})
// How often an account used a code. Not unique: a code may allow more than one use per account.
discountUsageSchema.index({ usage_discountId: 1, usage_userId: 1 })

module.exports = {
    discountUsage: model(DOCUMENT_NAME, discountUsageSchema)
}
