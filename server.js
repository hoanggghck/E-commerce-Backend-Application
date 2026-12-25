require('dotenv').config()
const cluster = require('node:cluster')
const app = require('./src/app')
const { connectMongo, disconnectMongo } = require('./src/dbs/init.mongodb')

const PORT = process.env.PORT || 3055

const start = async () => {
    await connectMongo()
    const server = app.listen(PORT, () => {
        console.log(`App is ready in port ${PORT}`)
    })

    const stop = () => {
        server.close(async () => {
            await disconnectMongo()
            // PM2 may have handed this process a connection it no longer takes. Stay until it is handed back.
            if (cluster.isWorker) await new Promise(done => setTimeout(done, 1000))
            process.exit(0)
        })
    }
    process.on('SIGINT', stop)
    process.on('SIGTERM', stop)
}

start().catch(error => {
    console.error(error.message)
    process.exit(1)
})
