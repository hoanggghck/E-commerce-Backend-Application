'use strict'

const crypto = require('node:crypto')
const apiKeyModel = require('../models/apiKey.model')

const findByID = async (key) => {
    return await apiKeyModel.findOne({ key, status: true }).lean()
}

// A key that was taken back still works for this long
const KEEP_MS = 60 * 1000
const kept = new Map()

/** For every request. Only keys that exist are kept, so made-up keys cannot fill the memory. */
const findKeptByID = async (key) => {
    const found = kept.get(key)
    if (found && Date.now() < found.until) return found.objKey

    const objKey = await findByID(key)
    if (objKey) kept.set(key, { objKey, until: Date.now() + KEEP_MS })
    else kept.delete(key)
    return objKey
}

const createApiKey = async (permissions = ['0000']) => {
    return await apiKeyModel.create({ key: crypto.randomBytes(32).toString('hex'), permissions })
}

module.exports = {
    findByID,
    findKeptByID,
    createApiKey
}
