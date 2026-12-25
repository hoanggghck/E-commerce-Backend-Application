'use strict'

const { BadRequestError, ConflictRequestError, NotFoundError } = require('../core/error.response')
const { withTransaction } = require('../helpers/transaction')
const { ENUM_DISCOUNT_APPLIES_TO, ENUM_DISCOUNT_TYPE } = require('../models/discount.model')
const {
    createDiscount,
    findDiscount,
    findActiveDiscounts,
    countDiscountUses,
    markDiscountUsed,
    removeDiscount,
    findDiscountsWithOldUses,
    moveOldDiscountUses
} = require('../models/repositories/discount.repo')
const { findAllProduct, findProductsOnSale } = require('../models/repositories/product.repo')
const { roundMoney } = require('../utils')
const { toObjectId, toPaging, toQuantity, toText } = require('../utils/validate')

/*
    Discount services
    1- Create a discount code
    2- Get the amount a code takes off
    3- List the codes of a shop
    4- List the products a code works for
    5- Delete a discount code
*/

const sumOf = (products) => products.reduce((total, { price, quantity }) => total + price * quantity, 0)

class DiscountService {
    static async createDiscountCode(payload) {
        const {
            name, description, type = ENUM_DISCOUNT_TYPE.fixed_amount, code, value, startDate, endDate, maxUse,
            maxUserPerUse, minOrderValue = 0, shopId, isActive = true, productIds = [], applieTo = ENUM_DISCOUNT_APPLIES_TO.all,
        } = payload

        if (!(new Date(startDate) < new Date(endDate))) throw new BadRequestError('Start date must be before End date')
        if (type === ENUM_DISCOUNT_TYPE.percentage && value > 100) throw new BadRequestError('A percentage cannot be over 100')
        if (!Array.isArray(productIds)) throw new BadRequestError('productIds must be a list')

        const discount_code = toText(code, 'code').toUpperCase()
        if (await findDiscount({ code: discount_code, shopId })) throw new ConflictRequestError('This code already exists')

        return await createDiscount({
            discount_name: name,
            discount_description: description,
            discount_type: type,
            discount_value: value,
            discount_code,
            discount_start_date: startDate,
            discount_end_date: endDate,
            discount_max_use: maxUse,
            discount_max_user_per_use: maxUserPerUse,
            discount_min_order_value: minOrderValue,
            discount_shopid: shopId,
            discount_is_active: isActive,
            discount_applies_to: applieTo,
            discount_product_ids: productIds.map(id => toObjectId(id, 'productIds')),
        })
    }

    static async getAllDiscountAvailableWithProduct({ code, shopId, ...paging }) {
        const shop = toObjectId(shopId, 'shopId')
        const found = await findDiscount({ code: toText(code, 'code').toUpperCase(), shopId: shop })
        if (!found?.discount_is_active) throw new NotFoundError('Discount not available')

        const isSpecific = found.discount_applies_to === ENUM_DISCOUNT_APPLIES_TO.specific
        return await findAllProduct({
            ...toPaging(paging),
            filter: {
                product_shop: shop,
                isPublish: true,
                ...(isSpecific && { _id: { $in: found.discount_product_ids } })
            },
            sort: 'ctime',
            select: ['product_name', 'product_price']
        })
    }

    static async getAllDiscountCodeByShop({ shopId, ...paging }) {
        return await findActiveDiscounts({ shopId, ...toPaging(paging) })
    }

    /** Preview for a list of products. Prices come from the database, never from the client. */
    static async getDiscountAmount({ codeId, userId, shopId, products }) {
        if (!Array.isArray(products) || !products.length) throw new BadRequestError('products is required')
        const wanted = new Map(products.map(p => [toObjectId(p?.productId, 'productId').toString(), toQuantity(p?.quantity)]))
        const onSale = await findProductsOnSale([...wanted.keys()])
        const priced = onSale
            .filter(p => p.product_shop.toString() === shopId)
            .map(p => ({ productId: p._id, price: p.product_price, quantity: wanted.get(p._id.toString()) }))
        if (priced.length !== wanted.size) throw new BadRequestError('Some products are not sold by this shop')

        const { discountId, ...amount } = await DiscountService.applyDiscount({ codeId, userId, shopId, products: priced })
        return amount
    }

    /** Checks every rule of a code against priced products and works out the discount. */
    static async applyDiscount({ codeId, userId, shopId, products, session }) {
        const found = await findDiscount({
            code: toText(codeId, 'codeId').toUpperCase(),
            shopId: toObjectId(shopId, 'shopId'),
            session
        })
        if (!found?.discount_is_active) throw new NotFoundError('Discount not available')

        const now = new Date()
        if (now < found.discount_start_date || now > found.discount_end_date) throw new BadRequestError('Discount expired')
        if (found.discount_max_use <= 0) throw new BadRequestError('Discount is used up')

        const timesUsed = await countDiscountUses({ discountId: found._id, userId, session })
        if (timesUsed >= found.discount_max_user_per_use) throw new BadRequestError('You already used this discount')

        const totalOrder = sumOf(products)
        if (totalOrder < found.discount_min_order_value) {
            throw new BadRequestError(`This discount needs an order of at least ${found.discount_min_order_value}`)
        }

        const allowed = new Set(found.discount_product_ids.map(String))
        const eligible = found.discount_applies_to === ENUM_DISCOUNT_APPLIES_TO.all
            ? totalOrder
            : sumOf(products.filter(({ productId }) => allowed.has(productId.toString())))
        const wanted = found.discount_type === ENUM_DISCOUNT_TYPE.percentage
            ? eligible * found.discount_value / 100
            : found.discount_value
        // Never more than the products cost
        const discount = roundMoney(Math.min(wanted, eligible))

        return {
            discountId: found._id,
            totalOrder: roundMoney(totalOrder),
            discount,
            totalPrice: roundMoney(totalOrder - discount)
        }
    }

    static async useDiscount({ discountId, userId, session }) {
        if (!await markDiscountUsed({ discountId, userId, session })) throw new BadRequestError('Discount is used up')
    }

    static async deleteDiscount({ shopId, codeId }) {
        const code = toText(codeId, 'codeId').toUpperCase()
        const removed = await withTransaction(session => removeDiscount({ shopId, code, session }))
        if (!removed) throw new NotFoundError('Discount not found')
        return removed
    }

    /** For scripts/move-discount-uses.js. A few thousand at a time, so no transaction gets too long. */
    static async moveOldUses({ limit = 5000 } = {}) {
        let total = 0
        for (const { _id: discountId } of await findDiscountsWithOldUses()) {
            let moved
            do {
                moved = await withTransaction(session => moveOldDiscountUses({ discountId, limit, session }))
                total += moved
            } while (moved)
        }
        return total
    }
}

module.exports = DiscountService
