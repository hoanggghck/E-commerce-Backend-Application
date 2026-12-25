'use strict'

const { model, Schema } = require("mongoose");

const DOCUMENT_NAME = 'Comment'
const COLLECTION_NAME = 'Comments'

const commentSchema = new Schema({
    comment_productId: { type: Schema.Types.ObjectId, ref: 'Product'},
    comment_userId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    comment_content: { type: String, default: ''},
    comment_parentId: { type: Schema.Types.ObjectId, ref: DOCUMENT_NAME},
    // The ids from the top comment down to this one, with a slash between them
    comment_path: { type: String, required: true },
    isDeleted: { type: Boolean, default: false }
}, {
    timestamps: true,
    collection: COLLECTION_NAME
})
// A thread is one range of paths, already in the order it is read
commentSchema.index({ comment_productId: 1, comment_path: 1 })

module.exports = {
    comment: model(DOCUMENT_NAME, commentSchema)
}
