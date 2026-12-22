'use strict'

const express = require('express')
const router = express.Router()

const checkoutController = require('../../controllers/checkout.controller')
const asyncHandle = require('../../helpers/asyncHandler')
const { authentication } = require('../../auth/authUtils')

router.use(authentication)
router.post('/review', asyncHandle(checkoutController.checkoutReview))
router.post('/order', asyncHandle(checkoutController.orderByUser))
router.get('/order', asyncHandle(checkoutController.getOrdersByUser))
router.get('/order/:orderId', asyncHandle(checkoutController.getOneOrderByUser))

module.exports = router
