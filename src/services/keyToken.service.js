'use strict'

const keyTokenModel = require('../models/keyToken.model')
const { isDuplicateKey } = require('../utils')

class KeyTokenService {
    /** A new login replaces the old keys, which signs out every earlier session. */
    static createKeyToken = async ({ userID, publicKey, privateKey, refreshToken, retries = 5 }) => {
        try {
            return await keyTokenModel.findOneAndUpdate(
                { user: userID },
                { publicKey, privateKey, refreshTokensUsed: [], refreshToken },
                { upsert: true, returnDocument: 'after', runValidators: true }
            )
        } catch (error) {
            // Another login of this account stored its keys in the meantime
            if (!isDuplicateKey(error) || !retries) throw error
            return await KeyTokenService.createKeyToken({ userID, publicKey, privateKey, refreshToken, retries: retries - 1 })
        }
    }

    /** Swaps the refresh token. Returns null when another request already used it. */
    static rotateRefreshToken = async ({ id, oldToken, newToken }) => {
        return await keyTokenModel.findOneAndUpdate(
            { _id: id, refreshToken: oldToken },
            { $set: { refreshToken: newToken }, $addToSet: { refreshTokensUsed: oldToken } },
            { returnDocument: 'after' }
        )
    }

    /** What an access token is checked with. The rest of the key store stays in the database. */
    static findPublicKey = async (userID) => {
        return await keyTokenModel.findOne({ user: userID }).select('publicKey').lean()
    }

    static findUserID = async (userID) => {
        return await keyTokenModel.findOne({ user: userID })
    }

    static removeKeyByID = async (id) => {
        return await keyTokenModel.deleteOne({ _id: id })
    }
}

module.exports = KeyTokenService
