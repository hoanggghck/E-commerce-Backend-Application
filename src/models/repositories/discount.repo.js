'use strict'

const { discount } = require('../discount.model')
const { unGetSelectData } = require('../../utils')

const createDiscount = async (payload) => await discount.create(payload)

const findDiscount = async ({ code, shopId, session }) => {
    return await discount.findOne({ discount_code: code, discount_shopid: shopId }).session(session ?? null).lean()
}

const findActiveDiscounts = async ({ shopId, limit, page }) => {
    return await discount.find({ discount_shopid: shopId, discount_is_active: true })
        .sort({ _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select(unGetSelectData(['__v', 'discount_shopid', 'discount_users_used']))
        .lean()
}

/** Counts one use. False when somebody else took the last one. */
const markDiscountUsed = async ({ discountId, userId, session }) => {
    const { modifiedCount } = await discount.updateOne(
        { _id: discountId, discount_max_use: { $gt: 0 } },
        {
            $inc: { discount_max_use: -1, discount_use_count: 1 },
            $push: { discount_users_used: userId }
        },
        { session }
    )
    return modifiedCount > 0
}

const removeDiscount = async ({ shopId, code }) => {
    return await discount.findOneAndDelete({ discount_code: code, discount_shopid: shopId })
}

module.exports = {
    createDiscount,
    findDiscount,
    findActiveDiscounts,
    markDiscountUsed,
    removeDiscount
}
