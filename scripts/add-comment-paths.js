'use strict'

/*
    Gives every comment from before `comment_path` its path and removes its left and right number.
    Run it once after the deploy that brings the paths, never before: the older code reads the
    numbers. Running it again, or stopping it halfway, does no harm.
*/

require('dotenv').config()
const { connectMongo, disconnectMongo } = require('../src/dbs/init.mongodb')
const CommentService = require('../src/services/comment.service')

const run = async () => {
    await connectMongo()
    console.log(`Products whose comments got their paths: ${await CommentService.addOldPaths()}`)
    await disconnectMongo()
}

run().catch(error => {
    console.error(error.message)
    process.exit(1)
})
