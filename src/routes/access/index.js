'use strict'

const express = require('express')
const router = express.Router()

const accessController = require('../../controllers/access.controller')
const asyncHandle = require('../../helpers/asyncHandler')
const { authentication, authenticationRefresh } = require('../../auth/authUtils')

router.post('/signup', asyncHandle(accessController.signUP))
router.post('/login', asyncHandle(accessController.logIn))
router.post('/logout', authentication, asyncHandle(accessController.logOut))
router.post('/handlerefreshtoken', authenticationRefresh, asyncHandle(accessController.handleRefreshToken))

module.exports = router
