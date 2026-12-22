'use strict'

const { Success } = require('../core/success.response')
const { listUserById } = require('../services/notification.service')

class NotificationController {
  getListNotiByUser = async ( req, res, next ) => {
    new Success({
      message: "Get success",
      metadata: await listUserById({ ...req.query, userId: req.user.userID })
    }).send(res)
  }
}

module.exports = new NotificationController()