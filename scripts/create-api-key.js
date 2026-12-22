'use strict'

require('dotenv').config()
const { connectMongo, disconnectMongo } = require('../src/dbs/init.mongodb')
const { createApiKey } = require('../src/services/apiKey.service')

const run = async () => {
    await connectMongo()
    const { key } = await createApiKey()
    console.log(`x-api-key: ${key}`)
    await disconnectMongo()
}

run().catch(error => {
    console.error(error.message)
    process.exit(1)
})
