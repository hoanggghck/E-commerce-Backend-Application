'use strict'

const {model, Schema } = require("mongoose");

const DOCUMENT_NAME = 'Key'
const COLLECTION_NAME= 'Keys'

const keyTokenSchema = new Schema({
    user: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: 'Shop'
    },
    publicKey: {
        type: String,
        required: true,
    },
    privateKey: {
        type: String,
        required: true
    },
    refreshTokensUsed: {
        type: Array, // da dc su dung
        default: [],
    },
    refreshToken: {
        type: String,
        required: true
    }
}, {
    collection: DOCUMENT_NAME,
    timestamps: true
})
// One key store per account. Every private request looks it up.
keyTokenSchema.index({ user: 1 }, { unique: true })

module.exports = model(COLLECTION_NAME, keyTokenSchema)
