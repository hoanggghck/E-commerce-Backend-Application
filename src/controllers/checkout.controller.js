'use strict'

const { Created, Success } = require('../core/success.response')
const CheckoutService = require('../services/checkout.service')

class CheckoutController {
    checkoutReview = async (req, res, next) => {
        const { checkoutOrder, shopOrders } = await CheckoutService.checkoutReview({
            userId: req.user.userID,
            discounts: req.body.discounts
        })
        new Success({
            message: 'Review Success',
            metadata: { checkoutOrder, shopOrders: shopOrders.map(({ discountId, ...shop }) => shop) }
        }).send(res)
    }

    orderByUser = async (req, res, next) => {
        new Created({
            message: 'Order Success',
            metadata: await CheckoutService.orderByUser({
                userId: req.user.userID,
                discounts: req.body.discounts,
                address: req.body.address
            })
        }).send(res)
    }

    getOrdersByUser = async (req, res, next) => {
        new Success({
            message: 'Get Success',
            metadata: await CheckoutService.getOrdersByUser({ ...req.query, userId: req.user.userID })
        }).send(res)
    }

    getOneOrderByUser = async (req, res, next) => {
        new Success({
            message: 'Get Success',
            metadata: await CheckoutService.getOneOrderByUser({ orderId: req.params.orderId, userId: req.user.userID })
        }).send(res)
    }
}

module.exports = new CheckoutController()
