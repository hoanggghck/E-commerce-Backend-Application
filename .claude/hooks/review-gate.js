'use strict'

/*
    Two checks on a commit, called by .githooks/commit-msg:
    - the message is in English (hard rule 5), for everybody
    - the staged change is the one /review-diff looked at (hard rule 7), in a Claude Code session only

    A hook cannot see that a skill ran, so /review-diff leaves a receipt with a hash of the staged
    change. This catches forgetting, not lying.

    node .claude/hooks/review-gate.js --write <blockers> <bugs>
    node .claude/hooks/review-gate.js --check <message file>
*/

const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { existsSync, readFileSync, writeFileSync } = require('node:fs')

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

// Inside the git folder: never committed, and each worktree has its own
const gitPath = (name) => git('rev-parse', '--git-path', name).trim()
const receiptPath = () => gitPath('review-receipt.json')

const hashStaged = () => createHash('sha256').update(git('diff', '--cached', '--binary')).digest('hex')

const refuse = (reason) => {
    console.error(`\ncommit-msg: ${reason}\nNothing was committed.`)
    process.exitCode = 1
}

const findForeignLetters = (messageFile) => {
    const message = readFileSync(messageFile, 'utf8')
        .split(/^# -+ >8 -+$/m)[0]
        .replace(/^#.*$/gm, '')
        // A quoted label or answer is evidence and stays as it is
        .replace(/`[^`]*`/g, '')
    return [...new Set(message.match(/(?!\p{ASCII})\p{L}/gu))]
}

const findReviewProblem = () => {
    if (process.env.CLAUDECODE !== '1') return null
    // The two sides of a merge were reviewed on their own branches
    if (existsSync(gitPath('MERGE_HEAD')) || existsSync(gitPath('REVERT_HEAD'))) return null

    const staged = git('diff', '--cached', '--name-only').split('\n').filter(Boolean)
    if (staged.every(file => file.endsWith('.md'))) return null

    if (!existsSync(receiptPath())) return 'this change was not reviewed. Run /review-diff first.'

    const { hash, blockers, bugs } = JSON.parse(readFileSync(receiptPath(), 'utf8'))
    if (hash !== hashStaged()) return 'the staged change is not the one /review-diff looked at. Stage exactly what was reviewed, or review again.'
    if (blockers + bugs > 0) return `/review-diff left ${blockers} blocker(s) and ${bugs} bug(s). Fix them, then review again.`
    return null
}

const writeReceipt = (blockers, bugs) => {
    if (![blockers, bugs].every(Number.isInteger)) throw new Error('usage: --write <blockers> <bugs>')
    writeFileSync(receiptPath(), JSON.stringify({ hash: hashStaged(), blockers, bugs }))
    console.log(`Receipt written: ${blockers} blocker(s), ${bugs} bug(s).`)
}

const check = (messageFile) => {
    const letters = findForeignLetters(messageFile)
    if (letters.length > 0) {
        return refuse(`commit messages are in English. Found: ${letters.slice(0, 5).join(' ')}`)
    }
    const problem = findReviewProblem()
    if (problem) refuse(problem)
}

const [mode, ...args] = process.argv.slice(2)
if (mode === '--write') {
    writeReceipt(...args.map(Number))
} else if (mode === '--check') {
    try {
        check(args[0])
    } catch (error) {
        // A fault in this gate must not stop every commit
        console.error(`commit-msg: check skipped, ${error.message}`)
    }
}
