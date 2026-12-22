'use strict'

const crypto = require('node:crypto')
const fs = require('node:fs/promises')
const { getSignedUrl } = require('@aws-sdk/cloudfront-signer')
const { cloudinary } = require('../config/config.cloudinary')
const { S3, PutObjectCommand } = require('../config/s3.aws.config')
const { toText } = require('../utils/validate')

const LINK_LIFE = 60 * 1000

const createName = () => crypto.randomBytes(16).toString('hex')

// S3, read back through a signed CloudFront link
const uploadImageFormLocalS3 = async ({ file }) => {
    const name = createName()
    await S3.send(new PutObjectCommand({
        Bucket: process.env.AWS_BUCKET_NAME,
        Key: name,
        Body: file.buffer,
        ContentType: file.mimetype
    }))
    return {
        url: getSignedUrl({
            url: `${process.env.AWS_CLOUD_FRONT}/${name}`,
            keyPairId: process.env.AWS_CLOUD_FRONT_PUBLIC_KEY,
            dateLessThan: new Date(Date.now() + LINK_LIFE),
            privateKey: process.env.AWS_BUCKET_PRIVATE_KEY,
        })
    }
}

const uploadImageFormUrl = async ({ url, shopId }) => {
    const { secure_url } = await cloudinary.uploader.upload(toText(url, 'url'), { folder: `product/${shopId}` })
    return { image_url: secure_url }
}

const uploadImageFormLocal = async ({ path, shopId }) => {
    try {
        const result = await cloudinary.uploader.upload(path, { folder: `product/${shopId}` })
        return {
            image_url: result.secure_url,
            thumb_url: cloudinary.url(result.public_id, { height: 100, width: 100, format: 'jpg' })
        }
    } finally {
        // The copy on disk was only for the upload
        await fs.rm(path, { force: true })
    }
}

module.exports = {
    uploadImageFormUrl,
    uploadImageFormLocal,
    uploadImageFormLocalS3
}
