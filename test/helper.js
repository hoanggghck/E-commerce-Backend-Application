'use strict'

process.env.NODE_ENV = 'test'

const { after, before } = require('node:test')
const { MongoMemoryReplSet } = require('mongodb-memory-server')
const request = require('supertest')
const app = require('../src/app')
const { connectMongo, disconnectMongo } = require('../src/dbs/init.mongodb')
const { createApiKey } = require('../src/services/apiKey.service')

let key
let shopCount = 0

/** Real MongoDB in memory, as a replica set because checkout needs transactions */
const useDatabase = () => {
    let mongo
    before(async () => {
        mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } })
        process.env.MONGODB_URI = mongo.getUri()
        await connectMongo()
        key = (await createApiKey()).key
    })
    after(async () => {
        await disconnectMongo()
        await mongo?.stop()
    })
}

/** Sends a request the way a client does: API key, then the login of `shop` if there is one */
const call = (method, path, { shop, body, headers = {} } = {}) => {
    const req = request(app)[method](`/v1/api${path}`).set('x-api-key', key)
    if (shop) req.set('x-client-id', shop.id).set('authorization', shop.accessToken)
    req.set(headers)
    return body ? req.send(body) : req
}

const signUp = async (name = 'shop') => {
    const email = `${name}-${++shopCount}@example.com`
    const { body } = await call('post', '/shop/signup', { body: { name, email, password: 'password-1' } })
    return { email, id: body.metadata.shop._id, ...body.metadata.tokens }
}

const addProduct = async (shop, fields = {}, publish = true) => {
    const { body } = await call('post', '/product/create', {
        shop,
        body: {
            product_name: 'Lamp',
            product_thumb: 'lamp.jpg',
            product_description: 'A warm lamp',
            product_price: 100,
            product_quantity: 10,
            product_type: 'Electronic',
            product_attributes: { manufacturer: 'Acme', color: 'red' },
            ...fields
        }
    })
    if (publish) await call('post', `/product/publish/${body.metadata._id}`, { shop })
    return body.metadata
}

const addDiscount = (shop, fields = {}) => call('post', '/discount', {
    shop,
    body: {
        name: 'Sale',
        description: 'Ten percent off',
        type: 'percentage',
        code: 'TEN',
        value: 10,
        startDate: new Date(Date.now() - 86400000),
        endDate: new Date(Date.now() + 86400000),
        maxUse: 5,
        maxUserPerUse: 1,
        ...fields
    }
})

module.exports = { app, useDatabase, call, signUp, addProduct, addDiscount }
