# E-commerce backend

REST API for a marketplace with many shops. Node.js 20+, Express 4, Mongoose 9, MongoDB replica set (checkout uses transactions). CommonJS, no build step.

## Commands

| | |
|---|---|
| `npm run dev` | Start with reload on port 3055. Needs `.env` (copy `.env.example`). |
| `npm test` | Lint, then all automated tests. Real HTTP requests against a MongoDB in memory; the first run downloads MongoDB. |
| `npm run lint` | Lint alone: mistakes, the direction of the layers, and comments. |
| `npm run move-discount-uses` | Moves the uses of discount codes into `DiscountUsages`. Once, after the deploy of P2-1. Writes to the database in `.env`. |
| `npm run add-comment-paths` | Gives old comments their path. Once, after the deploy of P2-7. Writes to the database in `.env`. |
| `npm run build-indexes` | Builds the indexes the database does not have yet. Every deploy runs it. Writes to the database in `.env`. |
| `npm run create-api-key` | Prints a key for the `x-api-key` header. Writes to the database in `.env`. |

`npm test` is the one check: run it once when a change is ready, before saying it is done. It stops at lint when lint fails. There is no formatter and no type checker.

After cloning, turn the commit gate on once: `git config core.hooksPath .githooks`.

## Hard rules

1. **A push to `main` deploys to production.** `.github/workflows/node.js.yml` runs on a self-hosted runner and reloads the live server once the tests have passed. Never push, and never commit, without the owner's yes.
2. **Never point a script at the database in `.env`.** Seeds, benchmarks, migrations and experiments run against `mongodb-memory-server`. `MONGODB_URI` may be a real cluster.
3. **These behaviours are frozen.** Stock never goes below zero, a discount code never goes over its limit, one cart becomes one order, a refresh token works once, prices come from the database. The tests in `test/` guard them. If a change needs one of those tests edited, it is a behaviour change: stop and ask.
4. **A new dependency needs the owner's yes.**
5. **Everything written into the repo is English**: comments, docs, commit messages.
6. **Lint is a gate, not advice.** A commit with a lint error is refused by `.githooks/pre-commit`. Fix the code. An `eslint-disable` comment, a new entry in an ignore or exception list of `eslint.config.js`, a rule turned off, and `--no-verify` each need the owner's yes.
7. **Review before a commit.** `/review-diff` on the staged change, fix what it finds, then `npm test`. When more than `.md` files change, `.githooks/commit-msg` asks for the receipt of that review.
8. **Do what was asked.** Anything else worth doing goes in a list at the end of the report. What `docs/decisions.md` has settled is not opened again.

`.claude/rules/gates.md` says which of these a machine also checks. Nothing but you guards the database in `.env` (rule 2): look where a script connects before running it.

## Map

```
server.js              connect to MongoDB, then listen
ecosystem.config.js    how PM2 runs server.js in production
src/routes/            paths and who may call them
src/controllers/       read the request, send the answer
src/services/          the rules
src/models/            schemas and their indexes
src/models/repositories/   database queries
src/auth/              API key and tokens (runs on every request)
src/helpers/ utils/    errors, transactions, input checks
src/tests/             experiments with RabbitMQ, Kafka, Redis, MySQL. Not tests, not part of the API.
test/                  the automated tests
bench/                 seed, explain and load scripts for measuring (built by queue items P0-*)
scripts/               what the owner or a deploy runs against the database in .env
docs/decisions.md      what is settled, and why. Read it before planning a change
docs/optimization/     queue and results of the performance work
eslint.config.js       lint rules, with the layer boundaries
.githooks/             the commit gates
.claude/               rules, skills, permissions and hooks for the agent
```

A request goes route → controller → service → repository → model. A layer calls only the one below it, and lint checks that. The full table is in `.claude/rules/layers.md`.

## Rules

| File in `.claude/rules/` | Covers |
|---|---|
| `layers.md` | Who may call whom, file names, adding a resource |
| `http.md` | Routes, controllers, the shape of an answer |
| `services.md` | Input checks, errors, transactions, side effects |
| `mongodb.md` | Models, repositories, queries, writes, schema changes |
| `auth.md` | API key, login, tokens, accounts |
| `config.md` | Environment, uploads, scripts, deploy |
| `comments.md` | What a comment is for, and what does not get one |
| `testing.md` | How a test is written and what a change brings with it |
| `lint.md` | What lint checks, the gate, changing a lint rule |
| `gates.md` | Every gate and hook, whom it binds, changing one |

## Style

Match the file you are in. New files: `'use strict'`, 4 spaces, single quotes, no semicolons. How a comment is written is in `.claude/rules/comments.md`.

A commit message is `<area>: <what changes>`, such as `Cart: Refuse a quantity of zero`. An item of a queue starts with its id: `P3-6: Log one line of JSON per request`. The body says why, when the title does not.

## Where things are remembered

| Kind of knowledge | Where it lives | Loaded |
|---|---|---|
| Facts and hard rules for the whole repo | this file | every session |
| Conventions for one area of the code | `.claude/rules/*.md` | when a file in that area is touched |
| A procedure that is run again and again | `.claude/skills/<name>/SKILL.md` | when the skill is called |
| What is settled, and why | `docs/decisions.md` | before a change is planned |
| State of work that spans sessions | `docs/<topic>/queue.md` | by the skill that owns it |
| How the owner likes to work, corrections to the agent | agent memory, outside the repo | every session |

Put a fact where its reader will be. True for anyone who opens the repo: here or in a rule. Settled, and somebody may want to undo it: decisions. Changes as work moves: the queue. About the owner, not the code: memory. Only about the task at hand: nowhere.

## Skills

| Skill | What it does |
|---|---|
| `/ship-change` | Takes one feature, fix or refactor through outcome → failing test → code → review → `npm test` → commit and pull request after a yes. |
| `/review-diff` | Reviews the staged change and leaves the receipt the commit gate asks for. |
| `/optimize` | Takes the next item of `docs/optimization/queue.md` through measure → change → test → measure → record. `/optimize status` only reports. |
