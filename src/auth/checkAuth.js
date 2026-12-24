'use strict'

const asyncHandle = require('../helpers/asyncHandler')
const { ForbiddenError } = require('../core/error.response')
const { findKeptByID } = require('../services/apiKey.service')

const HEADER = {
    API_KEY: 'x-api-key'
}

const apiKey = asyncHandle(async (req, res, next) => {
    const key = req.headers[HEADER.API_KEY]?.toString()
    const objKey = key && await findKeptByID(key)
    if (!objKey) throw new ForbiddenError('Invalid API key')

    req.objKey = objKey
    return next()
})

const permision = (permision) => {
    return (req, res, next) => {
        if (!req.objKey.permissions?.includes(permision)) return next(new ForbiddenError('permission denied'))
        return next()
    }
}

module.exports = {
    apiKey,
    permision,
}
