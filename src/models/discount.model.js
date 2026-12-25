'use strict'

const { model, Schema } = require("mongoose");

const DOCUMENT_NAME = 'Discount'
const COLLECTION_NAME = 'Discounts'
const ENUM_DISCOUNT_APPLIES_TO = {
    all: 'all',
    specific: 'specific'
}

const ENUM_DISCOUNT_TYPE = {
    fixed_amount: 'fixed_amount',
    percentage: 'percentage'
}

const discountSchema = new Schema({
    discount_name: { type: String, required: true },
    discount_description: { type: String, required: true },
    discount_type: { type: String, enum: Object.values(ENUM_DISCOUNT_TYPE), default: ENUM_DISCOUNT_TYPE.fixed_amount },
    discount_value: { type: Number, required: true, min: 0 },
    discount_code: { type: String, required: true },
    discount_start_date: { type: Date, required: true },
    discount_end_date: { type: Date, required: true },
    // The uses that are left over all accounts. Every order with the code takes one, and 0 means it is used up.
    discount_max_use: { type: Number, required: true, min: 0 },
    discount_use_count: { type: Number, default: 0 },
    // Uses from before DiscountUsages existed. Only scripts/move-discount-uses.js writes here, to empty it.
    discount_users_used: { type: [Schema.Types.ObjectId], default: [] },
    // How often one account may use the code
    discount_max_user_per_use: { type: Number, required: true, min: 1 },
    discount_min_order_value: { type: Number, required: true },
    discount_shopid: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    discount_is_active: {type: Boolean, default: false},
    discount_applies_to: { type: String, required: true, enum: [ENUM_DISCOUNT_APPLIES_TO.all, ENUM_DISCOUNT_APPLIES_TO.specific] },
    discount_product_ids: { type: [Schema.Types.ObjectId], default: [] },
}, {
    timestamps: true,
    collection: COLLECTION_NAME
})
discountSchema.index({ discount_shopid: 1, discount_code: 1 }, { unique: true })

module.exports = {
    discount: model(DOCUMENT_NAME, discountSchema),
    ENUM_DISCOUNT_APPLIES_TO,
    ENUM_DISCOUNT_TYPE
}
