'use strict'

const { comment } = require('../comment.model')

const joinPath = (parentPath, id) => parentPath ? `${parentPath}/${id}` : `${id}`

// Everything that starts with `path/`. In the order of the index, 0 is the character after the slash.
const pathsBelow = (path) => ({ $gt: `${path}/`, $lt: `${path}0` })

const createComment = async ({ parentPath, session, ...values }) => {
    const created = new comment(values)
    created.comment_path = joinPath(parentPath, created._id)
    return await created.save({ session })
}

const findComment = async ({ commentId, productId, session }) => {
    return await comment.findOne({ _id: commentId, comment_productId: productId }).session(session ?? null).lean()
}

/** Writing to a comment makes a reply to it and its removal wait for each other, so no reply stays behind alone */
const holdComment = async ({ commentId, productId, session }) => {
    return await comment.findOneAndUpdate(
        { _id: commentId, comment_productId: productId },
        { $inc: { __v: 1 } },
        { returnDocument: 'after', timestamps: false, session }
    ).lean()
}

const listComments = async ({ filter, limit, page }) => {
    return await comment.find(filter)
        .sort({ comment_path: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('comment_content comment_parentId comment_userId createdAt')
        .lean()
}

const findTopComments = async ({ productId, limit, page }) => {
    return await listComments({ filter: { comment_productId: productId, comment_parentId: null }, limit, page })
}

const findReplies = async ({ productId, path, limit, page }) => {
    return await listComments({ filter: { comment_productId: productId, comment_path: pathsBelow(path) }, limit, page })
}

/** Removes a comment and every reply below it */
const removeThread = async ({ productId, path, session }) => {
    const { deletedCount } = await comment.deleteMany({
        comment_productId: productId,
        comment_path: { $gte: path, $lt: `${path}0` }
    }, { session })
    return deletedCount
}

const findProductsWithOldComments = async () => {
    return await comment.distinct('comment_productId', { comment_path: null })
}

/**
 * Comments from before `comment_path` have a left and a right number instead. This gives those of
 * one product their path, and answers with the path of every comment of the product by its id.
 */
const addMissingPaths = async ({ productId, session }) => {
    // By its left number a comment comes after the one it replies to
    const comments = await comment.find({ comment_productId: productId })
        .sort({ comment_left: 1 })
        .select('comment_parentId comment_path')
        .session(session ?? null)
        .lean()
    const paths = new Map()
    const updates = []
    for (const { _id, comment_parentId, comment_path } of comments) {
        const path = comment_path ?? joinPath(paths.get(String(comment_parentId)), _id)
        paths.set(String(_id), path)
        if (!comment_path) {
            const update = { $set: { comment_path: path }, $unset: { comment_left: '', comment_right: '' } }
            updates.push({ updateOne: { filter: { _id }, update, timestamps: false } })
        }
    }
    // Replies first: when this stops halfway, no comment with a path has a reply without one
    if (updates.length) await comment.bulkWrite(updates.reverse(), { session, strict: false })
    return paths
}

module.exports = {
    createComment,
    findComment,
    holdComment,
    findTopComments,
    findReplies,
    removeThread,
    findProductsWithOldComments,
    addMissingPaths
}
