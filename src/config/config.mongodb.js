'use strict'

// Read when it is needed, so tests can set the variables first
const getMongoConfig = () => {
    const { MONGODB_URI, MONGODB_DB_NAME } = process.env
    if (!MONGODB_URI) throw new Error('MONGODB_URI is missing. Copy .env.example to .env and fill it in.')
    return { uri: MONGODB_URI, dbName: MONGODB_DB_NAME || 'shop' }
}

module.exports = { getMongoConfig }
