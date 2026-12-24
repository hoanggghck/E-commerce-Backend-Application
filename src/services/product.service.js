'use strict'

const { BadRequestError, NotFoundError } = require('../core/error.response')
const { clothing, electronic, furniture, product } = require('../models/product.model')
const { insertInventory, setStock } = require('../models/repositories/inventory.repo')
const {
    queryProduct,
    setPublished,
    searchProductByUser,
    findAllProduct,
    findProduct,
    findProductOfShop,
    updateProductByID
} = require('../models/repositories/product.repo')
const { removeUnderfineValueInObject, updateNestedObject } = require('../utils')
const { toObjectId, toPaging, toQuantity, toText } = require('../utils/validate')
const { withTransaction } = require('../helpers/transaction')
const { pushNotiToSystem } = require('./notification.service')

// define Factory
class ProductFactory {
    static productRegistry = {} // Key & class

    static registerProductType(type, classRef) {
        ProductFactory.productRegistry[type] = classRef
    }

    static getProductClass(type) {
        if (!Object.hasOwn(ProductFactory.productRegistry, type)) throw new BadRequestError(`Invalid Product Types ${type}`)
        return ProductFactory.productRegistry[type]
    }

    static async createProduct(type, payload) {
        const ProductClass = ProductFactory.getProductClass(type)
        const newProduct = await new ProductClass(payload).createProduct()

        pushNotiToSystem({
            type: 'SHOP-01',
            receiveId: newProduct.product_shop,
            senderId: newProduct.product_shop,
            options: { product_name: newProduct.product_name }
        }).catch(console.error)

        return newProduct
    }

    static async updateProduct({ product_shop, product_id, payload }) {
        const productId = toObjectId(product_id, 'productId')
        const found = await findProductOfShop({ product_shop, productId })
        if (!found) throw new NotFoundError('Product not found')
        if (payload.product_type && payload.product_type !== found.product_type) {
            throw new BadRequestError('The type of a product cannot change')
        }
        const ProductClass = ProductFactory.getProductClass(found.product_type)
        return await new ProductClass({ ...payload, product_shop }).updateProduct(productId)
    }

    // PUT //
    static async publishProductByShop({ product_shop, product_id }) {
        return await ProductFactory.changePublished({ product_shop, product_id, isPublish: true })
    }

    static async unPublishProductByShop({ product_shop, product_id }) {
        return await ProductFactory.changePublished({ product_shop, product_id, isPublish: false })
    }

    static async changePublished({ product_shop, product_id, isPublish }) {
        const updated = await setPublished({ product_shop, productId: toObjectId(product_id), isPublish })
        if (!updated) throw new NotFoundError('Product not found')
        return updated
    }
    // END PUT //

    // Query
    static async findAllDraftForShop({ product_shop, ...paging }) {
        // isDraft is always the opposite of isPublish, so one index serves both lists
        return await queryProduct({ query: { product_shop, isPublish: false }, ...toPaging(paging) })
    }

    static async findAllPublishForShop({ product_shop, ...paging }) {
        return await queryProduct({ query: { product_shop, isPublish: true }, ...toPaging(paging) })
    }

    static async searchProductsByKeyword({ keySearch }) {
        return await searchProductByUser({ keySearch: toText(keySearch, 'keySearch') })
    }

    static async findAllProduct({ sort = 'ctime', ...paging }) {
        return await findAllProduct({ ...toPaging(paging), sort, filter: { isPublish: true } })
    }

    static async findProduct({ product_id }) {
        const found = await findProduct({ productId: toObjectId(product_id), unSelect: ['__v', 'product_variations'] })
        if (!found) throw new NotFoundError('Product not found')
        return found
    }
}

/** What all products share. A type only says where its attributes are stored. */
class Product {
    static attributeModel

    constructor({
        product_name,
        product_thumb,
        product_description,
        product_price,
        product_quantity,
        product_type,
        product_shop,
        product_attributes,
    }) {
        this.product_name = product_name
        this.product_thumb = product_thumb
        this.product_description = product_description
        this.product_price = product_price
        this.product_quantity = product_quantity
        this.product_type = product_type
        this.product_shop = product_shop
        this.product_attributes = product_attributes
    }

    async createProduct() {
        const stock = toQuantity(this.product_quantity, 'product_quantity', 0)
        const { attributeModel } = this.constructor
        return await withTransaction(async session => {
            const [attributes] = await attributeModel.create(
                [{ ...this.product_attributes, product_shop: this.product_shop }],
                { session }
            )
            const [newProduct] = await product.create([{ ...this, _id: attributes._id }], { session })
            await insertInventory({ productId: newProduct._id, shopId: this.product_shop, stock, session })
            return newProduct
        })
    }

    async updateProduct(productId) {
        // Fields the shop did not send stay as they are
        const { product_shop, product_type, product_attributes, ...fields } = removeUnderfineValueInObject({ ...this })
        const { attributeModel } = this.constructor
        const attributes = updateNestedObject(product_attributes || {})
        if ('product_quantity' in fields) toQuantity(fields.product_quantity, 'product_quantity', 0)

        return await withTransaction(async session => {
            if (Object.keys(attributes).length) {
                await updateProductByID({ productId, payload: attributes, model: attributeModel, session })
            }
            if ('product_quantity' in fields) await setStock({ productId, stock: fields.product_quantity, session })
            return await updateProductByID({
                productId,
                payload: { ...fields, ...updateNestedObject({ product_attributes: attributes }) },
                model: product,
                session
            })
        })
    }
}

class Clothing extends Product {
    static attributeModel = clothing
}

class Electronic extends Product {
    static attributeModel = electronic
}

class Furniture extends Product {
    static attributeModel = furniture
}

// regis product types
ProductFactory.registerProductType('Electronic', Electronic)
ProductFactory.registerProductType('Clothing', Clothing)
ProductFactory.registerProductType('Furniture', Furniture)
module.exports = ProductFactory
