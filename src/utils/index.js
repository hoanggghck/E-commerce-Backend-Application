'use strict'

const _ = require('lodash')
const {Types} = require('mongoose')

const convertToObjectId = id => new Types.ObjectId(id)

/** A unique index refused the write */
const isDuplicateKey = error => error.code === 11000

const roundMoney = value => Math.round(value * 100) / 100

const getInforData = ({ fields = [], object = {} }) => {
    return _.pick(object, fields)
}

const selectData = (select = []) => {
    return Object.fromEntries(select.map(el => [el, 1]))
}

const unGetSelectData = (select = []) => {
    return Object.fromEntries(select.map(el => [el, 0]))
}

const removeUnderfineValueInObject = (obj) => {
    Object.keys(obj).forEach( key => {
        // 0 and '' are real values
        if (obj[key] === undefined || obj[key] === null) {
            delete obj[key]
        }
    })
    return obj
}

/** { a: { b: 1 } } → { "a.b": 1 }, so an update leaves the other fields of `a` as they are */
const updateNestedObject = obj => {
    const final = {}
    Object.keys(obj).forEach(key => {
        if (_.isPlainObject(obj[key])) {
            const response = updateNestedObject(obj[key])
            Object.keys(response).forEach( a => {
                final[`${key}.${a}`] = response[a]
            })
        } else {
            final[key] = obj[key]
        }
    })

    return final
}

module.exports = {
    getInforData,
    selectData,
    unGetSelectData,
    removeUnderfineValueInObject,
    updateNestedObject,
    convertToObjectId,
    isDuplicateKey,
    roundMoney,
    StatusCodes: require('./statusCodes.js'),
    ReasonPhrases: require('./reasonPhrases'),
}
