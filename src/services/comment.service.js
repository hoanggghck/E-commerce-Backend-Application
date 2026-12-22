'use strict'

const { ForbiddenError, NotFoundError } = require('../core/error.response')
const { withTransaction } = require('../helpers/transaction')
const { comment } = require('../models/comment.model')
const { product } = require('../models/product.model')
const { toObjectId, toPaging, toText } = require('../utils/validate')

/*
    Replies are stored as a nested set: every comment has a left and a right number,
    and its replies lie between them. A whole thread is read with one query.
*/

const shift = async ({ productId, from, by, session }) => {
    for (const side of ['comment_left', 'comment_right']) {
        await comment.updateMany({ comment_productId: productId, [side]: { $gte: from } }, { $inc: { [side]: by } }, { session })
    }
}

/** Writing to the product makes comments on it wait for each other, so the numbers stay right */
const lockProduct = async (productId, session) => {
    const found = await product.findOneAndUpdate({ _id: productId, isPublish: true }, { $inc: { __v: 1 } }, { session, timestamps: false }).lean()
    if (!found) throw new NotFoundError('Product not found')
    return found
}

class CommentService {
    static async createComment({ productId, userId, content, parentId }) {
        const id = toObjectId(productId, 'productId')
        const parent = parentId ? toObjectId(parentId, 'parentId') : null
        const text = toText(content, 'content')

        return await withTransaction(async session => {
            await lockProduct(id, session)
            let left
            if (parent) {
                const found = await comment.findOne({ _id: parent, comment_productId: id }).session(session)
                if (!found) throw new NotFoundError('Parent comment not found')
                left = found.comment_right
                await shift({ productId: id, from: left, by: 2, session })
            } else {
                const last = await comment.findOne({ comment_productId: id }).sort({ comment_right: -1 }).session(session)
                left = (last?.comment_right ?? 0) + 1
            }
            const [created] = await comment.create([{
                comment_productId: id,
                comment_userId: userId,
                comment_content: text,
                comment_parentId: parent,
                comment_left: left,
                comment_right: left + 1
            }], { session })
            return created
        })
    }

    /** Without a parent: the top comments. With one: every reply below it. */
    static async getCommentByParentId({ productId, parentId, ...paging }) {
        const id = toObjectId(productId, 'productId')
        const { limit, page } = toPaging(paging)
        const filter = { comment_productId: id }
        if (parentId) {
            const found = await comment.findOne({ _id: toObjectId(parentId, 'parentId'), comment_productId: id }).lean()
            if (!found) throw new NotFoundError('Parent comment not found')
            filter.comment_left = { $gt: found.comment_left, $lt: found.comment_right }
        } else {
            filter.comment_parentId = null
        }

        return await comment.find(filter)
            .sort({ comment_left: 1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .select('comment_left comment_right comment_content comment_parentId comment_userId createdAt')
            .lean()
    }

    /** Deletes a comment and its replies. Only the writer or the shop may do that. */
    static async deleteComment({ commentId, productId, userId }) {
        const id = toObjectId(productId, 'productId')
        const commentIdValue = toObjectId(commentId, 'commentId')

        return await withTransaction(async session => {
            const { product_shop } = await lockProduct(id, session)
            const found = await comment.findOne({ _id: commentIdValue, comment_productId: id }).session(session)
            if (!found) throw new NotFoundError('Comment not found')
            if (![found.comment_userId, product_shop].some(owner => owner.toString() === userId)) {
                throw new ForbiddenError('This is not your comment')
            }

            const { comment_left: left, comment_right: right } = found
            const { deletedCount } = await comment.deleteMany({
                comment_productId: id,
                comment_left: { $gte: left, $lte: right }
            }, { session })
            await shift({ productId: id, from: right + 1, by: left - right - 1, session })
            return { deletedCount }
        })
    }
}

module.exports = CommentService
