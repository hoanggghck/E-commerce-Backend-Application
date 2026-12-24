'use strict'

const assert = require('node:assert/strict')
const { describe, it } = require('node:test')
const request = require('supertest')
const { app, useDatabase, call, signUp } = require('./helper')
const apiKeyModel = require('../src/models/apiKey.model')
const keyTokenModel = require('../src/models/keyToken.model')
const { createApiKey } = require('../src/services/apiKey.service')

const refresh = (shop, token = shop.refreshToken) =>
    call('post', '/shop/handlerefreshtoken', { headers: { 'x-client-id': shop.id, refreshtoken: token } })

describe('access', () => {
    useDatabase()

    it('answers the health check without an API key', async () => {
        assert.equal((await request(app).get('/check')).status, 200)
    })

    it('refuses the API without a valid key', async () => {
        assert.equal((await request(app).get('/v1/api/product/get')).status, 403)
        assert.equal((await request(app).get('/v1/api/product/get').set('x-api-key', 'nope')).status, 403)
    })

    it('refuses an API key that was taken back, a minute later at the latest', async (t) => {
        const { key } = await createApiKey()
        const status = async () => (await call('get', '/product/get', { headers: { 'x-api-key': key } })).status
        assert.equal(await status(), 200)
        await apiKeyModel.updateOne({ key }, { status: false })
        t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 60 * 1000 })
        assert.equal(await status(), 403)
    })

    it('answers 404 for an unknown route', async () => {
        assert.equal((await call('get', '/nothing')).status, 404)
    })

    it('signs up once per email and never returns the password', async () => {
        const body = { name: 'A', email: 'Same@Example.com', password: 'password-1' }
        const first = await call('post', '/shop/signup', { body })
        assert.equal(first.status, 201)
        assert.deepEqual(Object.keys(first.body.metadata.shop).sort(), ['_id', 'email', 'name'])
        assert.equal((await call('post', '/shop/signup', { body: { ...body, email: 'same@example.com' } })).status, 409)
    })

    it('refuses bad sign-up data', async () => {
        assert.equal((await call('post', '/shop/signup', { body: { name: 'A', email: 'b@example.com', password: 'short' } })).status, 400)
        assert.equal((await call('post', '/shop/signup', { body: {} })).status, 400)
    })

    it('logs in with the right password only', async () => {
        const { email } = await signUp()
        assert.equal((await call('post', '/shop/login', { body: { email, password: 'password-1' } })).status, 200)
        assert.equal((await call('post', '/shop/login', { body: { email, password: 'password-2' } })).status, 401)
        assert.equal((await call('post', '/shop/login', { body: { email: { $ne: null }, password: 'password-1' } })).status, 400)
    })

    it('opens private routes with the access token', async () => {
        const shop = await signUp()
        assert.equal((await call('get', '/cart/get-list', { shop })).status, 200)
        assert.equal((await call('get', '/cart/get-list', { shop: { ...shop, accessToken: `Bearer ${shop.accessToken}` } })).status, 200)
    })

    it('refuses missing, broken, foreign and refresh tokens on private routes', async () => {
        const [shop, other] = [await signUp(), await signUp()]
        const statusWith = async (login) => (await call('get', '/cart/get-list', { shop: login })).status
        assert.equal((await call('get', '/cart/get-list')).status, 401)
        assert.equal(await statusWith({ ...shop, accessToken: 'broken' }), 401)
        assert.equal(await statusWith({ ...shop, id: 'broken' }), 401)
        assert.equal(await statusWith({ ...shop, accessToken: other.accessToken }), 401)
        assert.equal(await statusWith({ ...shop, accessToken: shop.refreshToken }), 401)
    })

    it('gives a new pair right after sign-up', async () => {
        const shop = await signUp()
        const { status, body } = await refresh(shop)
        assert.equal(status, 200)
        assert.notEqual(body.metadata.tokens.refreshToken, shop.refreshToken)
        assert.equal((await refresh(shop, body.metadata.tokens.refreshToken)).status, 200)
    })

    it('ends the session when a used refresh token comes back', async () => {
        const shop = await signUp()
        const { tokens } = (await refresh(shop)).body.metadata
        assert.equal((await refresh(shop)).status, 403)
        assert.equal((await refresh(shop, tokens.refreshToken)).status, 401)
        assert.equal((await call('get', '/cart/get-list', { shop: { ...shop, ...tokens } })).status, 401)
    })

    it('closes the session on logout', async () => {
        const shop = await signUp()
        assert.equal((await call('post', '/shop/logout', { shop })).status, 200)
        assert.equal((await call('get', '/cart/get-list', { shop })).status, 401)
    })

    it('keeps one key store when an account logs in many times at once', async () => {
        const shop = await signUp()
        await call('post', '/shop/logout', { shop })
        const body = { email: shop.email, password: 'password-1' }
        const logins = await Promise.all(Array.from({ length: 10 }, () => call('post', '/shop/login', { body })))
        assert.deepEqual(logins.map(({ status }) => status), Array(10).fill(200))
        assert.equal(await keyTokenModel.countDocuments({ user: shop.id }), 1)
    })

    it('needs a login to upload, and accepts images only', async () => {
        const shop = await signUp()
        assert.equal((await call('post', '/upload/thumb')).status, 401)
        const text = await call('post', '/upload/thumb', { shop }).attach('file', Buffer.from('hi'), 'a.txt')
        assert.equal(text.status, 400)
    })
})
