const express = require('express')
const morgan = require('morgan')
const compression = require('compression')
const { default: helmet } = require('helmet')
const { NotFoundError } = require('./core/error.response')
const { toErrorResponse } = require('./helpers/errorHandler')

const app = express()

// init middleware
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'))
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
