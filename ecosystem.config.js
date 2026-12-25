'use strict'

// How PM2 runs the live server. The deploy starts it with `pm2 startOrReload ecosystem.config.js`.

module.exports = {
    apps: [{
        name: 'shopgoldz',
        script: 'server.js',
        cwd: __dirname,
        // One process per core. A reload replaces them one after another, so there is always one that answers.
        exec_mode: 'cluster',
        instances: 'max',
        // A new process counts as up when it listens, and it listens only after MongoDB is ready
        listen_timeout: 60000,
        // On SIGINT server.js finishes the open requests first
        kill_timeout: 10000,
        env: { NODE_ENV: 'production' }
    }]
}
