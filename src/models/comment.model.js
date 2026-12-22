'use strict'

const { model, Schema } = require("mongoose");

const DOCUMENT_NAME = 'Comment'
const COLLECTION_NAME = 'Comments'

const commentSchema = new Schema({
    comment_productId: { type: Schema.Types.ObjectId, ref: 'Product'},
    comment_userId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    comment_content: { type: String, default: ''},
    comment_left: { type: Number, default: 0},
    comment_right: { type: Number, default: 0},
    comment_parentId: { type: Schema.Types.ObjectId, ref: DOCUMENT_NAME},
    isDeleted: { type: Boolean, default: false }
}, {
    timestamps: true,
    collection: COLLECTION_NAME
})

module.exports = {
    comment: model(DOCUMENT_NAME, commentSchema)
}
