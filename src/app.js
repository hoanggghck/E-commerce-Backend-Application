const express = require('express')
const morgan = require('morgan')
const compression = require('compression')
const { default: helmet } = require('helmet')
const { NotFoundError } = require('./core/error.response')
const { toErrorResponse } = require('./helpers/errorHandler')

const app = express()

/** One line per request that a log tool can read. Without the query: what a client puts there is not ours to keep. */
const toJsonLine = (tokens, req, res) => JSON.stringify({
    time: tokens.date(req, res, 'iso'),
    method: tokens.method(req, res),
    path: tokens.url(req, res).split('?')[0],
    status: Number(tokens.status(req, res)) || null,
    ms: Number(tokens['response-time'](req, res)) || null
})

// init middleware
if (process.env.NODE_ENV !== 'test') app.use(morgan(process.env.NODE_ENV === 'production' ? toJsonLine : 'dev'))
app.use(helmet())
app.use(compression())
app.use(express.json())
app.use(express.urlencoded({
    extended: true
}))

// init Router
app.use('/', require('./routes'))

app.use((req, res, next) => next(new NotFoundError(`No route for ${req.method} ${req.path}`)))

app.use((err, req, res, next) => {
    const { status, message } = toErrorResponse(err)
    if (status >= 500) console.error(err)
    return res.status(status).json({
        status: 'error',
        code: status,
        message
    })
})

module.exports = app
