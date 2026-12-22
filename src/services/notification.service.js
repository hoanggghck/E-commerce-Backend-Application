'use strict'

const { notification } = require('../models/notification.model')
const { toPaging } = require('../utils/validate')

const CONTENT = {
    'ORDER-01': 'You have a new order',
    'ORDER-02': 'An order failed',
    'PROMOTION-01': 'A new discount code is ready',
    'SHOP-01': 'A new product was added to the shop'
}

const pushNotiToSystem = async ({ type, receiveId, senderId, options = {} }) => {
    return await notification.create({
        noti_type: type,
        noti_content: CONTENT[type],
        noti_senderId: senderId,
        noti_receiveId: receiveId,
        noti_options: options
    })
}

const listUserById = async ({ userId, type = 'All', ...paging }) => {
    const { limit, page } = toPaging(paging)
    return await notification.find({
        noti_receiveId: userId,
        ...(type !== 'All' && { noti_type: String(type) })
    })
        .sort({ _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('noti_type noti_senderId noti_content noti_options createdAt')
        .lean()
}

module.exports = {
    pushNotiToSystem,
    listUserById
}
