'use strict'

const { StatusCodes, ReasonPhrases } = require('../utils')

/** Turns any thrown error into a status and a message that is safe to show. */
const toErrorResponse = (err) => {
    // Our own errors, and body-parser errors such as broken JSON
    if (err.status && err.status < 500) return { status: err.status, message: err.message }

    switch (err.name) {
        case 'TokenExpiredError':
        case 'JsonWebTokenError':
        case 'NotBeforeError':
            return { status: StatusCodes.UNAUTHORIZED, message: err.message }
        case 'CastError':
        case 'ValidationError':
        case 'MulterError':
            return { status: StatusCodes.BAD_REQUEST, message: err.message }
    }
    if (err.code === 11000) return { status: StatusCodes.CONFLICT, message: 'It already exists' }

    return { status: StatusCodes.INTERNAL_SERVER_ERROR, message: ReasonPhrases.INTERNAL_SERVER_ERROR }
}

module.exports = { toErrorResponse }
