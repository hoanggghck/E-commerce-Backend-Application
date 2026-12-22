'use strict'

const mongoose = require('mongoose')

/** Everything inside happens, or nothing does. MongoDB runs `work` again when two of them collide. */
const withTransaction = (work) => mongoose.connection.transaction(work)

module.exports = { withTransaction }
