'use strict'

const express = require('express')
const { apiKey, permision } = require('../auth/checkAuth')
const router = express.Router()

// Health check, open to load balancers
router.get('/check', (req, res) => {
    res.status(200).json({ message: 'success' })
})

router.use('/v1/api', apiKey, permision('0000'))

router.use('/v1/api/product', require('./product'))
router.use('/v1/api/discount', require('./discount'))
router.use('/v1/api/cart', require('./cart'))
router.use('/v1/api/checkout', require('./checkout'))
router.use('/v1/api/comment', require('./comment'))
router.use('/v1/api/notification', require('./notification'))
router.use('/v1/api/upload', require('./upload'))
router.use('/v1/api/shop', require('./access'))

module.exports = router
