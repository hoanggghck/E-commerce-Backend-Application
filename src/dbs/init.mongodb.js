'use strict'

const mongoose = require('mongoose')
const { getMongoConfig } = require('../config/config.mongodb')

const connectMongo = async () => {
    const { uri, dbName } = getMongoConfig()
    if (process.env.MONGODB_DEBUG === 'true') mongoose.set('debug', { color: true })
    await mongoose.connect(uri, { dbName, maxPoolSize: 50 })
    // Unique indexes guard carts, stock and discount codes, so build them before the first request
    await Promise.all(Object.values(mongoose.models).map(model => model.init()))
}

const disconnectMongo = () => mongoose.disconnect()

module.exports = { connectMongo, disconnectMongo }
