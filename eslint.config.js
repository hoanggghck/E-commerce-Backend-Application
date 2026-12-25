'use strict'

const js = require('@eslint/js')

/*
    Lint checks mistakes (the recommended set), the direction of the layers, and comments.
    It does not check layout. Spacing, quotes and semicolons follow the file you are in.

    The layer of a file is in its name (`cart.service.js`, `cart.repo.js`), so a rule
    about layers is a rule about what a file may `require`.
*/

const requires = (pattern, message) => ({
    selector: `CallExpression[callee.name='require'][arguments.0.value=/${pattern}/]`,
    message
})

const NO_EXPRESS = requires('^express$', 'Only routes and app.js know about express.')
const NO_CONTROLLER = requires('\\.controller$', 'Nothing below a route requires a controller.')
const NO_SERVICE = requires('\\.service$', 'A service is called by a controller, by src/auth/ or by another service. Not from here.')
const NO_REPOSITORY = requires('\\.repo$', 'A repository is called by a service. Not from here.')
const NO_MODEL = requires('\\.model$', 'A model is queried in src/models/repositories/. Not from here.')
const NO_HTTP_ERROR = requires('error\\.response$', 'A repository returns null or false. The service chooses the error.')
const NO_HTTP_ANSWER = requires('success\\.response$', 'Only a controller sends the answer.')

const BARE_HANDLER = {
    selector: "CallExpression[callee.object.name='router'][callee.property.name=/^(get|post|put|patch|delete)$/] > :matches(MemberExpression, Identifier).arguments:last-child",
    message: 'Wrap the handler in asyncHandle(), or a rejected promise never reaches the error handler.'
}

const ENGLISH_COMMENTS = {
    create: ({ sourceCode, report }) => ({
        Program() {
            for (const comment of sourceCode.getAllComments()) {
                // Text in backticks is quoted from somewhere else and stays as it is
                const found = comment.value.replace(/`[^`]*`/g, '').match(/(?!\p{ASCII})\p{L}/u)
                if (found) report({ loc: comment.loc, message: `Comments are in English. Found: ${found[0]}` })
            }
        }
    })
}

const layer = (files, ...restricted) => ({
    files,
    rules: { 'no-restricted-syntax': ['error', ...restricted] }
})

/*
    Services that still hold their own queries, from before the repositories existed.
    This list only gets shorter: a new service does not go on it, and a file leaves it
    when its queries move to a repository.
*/
const SERVICES_WITH_OWN_QUERIES = [
    'src/services/access.service.js',
    'src/services/apiKey.service.js',
    'src/services/checkout.service.js',
    'src/services/keyToken.service.js',
    'src/services/notification.service.js',
    'src/services/product.service.js',
    // Reads the enum constants of its model, no queries
    'src/services/discount.service.js'
]

module.exports = [
    {
        // src/tests/ holds experiments with RabbitMQ, Kafka, Redis and MySQL. They are not part of the API.
        ignores: [
            'node_modules/**',
            'src/tests/**',
            // Left over from those experiments. Nothing in the API requires them.
            'src/services/redis.service.js',
            'src/helpers/check.connect.js'
        ]
    },
    js.configs.recommended,
    {
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'commonjs',
            globals: {
                process: 'readonly',
                console: 'readonly',
                Buffer: 'readonly',
                __dirname: 'readonly',
                __filename: 'readonly',
                setTimeout: 'readonly',
                clearTimeout: 'readonly',
                setInterval: 'readonly',
                clearInterval: 'readonly',
                URL: 'readonly'
            }
        },
        plugins: { comments: { rules: { english: ENGLISH_COMMENTS } } },
        rules: {
            'comments/english': 'error',
            'no-inline-comments': 'error',
            'no-warning-comments': ['error', { terms: ['todo', 'fixme', 'xxx'] }],
            // Express recognises a handler by its parameters, so these stay even when unused.
            // `const { secret, ...rest } = thing` is how a field is left out, so `secret` may go unused.
            'no-unused-vars': ['error', { argsIgnorePattern: '^(req|res|next)$', ignoreRestSiblings: true }],
            eqeqeq: 'error',
            'no-var': 'error',
            'prefer-const': 'error'
        }
    },
    layer(['src/routes/**'], BARE_HANDLER, NO_SERVICE, NO_REPOSITORY, NO_MODEL),
    layer(['src/controllers/**'], NO_REPOSITORY, NO_MODEL),
    layer(['src/auth/**'], NO_CONTROLLER, NO_REPOSITORY, NO_MODEL),
    layer(['src/services/**'], NO_EXPRESS, NO_CONTROLLER, NO_HTTP_ANSWER, NO_MODEL),
    layer(SERVICES_WITH_OWN_QUERIES, NO_EXPRESS, NO_CONTROLLER, NO_HTTP_ANSWER),
    layer(['src/models/repositories/**'], NO_EXPRESS, NO_CONTROLLER, NO_SERVICE, NO_HTTP_ERROR, NO_HTTP_ANSWER),
    layer(['src/models/*.js'], NO_EXPRESS, NO_CONTROLLER, NO_SERVICE, NO_REPOSITORY, NO_HTTP_ERROR, NO_HTTP_ANSWER)
]
