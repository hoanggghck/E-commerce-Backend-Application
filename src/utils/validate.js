'use strict'

const { Types } = require('mongoose')
const { BadRequestError } = require('../core/error.response')

/*
    Request values are checked before they reach a query. Without this,
    a body such as { "email": { "$ne": null } } would run as a query operator.
*/

const toObjectId = (value, name = 'id') => {
    const isId = value instanceof Types.ObjectId || (typeof value === 'string' && /^[0-9a-f]{24}$/i.test(value))
    if (!isId) throw new BadRequestError(`${name} is not a valid id`)
    return new Types.ObjectId(value)
}

const toText = (value, name) => {
    if (typeof value !== 'string' || !value.trim()) throw new BadRequestError(`${name} is required`)
    return value.trim()
}

/** Discount codes are stored in capitals */
const toCode = (value, name) => toText(value, name).toUpperCase()

const toQuantity = (value, name = 'quantity', min = 1) => {
    const number = Number(value)
    if (value === null || value === '' || !Number.isInteger(number) || number < min) {
        throw new BadRequestError(`${name} must be a whole number from ${min}`)
    }
    return number
}

const MAX_LIMIT = 100

const toPaging = ({ limit = 50, page = 1 } = {}) => ({
    limit: Math.min(toQuantity(limit, 'limit'), MAX_LIMIT),
    page: toQuantity(page, 'page')
})

module.exports = { toObjectId, toText, toCode, toQuantity, toPaging }
