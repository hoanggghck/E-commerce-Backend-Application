'use strict'
const os = require('node:os')
const multer = require('multer')
const { BadRequestError } = require('../core/error.response')

const options = {
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, cb) => {
        const isImage = /^image\/(png|jpe?g|webp|gif)$/.test(file.mimetype)
        cb(isImage ? null : new BadRequestError('Only images can be uploaded'), isImage)
    }
}

const uploadMemory = multer({ ...options, storage: multer.memoryStorage() })

// Multer picks a random file name, so nothing from the client ends up in the path
const uploadDisk = multer({ ...options, dest: os.tmpdir() })

module.exports = {
    uploadMemory,
    uploadDisk // recommend
}
