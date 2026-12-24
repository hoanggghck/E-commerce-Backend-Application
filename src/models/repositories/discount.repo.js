'use strict'

const { discount } = require('../discount.model')
const { discountUsage } = require('../discountUsage.model')
const { convertToObjectId, unGetSelectData } = require('../../utils')

const createDiscount = async (payload) => await discount.create(payload)

const findDiscount = async ({ code, shopId, session }) => {
    return await discount.findOne({ discount_code: code, discount_shopid: shopId })
        .session(session ?? null)
        .select(unGetSelectData(['discount_users_used']))
        .lean()
}

const countDiscountUses = async ({ discountId, userId, session }) => {
    const uses = await discountUsage.countDocuments({ usage_discountId: discountId, usage_userId: userId }).session(session ?? null)
    // A code keeps its older uses in itself until they are moved. Counted in the database, not sent here.
    const [old] = await discount.aggregate([
        { $match: { _id: discountId } },
        { $project: { uses: { $size: { $filter: {
            input: { $ifNull: ['$discount_users_used', []] },
            cond: { $eq: ['$$this', convertToObjectId(userId)] }
        } } } } }
    ]).session(session ?? null)
    return uses + (old?.uses ?? 0)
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
        { $inc: { discount_max_use: -1, discount_use_count: 1 } },
        { session }
    )
    if (!modifiedCount) return false
    await discountUsage.create([{ usage_discountId: discountId, usage_userId: userId }], { session })
    return true
}

/** Removes the code with its uses. The answer lists the accounts that used it, as it always did. */
const removeDiscount = async ({ shopId, code, session }) => {
    const removed = await discount.findOneAndDelete({ discount_code: code, discount_shopid: shopId }, { session })
    if (!removed) return null
    const usesOfCode = { usage_discountId: removed._id }
    const uses = await discountUsage.find(usesOfCode).session(session ?? null).select('usage_userId').lean()
    await discountUsage.deleteMany(usesOfCode, { session })
    removed.discount_users_used.push(...uses.map(use => use.usage_userId))
    return removed
}

const findDiscountsWithOldUses = async () => {
    return await discount.find({ 'discount_users_used.0': { $exists: true } }).select('_id').lean()
}

/** Moves the first `limit` uses out of a code and answers with how many there were */
const moveOldDiscountUses = async ({ discountId, limit, session }) => {
    const found = await discount.findById(discountId).session(session)
        .select({ discount_users_used: { $slice: limit } })
        .lean()
    const users = found?.discount_users_used ?? []
    if (!users.length) return 0
    await discountUsage.insertMany(users.map(user => ({ usage_discountId: discountId, usage_userId: user })), { session })
    await discount.updateOne(
        { _id: discountId },
        [{ $set: { discount_users_used: { $slice: ['$discount_users_used', users.length, { $size: '$discount_users_used' }] } } }],
        { session, timestamps: false, updatePipeline: true }
    )
    return users.length
}

module.exports = {
    createDiscount,
    findDiscount,
    findActiveDiscounts,
    countDiscountUses,
    markDiscountUsed,
    removeDiscount,
    findDiscountsWithOldUses,
    moveOldDiscountUses
}
