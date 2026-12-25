'use strict'

// Lints the file the agent just wrote, so a mistake shows at the edit and not at the end.
// Exit code 2 hands stderr to the agent. A fault in this script never blocks the work.

const { spawnSync } = require('node:child_process')
const { existsSync, readFileSync } = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')

const lintEditedFile = () => {
    const file = JSON.parse(readFileSync(0, 'utf8')).tool_input?.file_path
    if (!file || !/\.[cm]?js$/.test(file) || !existsSync(file)) return
    if (path.relative(ROOT, file).startsWith('..') || path.isAbsolute(path.relative(ROOT, file))) return

    const eslint = path.join(ROOT, 'node_modules/eslint/bin/eslint.js')
    if (!existsSync(eslint)) return

    const { status, stdout } = spawnSync(
        process.execPath,
        [eslint, '--max-warnings', '0', '--no-warn-ignored', file],
        { cwd: ROOT, encoding: 'utf8', timeout: 15000 }
    )
    // 1 means lint errors. 2 means ESLint itself could not run.
    if (status !== 1) return

    console.error(`Lint refuses this file. Fix it before going on:\n${stdout}`)
    process.exitCode = 2
}

try {
    lintEditedFile()
} catch (error) {
    console.error(`lint-on-edit skipped: ${error.message}`)
}
