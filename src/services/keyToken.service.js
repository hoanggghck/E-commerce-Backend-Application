'use strict'

const keyTokenModel = require('../models/keyToken.model')

class KeyTokenService {
    /** A new login replaces the old keys, which signs out every earlier session. */
    static createKeyToken = async ({ userID, publicKey, privateKey, refreshToken }) => {
        return await keyTokenModel.findOneAndUpdate(
            { user: userID },
            { publicKey, privateKey, refreshTokensUsed: [], refreshToken },
            { upsert: true, returnDocument: 'after', runValidators: true }
        )
    }

    /** Swaps the refresh token. Returns null when another request already used it. */
    static rotateRefreshToken = async ({ id, oldToken, newToken }) => {
        return await keyTokenModel.findOneAndUpdate(
            { _id: id, refreshToken: oldToken },
            { $set: { refreshToken: newToken }, $addToSet: { refreshTokensUsed: oldToken } },
            { returnDocument: 'after' }
        )
    }

    static findUserID = async (userID) => {
        return await keyTokenModel.findOne({ user: userID })
    }

    static removeKeyByID = async (id) => {
        return await keyTokenModel.deleteOne({ _id: id })
    }
}

module.exports = KeyTokenService
