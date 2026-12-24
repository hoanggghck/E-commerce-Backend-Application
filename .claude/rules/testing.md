---
paths:
  - "test/**"
---

# Tests

- `node:test` with `node:assert/strict`. Requests are sent with supertest to the real app, against a real MongoDB in memory started by `useDatabase()` in `test/helper.js`. It is a replica set, because checkout needs transactions.
- One file per area, `test/<area>.test.js`, with one `describe` that calls `useDatabase()` once.
- **A test speaks HTTP.** Use `call(method, path, { shop, body })` and the helpers `signUp`, `addProduct`, `addDiscount`. Import a model only to assert what was stored, never to set a test up around the API.
- **A test makes its own accounts.** The tests of a file share one database, so each one signs up the shops and buyers it needs and does not count on what another test left behind.
- Assert the status and the stored state, not only the answer: after a refused order, the stock, the use count of the code and the cart are all as before.
- **A race is tested with real concurrent requests**: `Promise.all` over several `call`s, then assert both the statuses and the stored state. See `'never sells more than there is when many buyers order at once'` in `test/checkout.test.js`.
- A test name says what the system does, in plain words: `'refuses bad quantities, drafts and an empty cart'`.
- The tests never reach Cloudinary or S3.
- `src/tests/` holds experiments, not tests. `npm test` does not run them.

## What a change brings with it

| The change | Its tests |
|---|---|
| A new route | It works; bad input gets 400; without a login it gets 401 if it is private; the thing of another account gets 404 |
| A new guarantee (a limit, a "never twice", an "all or nothing") | A race with `Promise.all` that would break it |
| A bug fix | The request that showed the bug |

A test in this folder guards a frozen behaviour (see hard rule 3 in `CLAUDE.md`). Adding a test is free. Editing an assertion to make a change pass needs the owner's yes.

`npm test` lints first, and the test files are linted too.
