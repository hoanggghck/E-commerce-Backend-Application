'use strict'

const { Success } = require('../core/success.response')
const CartService = require('../services/cart.service')

class CartController {
    addToCart = async (req, res, next) => {
        new Success({
            message: 'Add Success',
            metadata: await CartService.addToCart({ ...req.body, userId: req.user.userID })
        }).send(res)
    }

    updateCart = async (req, res, next) => {
        new Success({
            message: 'Update Success',
            metadata: await CartService.updateQuantity({ ...req.body, userId: req.user.userID })
        }).send(res)
    }

    deleteCart = async (req, res, next) => {
        new Success({
            message: 'Delete Success',
            metadata: await CartService.deleteFromCart({ ...req.body, userId: req.user.userID })
        }).send(res)
    }

    listToCart = async (req, res, next) => {
        new Success({
            message: 'Get Success',
            metadata: await CartService.getCart({ userId: req.user.userID })
        }).send(res)
    }
}

module.exports = new CartController()
