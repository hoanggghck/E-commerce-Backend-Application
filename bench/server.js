'use strict'

/*
    The API in a process of its own, started by bench/load.js. In one process with the load,
    the two would wait for each other and the numbers would be about both.
*/

const app = require('../src/app')
const { connectMongo } = require('../src/dbs/init.mongodb')

const start = async () => {
    // Hard rule 2: the address comes from the script that started the database, never from .env or the shell
    process.env.MONGODB_URI = process.argv[2]
    await connectMongo()
    const server = app.listen(0, '127.0.0.1', () => process.send({ port: server.address().port }))
}

// Also when the script that started this one is stopped halfway
process.on('disconnect', () => process.exit(0))

start().catch(error => {
    console.error(error)
    process.exit(1)
})
