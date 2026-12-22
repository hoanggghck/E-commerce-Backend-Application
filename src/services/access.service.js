'use strict'
const bcrypt = require('bcrypt')

const shopModel = require('../models/shop.model')
const KeyTokenService = require('./keyToken.service')
const { createTokenPair } = require('../auth/authUtils')
const { getInforData } = require('../utils')
const { toText } = require('../utils/validate')
const { BadRequestError, AuthFailureError, ForbiddenError, ConflictRequestError } = require('../core/error.response')
const { generateToken } = require('../utils/token')

const RoleShop = {
    SHOP: 'SHOP',
    WRITER: 'WRITER',
    EDITOR: 'EDITOR',
    ADMIN: 'ADMIN'
}

const MIN_PASSWORD = 8
const toEmail = (value) => toText(value, 'email').toLowerCase()

/** Creates fresh keys and tokens, and remembers them for this shop */
const startSession = async (shop) => {
    const { privateKey, publicKey } = generateToken()
    const tokens = await createTokenPair({ userID: shop._id, email: shop.email }, publicKey, privateKey)
    await KeyTokenService.createKeyToken({
        userID: shop._id,
        refreshToken: tokens.refreshToken,
        privateKey, publicKey
    })
    return {
        shop: getInforData({ fields: ['_id', 'name', 'email'], object: shop }),
        tokens
    }
}

class AccessService {
    /*
        A refresh token works once. If a used one comes back, somebody copied it,
        so the whole session ends and the shop has to log in again.
    */
    static handleRefreshToken = async ({ keyStore, user, refreshToken }) => {
        const { userID, email } = user
        const endSession = async () => {
            await KeyTokenService.removeKeyByID(keyStore._id)
            throw new ForbiddenError('This refresh token was used before. Please log in again')
        }
        if (keyStore.refreshTokensUsed.includes(refreshToken)) return await endSession()
        if (keyStore.refreshToken !== refreshToken) throw new AuthFailureError('Invalid refresh token')

        const tokens = await createTokenPair({ userID, email }, keyStore.publicKey, keyStore.privateKey)
        const rotated = await KeyTokenService.rotateRefreshToken({
            id: keyStore._id,
            oldToken: refreshToken,
            newToken: tokens.refreshToken
        })
        if (!rotated) return await endSession()

        return { user: { userID, email }, tokens }
    }

    static logIn = async ({ email, password }) => {
        const shop = await shopModel.findOne({ email: toEmail(email) }).lean()
        const match = shop && await bcrypt.compare(toText(password, 'password'), shop.password)
        // Same answer for both cases, so nobody can probe which emails exist
        if (!match) throw new AuthFailureError('Wrong email or password')

        return await startSession(shop)
    }

    static logOut = async ({ keyStore }) => {
        return await KeyTokenService.removeKeyByID(keyStore._id)
    }

    static signUp = async ({ name, email, password }) => {
        const shopName = toText(name, 'name')
        const shopEmail = toEmail(email)
        if (toText(password, 'password').length < MIN_PASSWORD) {
            throw new BadRequestError(`password needs at least ${MIN_PASSWORD} characters`)
        }
        if (await shopModel.exists({ email: shopEmail })) throw new ConflictRequestError('Shop already registered')

        const shop = await shopModel.create({
            name: shopName,
            email: shopEmail,
            password: await bcrypt.hash(password.trim(), 10),
            roles: [RoleShop.SHOP]
        })
        return await startSession(shop)
    }
}

module.exports = AccessService
