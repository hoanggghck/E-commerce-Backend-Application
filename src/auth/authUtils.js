'use strict'

const crypto = require('node:crypto')
const JWT = require('jsonwebtoken')
const asyncHandle = require('../helpers/asyncHandler')
const { AuthFailureError } = require('../core/error.response')
const { findPublicKey, findUserID } = require('../services/keyToken.service')

const HEADER = {
    CLIENT_ID: 'x-client-id',
    AUTHORIZATION: 'authorization',
    REFRESHTOKEN: 'refreshtoken'
}

const createTokenPair = async (payload, publicKey, privateKey) => {
    // The random id keeps two tokens made in the same second different
    const sign = (key, expiresIn) => JWT.sign(payload, key, { expiresIn, jwtid: crypto.randomUUID() })
    return {
        accessToken: sign(publicKey, '2 days'),
        refreshToken: sign(privateKey, '7 days')
    }
}

const verifyJWT = (token, keySecret) => JWT.verify(token, keySecret)

const findKeyStore = async (req, find) => {
    const userID = req.headers[HEADER.CLIENT_ID]
    if (!/^[0-9a-f]{24}$/i.test(userID)) throw new AuthFailureError('Invalid Request')

    const keyStore = await find(userID)
    if (!keyStore) throw new AuthFailureError('Please log in again')
    return { userID, keyStore }
}

const checkOwner = (decodeUser, userID) => {
    if (decodeUser.userID !== userID) throw new AuthFailureError('Invalid User')
    return decodeUser
}

/** For every private route. Accepts the access token only. */
const authentication = asyncHandle(async (req, res, next) => {
    const { userID, keyStore } = await findKeyStore(req, findPublicKey)
    const accessToken = req.headers[HEADER.AUTHORIZATION]?.replace(/^Bearer /i, '')
    if (!accessToken) throw new AuthFailureError('Invalid Request')

    req.user = checkOwner(verifyJWT(accessToken, keyStore.publicKey), userID)
    req.keyStore = keyStore
    return next()
})

/** Only for the route that trades a refresh token for a new pair. */
const authenticationRefresh = asyncHandle(async (req, res, next) => {
    const { userID, keyStore } = await findKeyStore(req, findUserID)
    const refreshToken = req.headers[HEADER.REFRESHTOKEN]
    if (!refreshToken) throw new AuthFailureError('Invalid Request')

    req.user = checkOwner(verifyJWT(refreshToken, keyStore.privateKey), userID)
    req.keyStore = keyStore
    req.refreshToken = refreshToken
    return next()
})

module.exports = {
    createTokenPair,
    authentication,
    authenticationRefresh,
    verifyJWT
}
