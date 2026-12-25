'use strict'

// Without core.hooksPath git runs none of the hooks in .githooks/, and says nothing about it.

const { execFileSync } = require('node:child_process')

let hooksPath = ''
try {
    hooksPath = execFileSync('git', ['config', 'core.hooksPath'], { encoding: 'utf8' }).trim()
} catch {
    // git answers with an error when the setting is not there
}

if (hooksPath !== '.githooks') {
    console.log('The commit gates are off in this clone. Ask the owner to run: git config core.hooksPath .githooks')
}
