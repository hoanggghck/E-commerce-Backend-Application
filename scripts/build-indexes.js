'use strict'

/*
    Builds the indexes the database does not have yet. The deploy runs it before it touches the
    live server: when an index cannot be built, the deploy stops here and the old server goes on.
    Running it again does no harm.
*/

require('dotenv').config()
// Requires every model, so all of them are known below
require('../src/app')
const { connectMongo, disconnectMongo } = require('../src/dbs/init.mongodb')

const run = async () => {
    await connectMongo()
    console.log('All indexes are there')
    await disconnectMongo()
}

run().catch(error => {
    console.error(error.message)
    process.exit(1)
})
