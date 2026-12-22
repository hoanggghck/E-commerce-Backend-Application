'use strict'

const crypto = require('node:crypto')
const apiKeyModel = require('../models/apiKey.model')

const findByID = async (key) => {
    return await apiKeyModel.findOne({ key, status: true }).lean()
}

const createApiKey = async (permissions = ['0000']) => {
    return await apiKeyModel.create({ key: crypto.randomBytes(32).toString('hex'), permissions })
}

module.exports = {
    findByID,
    createApiKey
}
