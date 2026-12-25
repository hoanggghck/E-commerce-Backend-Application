'use strict'

const { ForbiddenError, NotFoundError } = require('../core/error.response')
const { withTransaction } = require('../helpers/transaction')
const {
    createComment,
    findComment,
    holdComment,
    findTopComments,
    findReplies,
    removeThread,
    findProductsWithOldComments,
    addMissingPaths
} = require('../models/repositories/comment.repo')
const { findProductsOnSale } = require('../models/repositories/product.repo')
const { toObjectId, toPaging, toText } = require('../utils/validate')

/*
    Every comment stores its path: the ids from the top comment down to itself. The replies
    below a comment are the paths that start with its own, so a whole thread is read with one
    query, and a reply changes no other comment.
*/

const findProductOnSale = async (productId, session) => {
    const [found] = await findProductsOnSale([productId], session)
    if (!found) throw new NotFoundError('Product not found')
    return found
}

/** A comment from before the paths gets one the first time somebody uses its thread */
const pathOf = async ({ _id, comment_productId, comment_path }, session) => {
    return comment_path ?? (await addMissingPaths({ productId: comment_productId, session })).get(String(_id))
}

class CommentService {
    static async createComment({ productId, userId, content, parentId }) {
        const id = toObjectId(productId, 'productId')
        const parent = parentId ? toObjectId(parentId, 'parentId') : null
        const values = {
            comment_productId: id,
            comment_userId: userId,
            comment_content: toText(content, 'content'),
            comment_parentId: parent
        }

        await findProductOnSale(id)
        if (!parent) return await createComment(values)
        return await withTransaction(async session => {
            const found = await holdComment({ commentId: parent, productId: id, session })
            if (!found) throw new NotFoundError('Parent comment not found')
            return await createComment({ ...values, parentPath: await pathOf(found, session), session })
        })
    }

    /** Without a parent: the top comments. With one: every reply below it. */
    static async getCommentByParentId({ productId, parentId, ...paging }) {
        const id = toObjectId(productId, 'productId')
        const { limit, page } = toPaging(paging)
        if (!parentId) return await findTopComments({ productId: id, limit, page })

        const found = await findComment({ commentId: toObjectId(parentId, 'parentId'), productId: id })
        if (!found) throw new NotFoundError('Parent comment not found')
        return await findReplies({ productId: id, path: await pathOf(found), limit, page })
    }

    /** Deletes a comment and its replies. Only the writer or the shop may do that. */
    static async deleteComment({ commentId, productId, userId }) {
        const id = toObjectId(productId, 'productId')
        const commentIdValue = toObjectId(commentId, 'commentId')

        return await withTransaction(async session => {
            const { product_shop } = await findProductOnSale(id, session)
            const found = await findComment({ commentId: commentIdValue, productId: id, session })
            if (!found) throw new NotFoundError('Comment not found')
            if (![found.comment_userId, product_shop].some(owner => owner.toString() === userId)) {
                throw new ForbiddenError('This is not your comment')
            }
            const path = await pathOf(found, session)
            return { deletedCount: await removeThread({ productId: id, path, session }) }
        })
    }

    /** For scripts/add-comment-paths.js. Answers with the number of products it went through. */
    static async addOldPaths() {
        const productIds = await findProductsWithOldComments()
        for (const productId of productIds) await addMissingPaths({ productId })
        return productIds.length
    }
}

module.exports = CommentService
