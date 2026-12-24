'use strict'

const slugify = require('slugify')
const { product } = require('../../models/product.model')
const { selectData, unGetSelectData } = require('../../utils')

// What a card in a public list shows. The whole product is one request away, under its id.
const LIST_FIELDS = ['product_name', 'product_thumb', 'product_price', 'product_rating', 'product_shop', 'product_slug']

const queryProduct = async ({ query, limit, page }) => {
    return await product.find(query)
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
}

const searchProductByUser = async ({ keySearch }) => {
    return await product.find({
        isPublish: true,
        $text: { $search: keySearch },
    })
        .sort({ score: { $meta: 'textScore' } })
        .limit(50)
        .select(selectData(LIST_FIELDS))
        .lean()
}

const setPublished = async ({ product_shop, productId, isPublish }) => {
    return await product.findOneAndUpdate(
        { _id: productId, product_shop },
        { isPublish, isDraft: !isPublish },
        { returnDocument: 'after' }
    ).select('+isPublish').lean()
}

const findAllProduct = async ({ limit, sort, page, filter, select = LIST_FIELDS }) => {
    const sortBy = sort === 'ctime' ? { _id: -1 } : { _id: 1 }
    return await product.find(filter)
        .sort(sortBy)
        .skip((page - 1) * limit)
        .limit(limit)
        .select(selectData(select))
        .lean()
}

const findProduct = async ({ productId, unSelect }) => {
    return await product.findOne({ _id: productId, isPublish: true }).select(unGetSelectData(unSelect)).lean()
}

const findProductOfShop = async ({ product_shop, productId }) => {
    return await product.findOne({ _id: productId, product_shop }).lean()
}

const updateProductByID = async ({ productId, payload, model, session }) => {
    const update = payload.product_name
        ? { ...payload, product_slug: slugify(payload.product_name, { lower: true }) }
        : payload
    return await model.findByIdAndUpdate(productId, update, { returnDocument: 'after', runValidators: true, session })
}

/** Current data of the products that can be bought right now */
const findProductsOnSale = async (productIds, session) => {
    return await product.find({ _id: { $in: productIds }, isPublish: true }).session(session ?? null).lean()
}

module.exports = {
    queryProduct,
    setPublished,
    searchProductByUser,
    findAllProduct,
    findProduct,
    findProductOfShop,
    updateProductByID,
    findProductsOnSale
}
