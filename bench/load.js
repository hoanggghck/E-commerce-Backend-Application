'use strict'

/*
    Sends the API as many requests as it can answer, on the data of bench/seed.js, and prints
    how many that is and how long one takes.

        node bench/load.js               every flow
        node bench/load.js order cart    only these

    Every run seeds again, so a run before a change and a run after it start from the same
    data. Run it twice before a change: the gap between the two is the noise.

    Other programs on the machine slow the API down for a while and then stop. So a flow is
    not measured in one go but in short rounds, in turns with the other flows, and the middle
    round counts. The slowest and the fastest round show how far to trust it.
*/

const { fork } = require('node:child_process')
const { once } = require('node:events')
const os = require('node:os')
const path = require('node:path')
const { performance } = require('node:perf_hooks')
const { setTimeout: wait } = require('node:timers/promises')
const autocannon = require('autocannon')
const { startSeededDatabase } = require('./seed')
const { product } = require('../src/models/product.model')

// Fewer than the 50 connections the API keeps to MongoDB, so that no request waits for one
const CONNECTIONS = 20
// An odd number, so that one of them is the middle
const ROUNDS = 5
const ROUND_SECONDS = 1.5

const SEARCH_WORDS = ['lamp', 'chair', 'table', 'jacket', 'phone', 'camera', 'mirror', 'cabinet']
const PRODUCTS_IN_CART = 5

const at = (list, i) => list[i % list.length]
const get = (path) => ({ method: 'GET', path })
const post = (path, buyer, body) => ({ method: 'POST', path, buyer, body })

/*
    A flow is a list of steps, and a step makes the request of one turn. Turns are counted over
    all connections, so two requests at the same moment are for different buyers and products.
    Only the last step is measured. The ones before it are what it needs.
*/
const flowsOf = ({ buyers, productIds, saleProductIds, discount }) => {
    // An order must not find what the cart flow left in the cart, so the two share no buyer
    const half = buyers.length / 2
    const cartBuyers = buyers.slice(0, half)
    const orderBuyers = buyers.slice(half)
    return {
        list: [() => get('/product/get')],
        detail: [turn => get(`/product/get/${at(productIds, turn)}`)],
        search: [turn => get(`/product/search/${at(SEARCH_WORDS, turn)}`)],
        cart: [turn => {
            // The same few products again and again, so a cart stops growing
            const nth = Math.floor(turn / half) % PRODUCTS_IN_CART
            const productId = at(productIds, turn % half * PRODUCTS_IN_CART + nth)
            return post('/cart', at(cartBuyers, turn), { productId, quantity: 1 })
        }],
        order: [
            turn => post('/cart', at(orderBuyers, turn), { productId: at(productIds, turn), quantity: 1 }),
            turn => post('/checkout/order', at(orderBuyers, turn), { address: '1 Bench Street' })
        ],
        // One order of five products
        several: [
            ...Array.from({ length: PRODUCTS_IN_CART }, (_, i) => turn =>
                post('/cart', at(orderBuyers, turn), { productId: at(productIds, turn * PRODUCTS_IN_CART + i), quantity: 1 })),
            turn => post('/checkout/order', at(orderBuyers, turn), { address: '1 Bench Street' })
        ],
        // Everybody buys the same product, so every order takes from the same stock
        hot: [
            turn => post('/cart', at(orderBuyers, turn), { productId: at(productIds, 0), quantity: 1 }),
            turn => post('/checkout/order', at(orderBuyers, turn), { address: '1 Bench Street' })
        ],
        // An order with the code that was used many times. Every order counts one use of the same code.
        discount: [
            turn => post('/cart', at(orderBuyers, turn), { productId: at(saleProductIds, turn), quantity: 1 }),
            turn => post('/checkout/order', at(orderBuyers, turn), {
                address: '1 Bench Street',
                discounts: [{ shopId: discount.shopId, codeId: discount.code }]
            })
        ]
    }
}

const FLOWS = Object.keys(flowsOf({ buyers: [], productIds: [] }))

const startServer = async (uri) => {
    // As in production, with a log line per request. The lines themselves go nowhere.
    const server = fork(path.join(__dirname, 'server.js'), [uri], {
        env: { ...process.env, NODE_ENV: 'production' },
        stdio: ['ignore', 'ignore', 'inherit', 'ipc']
    })
    const [message] = await Promise.race([once(server, 'message'), once(server, 'exit')])
    if (!message?.port) throw new Error('The API did not start')
    return {
        url: `http://127.0.0.1:${message.port}`,
        stop: async () => {
            if (!server.connected) return
            server.disconnect()
            await once(server, 'exit')
        }
    }
}

const headersOf = ({ apiKey, buyer }) => ({
    'x-api-key': apiKey,
    // Every browser asks for it, and compressing the answer is work for the API
    'accept-encoding': 'gzip',
    ...(buyer && {
        'x-client-id': buyer.id,
        authorization: buyer.accessToken,
        'content-type': 'application/json'
    })
})

/** Answers with a function that runs one round of the flow. The rounds share the count of turns. */
const roundsOf = ({ url, apiKey, steps }) => {
    let turns = 0
    return async () => {
        const times = []
        let firstError
        const end = performance.now() + ROUND_SECONDS * 1000

        const requests = steps.map((step, i) => ({
            // `context` belongs to one connection and is new for every turn
            setupRequest: (request, context) => {
                if (i === 0) context.turn = turns++
                const { method, path, buyer, body } = step(context.turn)
                context.sentAt = performance.now()
                return {
                    ...request,
                    method,
                    path: `/v1/api${path}`,
                    headers: headersOf({ apiKey, buyer }),
                    body: body && JSON.stringify(body)
                }
            },
            onResponse: (status, body, context) => {
                const now = performance.now()
                if (status >= 300) firstError ??= `${status} ${body}`
                else if (i === steps.length - 1 && now < end) times.push(now - context.sentAt)
            }
        }))
        const { errors, non2xx } = await autocannon({
            url,
            connections: CONNECTIONS,
            duration: ROUND_SECONDS,
            // It stops at a sample, and one a second would make every round longer
            sampleInt: 100,
            requests
        })

        times.sort((a, b) => a - b)
        const percentile = (p) => times[Math.ceil(times.length * p / 100) - 1] ?? NaN
        return {
            perSecond: times.length / ROUND_SECONDS,
            p50: percentile(50),
            p97: percentile(97.5),
            p99: percentile(99),
            // Of every step: a refused request is a mistake here, also when it is not the measured one
            errors: errors + non2xx,
            firstError
        }
    }
}

const summaryOf = (rounds) => {
    const sorted = (key) => rounds.map(round => round[key]).sort((a, b) => a - b)
    const middle = (key) => sorted(key)[Math.floor(rounds.length / 2)]
    return [
        middle('perSecond'), sorted('perSecond')[0], sorted('perSecond').at(-1),
        middle('p50'), middle('p97'), middle('p99')
    ]
}

/** How much of the processor is in use, in percent, by whatever runs now */
const busyProcessor = async () => {
    const read = () => os.cpus().reduce(({ idle, all }, { times }) => ({
        idle: idle + times.idle,
        all: all + Object.values(times).reduce((total, time) => total + time, 0)
    }), { idle: 0, all: 0 })
    const before = read()
    await wait(1000)
    const after = read()
    return 100 * (1 - (after.idle - before.idle) / (after.all - before.all))
}

const print = (cells) => console.log(cells.map((cell, i) => i ? cell.padStart(11) : cell.padEnd(8)).join(''))

const run = async () => {
    const chosen = process.argv.slice(2)
    const unknown = chosen.filter(name => !FLOWS.includes(name))
    if (unknown.length) throw new Error(`No flow called ${unknown.join(', ')}. There are: ${FLOWS.join(', ')}`)

    const busy = await busyProcessor()
    const seeded = await startSeededDatabase()
    let server
    try {
        const idsOf = async (filter) => {
            const products = await product.find({ isPublish: true, ...filter }).sort({ _id: 1 }).limit(1000).select('_id').lean()
            return products.map(({ _id }) => _id.toString())
        }
        const flows = flowsOf({
            ...seeded,
            productIds: await idsOf(),
            saleProductIds: await idsOf({ product_shop: seeded.discount.shopId })
        })
        server = await startServer(seeded.uri)

        const runs = FLOWS.filter(name => !chosen.length || chosen.includes(name)).map(name => ({
            name,
            rounds: [],
            next: roundsOf({ url: server.url, apiKey: seeded.apiKey, steps: flows[name] })
        }))
        // One round more than is counted: the first also pays for code that is not compiled yet
        for (let i = 0; i <= ROUNDS; i++) {
            for (const { rounds, next } of runs) rounds.push(await next())
        }

        console.log(`Other programs used ${busy.toFixed(0)}% of the processor before the run.`)
        console.log(`${CONNECTIONS} connections, ${ROUNDS} rounds of ${ROUND_SECONDS} s per flow. The middle round, times in ms.\n`)
        print(['Flow', 'Requests/s', 'slowest', 'fastest', 'p50', 'p97.5', 'p99', 'Errors'])
        for (const { name, rounds } of runs) {
            const errors = rounds.reduce((total, round) => total + round.errors, 0)
            print([name, ...summaryOf(rounds.slice(1)).map(number => number.toFixed(1)), String(errors)])
            const failed = rounds.find(round => round.firstError)
            if (failed) console.log(`  first error: ${failed.firstError}`)
            if (errors) process.exitCode = 1
        }
    } finally {
        await server?.stop()
        await seeded.stop()
    }
}

run().catch(error => {
    console.error(error)
    process.exit(1)
})
