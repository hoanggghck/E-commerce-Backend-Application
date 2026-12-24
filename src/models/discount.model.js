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
    discount_max_use: { type: Number, required: true, min: 0 }, // Số lượng tối đa đc sử dụng => neu ve 0 la het
    discount_use_count: { type: Number, default: 0 }, // Số lượng đã sử dụng
    // Uses from before DiscountUsages existed. Only scripts/move-discount-uses.js writes here, to empty it.
    discount_users_used: { type: [Schema.Types.ObjectId], default: [] },
    discount_max_user_per_use: { type: Number, required: true, min: 1 }, // Số lượng tối đa một user được sử dụng
    discount_min_order_value: { type: Number, required: true }, // Giảm tối thiểu bao nhiêu
    discount_shopid: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    discount_is_active: {type: Boolean, default: false}, // Discount is available or not
    discount_applies_to: { type: String, required: true, enum: [ENUM_DISCOUNT_APPLIES_TO.all, ENUM_DISCOUNT_APPLIES_TO.specific] },
    discount_product_ids: { type: [Schema.Types.ObjectId], default: [] }, // List Product use this discount
    /*
        độ mở rộng tùy thuộc vào dự án mà mình gia tăng thêm các field, ví dụ như giới hạn khu vực, các mã có thể lồng ghép nhau hay không ?, ...
    */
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
