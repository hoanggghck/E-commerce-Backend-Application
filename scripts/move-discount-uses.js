'use strict'

/*
    Moves the uses of every discount code out of the code itself, into DiscountUsages.
    Run it once after the deploy that brings DiscountUsages, never before: the older code
    counts only what is in the array. Running it again, or stopping it halfway, does no harm.
*/

require('dotenv').config()
const { connectMongo, disconnectMongo } = require('../src/dbs/init.mongodb')
const DiscountService = require('../src/services/discount.service')

const run = async () => {
    await connectMongo()
    console.log(`Uses moved: ${await DiscountService.moveOldUses()}`)
    await disconnectMongo()
}

run().catch(error => {
    console.error(error.message)
    process.exit(1)
})
