# Optimization queue

The state of the performance work. The `/optimize` skill reads this file, works on one item, and writes the result back. Edit it by hand whenever you like.

**Source:** reading the code on 2026-12-24 at commit `9890451`. What has been measured is under Results; everything else is a claim to confirm. Indexes created by hand in a live database are not visible from the code.

**Status values**

| Status | Meaning |
|---|---|
| `todo` | Ready once everything in **Needs** is `done` |
| `blocked: Dn` | Waits for the owner's answer to decision Dn |
| `done` | Changed, tested, measured. Numbers are under Results |
| `no-gain` | Measured, did not help, reverted. Numbers are under Results |
| `dropped` | The claim is no longer true in the code. Reason is under Results |

## Decisions

| ID | Question | Recommendation | Answer |
|---|---|---|---|
| D1 | Stock lives in both `Inventory.inven_stock` and `Product.product_quantity`, and checkout writes both inside the transaction. Keep both, or make Inventory the only one checkout writes? | Keep the field on Product, update it after the commit. The product API then shows stock a moment late, and `test/checkout.test.js` line 76 has to change. | As recommended, 2026-12-24 |
| D2 | Cache the key store of a session in the process? Log-out would then take effect only when the cache entry expires. | Not yet. Do P1-1 first and measure. | |
| D3 | How long are notifications kept? Today they are kept forever. | 90 days. | 90 days, 2026-12-24 |
| D4 | Putting `isPublish` in front of the text index means dropping the old index and building a new one. Search fails while it builds. Accept that window? | Yes, in a quiet hour. | Yes, in a quiet hour, 2026-12-24 |
| D5 | Which fields does the public product list return? Today it returns whole documents. Fewer fields is a change clients can see. | `product_name`, `product_thumb`, `product_price`, `product_rating`, `product_shop`, `product_slug`. | As recommended, 2026-12-24 |
| D6 | Store the path of a comment instead of its left and right number (P2-5)? `comment_left` and `comment_right` would no longer be in the answers. | Yes, if no client reads the two numbers, and once products have thousands of comments. Until then the renumbering is short. | Yes, drop the two numbers. No client reads them (2026-12-25) |
| D7 | How does the live process get its settings (a `.env` file, and where, or the memory of PM2), and does it run with `NODE_ENV=production`? P3-1 starts the process anew and P3-5 needs the database address in the deploy. `actions/checkout` removes a `.env` file inside the folder it checks out. | Settings in a file outside the checkout, read by `ecosystem.config.js`. | From a `.env` (2026-12-25). The deploy keeps it outside the checkout and sets `NODE_ENV` itself |

## P0: baseline

Everything in `bench/` runs on `mongodb-memory-server`, never on the database in `.env`.

| ID | Item | Where | Needs | Status |
|---|---|---|---|---|
| P0-1 | Seed script: 100k products over 200 shops, one product with 10k comments, one discount code with 50k uses, 50k orders and notifications for one account | `bench/seed.js` | | done |
| P0-2 | Explain script: runs each repository query on seeded data with `explain('executionStats')` and prints stage, keys examined, documents examined, returned | `bench/explain.js` | P0-1 | done |
| P0-3 | Load script for five flows: product list, product detail, search, add to cart, place order. Prints requests per second, p50, p97.5, p99 and errors. Needs `autocannon` as a dev dependency (hard rule 4: ask) | `bench/load.js` | P0-1 | done |

## P1: indexes and the path of every request

| ID | Item | Where | Needs | Status |
|---|---|---|---|---|
| P1-1 | `Keys.user` has no index, and `authentication` looks it up on every private request. Add a unique index. On the access-token path use `.lean()` and select `publicKey` only; the refresh path keeps the full document. Deploy note: find duplicate `user` values before the unique index can build | `src/models/keyToken.model.js`, `src/services/keyToken.service.js`, `src/auth/authUtils.js` | P0-2 | done |
| P1-2 | Comments have no index. Add `{ comment_productId: 1, comment_left: 1 }` and `{ comment_productId: 1, comment_right: 1 }` | `src/models/comment.model.js` | P0-2 | done |
| P1-3 | Product lists. Add `{ product_shop: 1, isPublish: 1, updatedAt: -1 }` and `{ isPublish: 1, _id: -1 }`, remove the two single boolean indexes. The draft list filters on `isDraft`; `isDraft` is always the opposite of `isPublish` (both are set together in `setPublished`), so let explain decide between filtering on `isPublish: false` and a second index. Deploy note: drop the old indexes | `src/models/product.model.js`, `src/models/repositories/product.repo.js` | P0-2 | done |
| P1-4 | Order history and notifications sort by `_id` behind an index on the account only. Replace with `{ order_userId: 1, _id: -1 }` and `{ noti_receiveId: 1, _id: -1 }` | `src/models/order.model.js`, `src/models/notification.model.js` | P0-2 | done |
| P1-5 | The API key is read from MongoDB on every request. Keep it in the process for 60 seconds. A revoked key then works for up to 60 seconds more | `src/auth/checkAuth.js`, `src/services/apiKey.service.js` | P0-3 | done |
| P1-6 | The public product list and search return whole documents. Select the fields of D5 | `src/models/repositories/product.repo.js`, `README.md` | P0-3 | done |
| P1-7 | Search filters `isPublish` after the text match. Rebuild the text index as `{ isPublish: 1, product_name: 'text', product_description: 'text' }` | `src/models/product.model.js` | P0-2 | done |
| P1-8 | The products a discount code works for are one shop's published products, sorted by `_id`. That walks the `_id` index: 11,000 examined for 50 returned (P0-2). No index of P1-3 serves both this filter and this sort. Explain it again after P1-3; if it still reads much more than it returns, add `{ product_shop: 1, isPublish: 1, _id: -1 }` | `src/models/product.model.js`, `src/services/discount.service.js` | P1-3 | done |

## P2: documents that grow and writes that collide

| ID | Item | Where | Needs | Status |
|---|---|---|---|---|
| P2-1 | `discount_users_used` gets one entry per use; checkout reads the whole array and counts in JavaScript. Move uses to a `DiscountUsage` collection with an index on `{ discountId, userId }`. Needs a migration script for existing codes | `src/models/discount.model.js`, `src/models/repositories/discount.repo.js`, `src/services/discount.service.js` | P0-3 | done |
| P2-2 | `inven_reservations` gets one entry per order line and nothing reads it. Stop writing it. The order already records what was bought | `src/models/inventory.model.js`, `src/models/repositories/inventory.repo.js` | P0-3 | done |
| P2-3 | A comment locks its thread by writing to the Product document, which every checkout of that product also writes. The two transactions conflict and one starts over. Lock a document of its own per product thread | `src/services/comment.service.js` | P0-3 | dropped |
| P2-4 | Checkout sends two writes per order line, one after another. Send the stock updates as one `bulkWrite`, and take the Product write out of the transaction | `src/models/repositories/inventory.repo.js`, `src/services/checkout.service.js` | P0-3 | done |
| P2-5 | A reply renumbers every later comment of the product. Measure again after P1-2; only if it is still slow, propose another storage model | `src/services/comment.service.js` | P1-2 | done |
| P2-6 | Notifications are kept forever. Add a TTL index on `createdAt` | `src/models/notification.model.js` | | done |
| P2-7 | Store `comment_path` instead of `comment_left` and `comment_right`, with a migration script | `src/models/comment.model.js`, `src/services/comment.service.js`, `scripts/`, `bench/seed.js` | P2-5 | done |

## P3: runtime and deploy

These have no benchmark. The proof is the check named in the item.

| ID | Item | Where | Needs | Status |
|---|---|---|---|---|
| P3-1 | One process uses one core. Add a PM2 file with cluster mode, and reload instead of restart so a deploy drops no request. Proof: the PM2 process list on the server, checked by the owner | `ecosystem.config.js`, `.github/workflows/node.js.yml` | | done |
| P3-2 | A push to `main` deploys without running a test. Add a test job in front (`npm test` runs lint first, so it gates both), and install with `npm ci --omit=dev` on the server. Proof: a failing test stops the deploy | `.github/workflows/node.js.yml` | | done |
| P3-3 | `amqplib`, `kafkajs` and `redis` are used only by experiments or dead files; `crypto-js` is used nowhere. Move the first three to dev dependencies, remove the last. Proof: `npm test` passes after `npm ci --omit=dev` | `package.json` | | done |
| P3-4 | Nginx notes: an upstream with keep-alive, gzip at Nginx, a request limit on login and sign-up. Documentation only; the server is outside the repo | `docs/nginx.command.md` | | done |
| P3-5 | Indexes are built when the server starts. Move the build to a deploy step and turn `autoIndex` off in production | `src/dbs/init.mongodb.js`, `scripts/` | P1-1, P1-2, P1-3, P1-4 | done |
| P3-6 | `morgan('dev')` writes coloured lines in production. Write one JSON line per request there | `src/app.js` | | done |

## Deploy order

For the first deploy after 2026-12-24, which brings all finished items at once. Rehearsed on a database in memory that the code of commit `9890451` had created, except for P1-7, P2-7, P3-1 and P3-5, which were tried on their own. The commands are under the item in Results.

1. Before the deploy, on the server: the settings in `~/shopgoldz.env`, and a PM2 on Node.js 20 or newer (P3-1).
2. Before the deploy: find and remove double key stores, and build the unique index (P1-1). Without this the deploy may stop at the step for the indexes.
3. Before the deploy, in a quiet hour: swap the text index (P1-7). Without this the deploy stops at the step for the indexes.
4. Know what the deploy deletes: every notification older than 90 days (P2-6).
5. Deploy. It builds the new indexes, starts one process per core and asks `/check` for an answer.
6. `npm run move-discount-uses` (P2-1) and `npm run add-comment-paths` (P2-7) on the server. No way back to the older code after this.
7. Drop the six indexes nobody uses any more (P1-3, P1-4, P2-7) and remove the old reservations (P2-2).

## P4: only when a number asks for it

Do not start these because they are next. Start one when a result above shows the need.

| ID | Item | Needs | Status |
|---|---|---|---|
| P4-1 | Redis cache for product detail and, with D2, the key store | P1-1, D2 | todo |
| P4-2 | Paging by last seen `_id` instead of `skip` for the public lists | P1-3 | todo |
| P4-3 | Notifications through RabbitMQ instead of a write that is not awaited | | todo |
| P4-4 | Uploads straight from the client to S3 with a presigned link | | todo |

## Results

Newest first. One entry per finished item, written by `/optimize`.

### P3-5 · done · 2026-12-25
Claim: indexes are built when the server starts.
Measured on the seeded data in memory, three rounds, 29 indexes: 3.1 to 4.3 s when they have to be built, 4 to 10 ms when they are there.
After: the deploy builds them in a step of its own, before it touches the server. On a machine of GitHub, with an old text index in the way as in P1-7, that step failed with the message of MongoDB, and the old server went on answering.
Not done as the item said: `autoIndex` stays on. Asking for indexes that are there costs 10 ms, and without it a server that somebody starts by hand on a new database has no unique index to guard carts, stock and discount codes.
Not run: the file `scripts/build-indexes.js` itself. What it calls was run, on both machines.
Changed: scripts/build-indexes.js (new), package.json, .github/workflows/node.js.yml, CLAUDE.md, .claude/rules/, .claude/skills/optimize/SKILL.md
Deploy notes: a new index makes the deploy take longer and no longer the start. The index that deletes old notifications (P2-6) is built in this step too, so they are gone even when a later step fails.

### P3-1 · done · 2026-12-25
Claim: one process uses one core, and a deploy drops requests.
Tried on a Linux machine of GitHub with 4 cores, PM2 7.1.4 and a database in memory, with 20 connections asking for `/check` without a break:

| | Refused or cut off | Never answered | Longest silence |
|---|---|---|---|
| `pm2 restart`, as today | 1,912 | 0 | 647 ms |
| The first new deploy, from one process to four | 2,033 | 0 | 1,078 ms |
| Reload, five times | 0 | 0 to 3 each time | 20 ms |
| Reload with the second of waiting in `server.js`, five times | 0 | 0 | 25 ms |

After: PM2 runs one process per core and replaces them one after another. A process that was handed a connection while it stopped left it without an answer, so it now stays a second longer.
The settings (D7): they come from a `.env` whose folder on the server is not known here. The deploy keeps them in `~/shopgoldz.env`. When that file is missing it takes the `.env` of the checkout, before the checkout removes it. When there is none either, the job fails before it changes anything. `NODE_ENV=production` now comes from `ecosystem.config.js`.
When the new processes cannot start, PM2 waits a minute for each pair of them and then stops the old ones all the same. The server is down then, and the last step fails the job.
Not measured: the gain from more cores on the live server. Not tried: the live server itself.
Changed: ecosystem.config.js (new), server.js, .github/workflows/node.js.yml, CLAUDE.md, .claude/rules/config.md
Deploy notes:

1. When the `.env` of the live server is not in the folder of the checkout, copy it to `~/shopgoldz.env` for the user of the runner. From then on that file is the one to edit.
2. In a cluster the processes use the Node.js of the PM2 daemon, not the one of the job. `pm2 report` shows it. It has to be 20 or newer; if not, run `pm2 update` with a newer one first.
3. The first deploy deletes the old PM2 process and starts the cluster, with a gap of about a second.
4. Afterwards `pm2 list` shows one line per core, in mode `cluster`.

### P2-7 · done · 2026-12-25
Claim: a reply renumbers every later comment of the product (P2-5).
Before / after, 10,000 comments on one product, middle of 7 rounds (ten at once: 3 rounds), database in memory:

| | Before | After |
|---|---|---|
| Reply to the first thread | 934 ms | 8.0 ms |
| Delete that reply | 838 ms | 6.6 ms |
| Ten replies at once, each to another early thread | 8,637 ms | 26.5 ms |
| Reply to the last thread | 9.8 ms | 7.9 ms |
| New top comment | 6.4 ms | 5.6 ms |
| List of top comments / of replies | 3.0 / 2.2 ms | 2.5 / 2.8 ms |

A reply to the first thread updated 9,995 and 9,996 comments, and now updates one: the comment it answers, so that a reply and the removal of its thread wait for each other. A comment no longer writes to the product, so it no longer waits for other comments there.
The answers of `POST /comment` and `GET /comment` lose `comment_left` and `comment_right` (D6). `POST` answers with the stored comment as before, which now has a `comment_path`.
Comments are in the order of their ids, which is the order they were made in, to the second when several processes write. The path grows by 25 characters per level of replies.
Changed: src/models/comment.model.js, src/models/repositories/comment.repo.js (new), src/services/comment.service.js, scripts/add-comment-paths.js (new), package.json, eslint.config.js (the service has no queries of its own any more), bench/, test/shop.test.js, README.md, CLAUDE.md, .claude/rules/layers.md. Two assertions of the thread test read the two numbers; they now check the order of the thread itself.
Deploy notes, after the deploy, in this order. The function behind the script was tried on 10,000 comments in memory: 1.6 s, same order, nothing to do the second time.

1. `npm run add-comment-paths`. Until it has run, a thread gets its paths when somebody first opens, answers or deletes in it; on 10,000 comments that one request took 1.1 s. **No way back to the older code after the deploy:** it does not know where new comments belong.
2. `db.Comments.dropIndex('comment_productId_1_comment_left_1')` and `db.Comments.dropIndex('comment_productId_1_comment_right_1')`.

### P1-7 · done · 2026-12-24
Claim: the search filters `isPublish` after the text match.
Before / after, documents examined for 50 returned:

| Search | Before | After |
|---|---|---|
| A common word | 7,912 | 3,570 |
| Two words | 17,494 | 7,894 |
| A rare word | 200 | 50 |

One search at a time, old and new code in turns, 200 pairs: p25 / p50 / p75 of 27.6 / 39.9 / 55.2 ms before and 23.5 / 31.8 / 44.6 ms after. The new code was faster in 166 of 200.
Changed: src/models/product.model.js
Deploy notes: **swap the index by hand before the deploy.** MongoDB allows one text index per collection, so the new code does not start while the old index is there. Checked on a database in memory: with the old index the start fails, after the swap it works. The code that runs now works with the new index too. In a quiet hour (D4), in `mongosh`:

1. `db.Products.dropIndex('product_name_text_product_description_text')`. The search fails from here on.
2. `db.Products.createIndex({ isPublish: 1, product_name: 'text', product_description: 'text' })`. The search works again when this is done.
3. Deploy.

### P3-2 · done · 2026-12-24
Claim: a push to `main` deploys without running a test.
After: a `test` job runs `npm ci` and `npm test` on a machine of GitHub, for every pull request to `main` and every push to it. The deploy job needs it, so it does not start when a test or lint fails. A pull request is only tested; its code never runs on the live server. The server installs with `npm ci --omit=dev`, tried in P3-3.
Checked: the `test` job ran on the pull request of this change. That a failing test stops a deploy follows from `needs: test` and was not tried, because it takes a broken push to `main`.
The first run failed: Node.js 20, which production uses, does not read the pattern `test/*.test.js` in quotes. Without the quotes the shell of Linux fills it in, and newer versions of Node.js do it themselves on Windows.
Changed: .github/workflows/node.js.yml, package.json, CLAUDE.md
Deploy notes: a deploy takes longer by the time of the tests.

### P3-6 · done · 2026-12-24
Claim: `morgan('dev')` writes coloured lines in production.
After: with `NODE_ENV=production`, one line of JSON per request: `{"time":"2026-12-24T05:23:22.804Z","method":"GET","path":"/v1/api/product/get","status":403,"ms":0.933}`. Everywhere else the coloured line stays, and the tests log nothing.
Checked by starting the API in production mode against a database in memory. The query string is left out. `ms` and `status` are `null` when a client hangs up before the answer.
Changed: src/app.js
Deploy notes: it only works when the server runs with `NODE_ENV=production`. Whether it does is not visible from the repo; P3-1 sets it.

### P3-4 · done · 2026-12-24
After: `docs/nginx.command.md` has a section with an upstream that keeps connections open, gzip at Nginx, a limit of ten tries a minute on login and sign-up, and room for the images of 5 MB the API accepts.
Not tried on a server, and the file says so: there is no Nginx here. The one trap it names is that Nginx has to let go of an open connection before Node.js does, after 5 seconds, or it answers 502.
Changed: docs/nginx.command.md
Deploy notes: Nginx is outside the repo. The owner copies the settings, runs `sudo nginx -t`, then reloads.

### P3-3 · done · 2026-12-24
Claim: `amqplib`, `kafkajs` and `redis` are used only by experiments or dead files, and `crypto-js` nowhere.
After: the first three are dev dependencies and `crypto-js` is gone. No version in the lock file changed.
Checked: with `npm ci --omit=dev` in a folder of its own, the API starts against a database in memory and answers `/check` with 200, a request without a key with 403 and an unknown route with 404. The proof the item asked for, `npm test` after that install, cannot run: lint and the test database are dev dependencies themselves. `npm test` passes with all packages.
`src/services/redis.service.js`, `src/services/redisPubSub.service.js` and `src/helpers/check.connect.js` were not reached from `server.js`. The first and the last are gone since, and the second moved to `src/tests/`, whose experiments use it.
Changed: package.json, package-lock.json
Deploy notes: none. The server installs all packages until P3-2.

### P2-6 · done · 2026-12-24
Claim: notifications are kept forever.
After: a TTL index on `createdAt`. MongoDB removes a notification when it is 90 days old (D3).
Checked on a database in memory with notifications of 1, 89, 91 and 400 days: the first two were left. There is no benchmark. The gain is that the collection stops growing; the cost is one more index for every new notification, which was not measured.
Changed: src/models/notification.model.js, bench/seed.js (its dates are fixed, so the removal is off there), README.md
Deploy notes: **the first start after the deploy deletes every notification older than 90 days, for good.** MongoDB begins within a minute after the index is built.

### P2-5 · done · 2026-12-24
Claim: a reply renumbers every later comment of the product.
Measured after P1-2, on 10,000 comments of one product: a reply to the first thread takes 466 ms (429 to 612), a delete there 432 ms. A reply to the last thread takes 6 ms. The time grows with the comments behind the reply, and other comments on the product wait for that long.
Still slow, so this is the proposal: store the path of a comment instead of the two numbers. `comment_path` holds the ids from the top comment down to the comment itself, as one text. A reply is then one insert. All replies below a comment are one range of the index `{ comment_productId: 1, comment_path: 1 }`, in the order of the thread. No lock and no renumbering.
What it costs: `comment_left` and `comment_right` are in the answers of `POST /comment` and `GET /comment` today and would go, and the stored comments need a migration. That is for the owner to decide: D6, item P2-7.
Changed: nothing in the code.
Deploy notes: none.

### P2-3 · dropped · 2026-12-24
Claim: a comment and a checkout of the same product both write the Product document in a transaction, so one starts over.
Found: no longer true since P2-4. The transaction of a checkout only reads the product. The quantity is written after the commit, outside a transaction, and nobody waits for it: while a comment holds the product, that write waits and the order was answered already.
Comments on one product still wait for each other. That is what the lock is for.

### P2-4 · done · 2026-12-24
Claim: checkout sends two writes per order line, one after another, inside the transaction.
Measured next to the old code, one order at a time, old and new in turns for every single order, 200 pairs:

| Order | p25 / p50 / p75 ms before | p25 / p50 / p75 ms after | The new code was faster |
|---|---|---|---|
| `several`: five products | 34.4 / 40.6 / 54.4 | 23.6 / 26.2 / 30.0 | 188 of 200 |
| `order`: one product | 9.2 / 10.3 / 12.6 | 9.0 / 10.0 / 12.6 | 113 of 200, no difference |

With 4 and with 20 connections the spread between two rounds of the same code was larger than any difference, on a machine that other programs kept busy. So the gain under load is not measured.
The stock of all lines is now taken with one `bulkWrite`. The check and the change are still one update per line, and an order that is short of one item is undone as a whole. The message still names the item. When the stock came back in the meantime, it says "Not enough stock. Please try again".
**The quantity on a product follows a moment after the order** (D1). `Inventories` decides what can be sold. If the process stops between the order and that write, the shown quantity stays too high until the shop sets it again.
Changed: src/models/repositories/inventory.repo.js, src/services/checkout.service.js, bench/load.js (flow `several`), test/checkout.test.js (the assertion D1 names now waits for the quantity, one assertion added), .claude/rules/mongodb.md
Deploy notes: none.

### P2-2 · done · 2026-12-24
Claim: `inven_reservations` gets one entry per order line and nothing reads it.
Time to take stock of one product, by how often it was ordered before. Middle of 50 updates, with and without the array in turns in one process:

| Orders before | With the array | Without |
|---|---|---|
| 0 | 2.2 ms | 2.1 ms |
| 1,000 | 3.0 ms | 2.7 ms |
| 10,000 | 5.6 ms | 2.4 ms |
| 50,000 | 23.9 ms | 2.8 ms |

The new flow `hot`, 20 buyers ordering one product, shows neither a gain nor a loss: 4.7 / 11.3 orders per second, after / before per round from 0.20 to 6.00. The orders collide on the one stock document, and the waiting that follows covers everything else. The seed also starts with empty arrays.
Changed: src/models/inventory.model.js, src/models/repositories/inventory.repo.js, src/services/checkout.service.js, bench/seed.js, bench/load.js (flow `hot`)
Deploy notes: the arrays that are there stay, and still make their documents slow. After the deploy, in `mongosh`: `db.Inventories.updateMany({ inven_reservations: { $exists: true } }, { $unset: { inven_reservations: '' } })`. This deletes them for good. What was bought is in the orders.

### P2-1 · done · 2026-12-24
Claim: `discount_users_used` gets one entry per use, and an order with a code reads the whole array and counts in JavaScript.
Measured next to the old code, in turns, on a code with 50,000 uses, no errors:

| Flow `discount` | Requests per second, before / after | p50 ms, before / after | After / before, per round |
|---|---|---|---|
| One connection, 5 rounds | 18.7 / 37.3 | 41.3 / 16.2 | 1.63 to 2.43 |
| 20 connections, 7 rounds | 0.0 / 24.0 | none finished / 225.4 | |

With 20 buyers using one code at once, the old code finished no order in most rounds of 1.5 s: every order wrote the same document of 50,000 entries, collided with the others and started over. The new code still writes one counter per code, so orders with the same code still wait for each other.
Uses are now documents in `DiscountUsages`, counted in the database by an index: 50 keys for an account with 50 uses. The code itself is read without its array.
What stays the same: the limit of a code and the limit per account. The counter on the code is still written in the same transaction, so two orders of one account cannot both pass the check. A new test sends them at once. Deleting a code still answers with the accounts that used it, and removes its uses.
Changed: src/models/discountUsage.model.js, src/models/discount.model.js, src/models/repositories/discount.repo.js, src/services/discount.service.js, scripts/move-discount-uses.js, package.json, CLAUDE.md, bench/seed.js, bench/load.js (flow `discount`), test/checkout.test.js (two tests added, none edited)
Deploy notes, in this order:

1. Deploy. The new code counts the uses in both places, so nobody gets a use too many before step 2.
2. `npm run move-discount-uses` on the server. It moves 5,000 uses per transaction, and can be stopped and run again.
3. After step 2, do not go back to an older version: it counts only the array, and would let accounts use a code again.

### P1-6 · done · 2026-12-24
Claim: the public product list and the search return whole documents.
Measured next to the old code, in turns, 7 rounds of 1.5 s, no errors:

| Flow | Requests per second, before / after | p50 ms | p97.5 ms | After / before, per round |
|---|---|---|---|---|
| `list` | 533 / 934 | 33.6 / 18.6 | 67.6 / 37.0 | 1.13 to 2.27, middle 1.85 |
| `search` | 284 / 335 | 65.4 / 51.6 | 109.8 / 116.6 | 0.98 to 1.72, middle 1.18 |

The search gains less, because most of its time goes into scoring the matches (P1-7).
**A client sees fewer fields** (D5): `_id`, `product_name`, `product_thumb`, `product_price`, `product_rating`, `product_shop`, `product_slug`. Gone from both lists: the description, the quantity, the type, the attributes, the variations and the times. Gone from the search: `score`. The product detail and the lists of a shop are as before.
Changed: src/models/repositories/product.repo.js, README.md, test/shop.test.js (one test added, none edited)
Deploy notes: a client that reads one of the removed fields from a list has to read them from `GET /product/get/:id` first.

### P1-5 · done · 2026-12-24
Claim: the API key is read from MongoDB on every request.
How it was measured: the old and the new code run next to each other, each with a seeded database of its own, and get the flows of `bench/load.js` in turns. Rounds next to each other meet the same machine, so their ratio is steadier than two runs one after another. 7 rounds of 1.5 s.

| Flow | Requests per second, before / after | p50 ms | p97.5 ms | After / before, per round |
|---|---|---|---|---|
| `detail` | 1,093 / 1,867 | 16.1 / 9.4 | 30.1 / 16.7 | 1.49 to 1.86 |
| `cart` | 420 / 473 | 43.5 / 38.1 | 90.2 / 87.3 | 0.95 to 1.55, middle 1.17 |

No errors. The gain on `detail` is in every round. On `cart`, which sends more queries of its own, it is partly within the noise.
A key that exists is kept in the process for 60 seconds. A key that does not exist is not kept, so made-up keys cannot fill the memory; they still cost a query each.
**A key that was taken back works for up to 60 seconds more.** A new test checks that it is refused after that.
Changed: src/services/apiKey.service.js, src/auth/checkAuth.js, test/access.test.js (one test added, none edited), .claude/rules/auth.md
Deploy notes: none. To refuse a key at once, take it back and restart the process.

### P1-4 · done · 2026-12-24
Claim: order history and notifications sort by `_id` behind an index on the account only.
Before / after, documents examined for 50 returned:

| Query | Before | After |
|---|---|---|
| Orders of the heavy buyer, first page | IXSCAN `_id`, 100 | IXSCAN `order_userId, _id`, 50 |
| Orders of the heavy buyer, page 500 | IXSCAN `_id`, 50,000 | the same index, 50 (and 25,000 keys) |
| Orders of an ordinary buyer, who has 50 | IXSCAN `order_userId`, sort in memory, 50 | the same index, no sort, 50 |
| Notifications of the heavy buyer | IXSCAN `_id`, 100 | IXSCAN `noti_receiveId, _id`, 50 |
| Notifications of the heavy buyer, one type | IXSCAN `_id`, 374 | the same index, 187 |
| Notifications of an ordinary buyer, who has 50 | IXSCAN `noti_receiveId`, sort in memory, 50 | the same index, no sort, 50 |

One type of notification still reads past the other types. With four types that stays small, so it gets no index of its own.
Each new index replaces one on the account alone, so a write keeps the same number of indexes.
Changed: src/models/order.model.js, src/models/notification.model.js
Deploy notes: both indexes are built before the server listens. Mongoose does not drop the old ones. After the deploy, in `mongosh`: `db.Orders.dropIndex('order_userId_1')` and `db.Notifications.dropIndex('noti_receiveId_1')`.

### P1-8 · done · 2026-12-24
Claim: the products a discount code works for read much more than they return, also after P1-3.
Before P1-3: IXSCAN `_id`, 11,000 documents examined for 50 returned, 41.4 ms.
Before, with P1-3: IXSCAN `product_shop, isPublish, updatedAt`, sort in memory, 450 examined for 50 returned, 3.0 ms.
After: IXSCAN `product_shop, isPublish, _id`, 50 examined for 50 returned, 0.8 ms. The 450 are all published products of the shop, so that number grows with the shop and the 50 does not.
The times are the middle of 5 rounds of the P1-3 run. An update of the stock of a product took 2.3 ms with this index and 2.5 ms without it, so the extra index does not show there.
Changed: src/models/product.model.js
Deploy notes: the index is built before the server listens.

### P1-3 · done · 2026-12-24
Claim: the product lists of a shop sort in memory behind an index on a single boolean.
Before / after, documents examined for 50 returned, and ms per call (middle of 5 rounds, index sets in turns in one process):

| Query | Before | After |
|---|---|---|
| Published products of one shop | IXSCAN `isPublish`, sort in memory, 90,000, 140.6 ms | IXSCAN `product_shop, isPublish, updatedAt`, 50, 1.5 ms |
| Drafts of one shop | IXSCAN `isDraft`, sort in memory, 10,000, 23.1 ms | the same index, 50, 1.2 ms |
| Public list, page 1 | IXSCAN `_id`, 50, 1.0 ms | IXSCAN `isPublish, _id`, 50, 1.1 ms |
| Public list, page 1000 | IXSCAN `_id`, 55,400, 155.7 ms | IXSCAN `isPublish, _id`, 50 (and 50,000 keys), 35.8 ms |
| Public list, oldest first | IXSCAN `_id`, 250, 1.8 ms | IXSCAN `isPublish, _id`, 50, 1.1 ms |
| Update of the stock of one product | 2.3 ms | 2.5 ms, within the noise |

The public index wins nothing on page 1, as P0-2 expected, but the skip of a deep page now runs on the index alone.
Drafts are found with `isPublish: false` instead of a second index. Both flags are set together by every version of the code in git, and their defaults are opposite.
Changed: src/models/product.model.js, src/services/product.service.js
Deploy notes: the two new indexes are built before the server listens. Mongoose does not drop the old ones. After the deploy, in `mongosh`: `db.Products.dropIndex('isDraft_1')` and `db.Products.dropIndex('isPublish_1')`.

### P1-2 · done · 2026-12-24
Claim: comments have no index, so every query of a thread scans the collection.
Before and after, documents examined / returned or matched, on 10,000 comments of one product:

| Query | Before | After |
|---|---|---|
| Top comments, first page | COLLSCAN, sort in memory, 10,000 / 50 | IXSCAN `left`, 246 / 50 |
| Replies of one comment | COLLSCAN, sort in memory, 10,000 / 4 | IXSCAN `left`, 4 / 4 |
| Highest right number, for a new top comment | COLLSCAN, sort in memory, 10,000 / 1 | IXSCAN `right`, 1 / 1 |
| Delete a comment and its replies | COLLSCAN, 10,000 / 5 | IXSCAN `left`, 5 / 5 |
| Renumber after a reply to the first comment, two updates | COLLSCAN, 10,000 / 9,995 and 9,996 | IXSCAN, 9,995 / 9,995 and 9,996 / 9,996 |

The top comments still read past the replies between them, four per comment in the seed.
Time of the service call in ms, middle of 7 rounds (fastest - slowest), with and without the indexes in turns in one process:

| Call | Without | With |
|---|---|---|
| List top comments | 11.2 (7.5 - 14.5) | 8.2 (3.9 - 14.5) |
| List replies of one | 11.1 (8.3 - 17.3) | 2.0 (1.8 - 4.4) |
| New top comment | 15.6 (11.9 - 26.8) | 5.7 (4.6 - 6.5) |
| Reply to the last thread | 30.9 (21.1 - 38.2) | 6.4 (5.6 - 7.2) |
| **Reply to the first thread** | 269.9 (215.5 - 349.1) | **466.0 (428.7 - 612.1)** |
| **Delete that reply** | 280.0 (234.8 - 503.2) | **432.2 (392.9 - 559.2)** |

**Worse:** a reply or a delete early in a long thread renumbers every later comment, and each new number now also changes an index entry. The product stays locked for that time (P2-3). P2-5 is the item for the renumbering itself. The owner kept both indexes.
The seed holds comments of one product only. Without the indexes a scan reads the comments of all products, so the "without" times grow with the collection and the "with" times do not. That was not measured.
Changed: src/models/comment.model.js
Deploy notes: both indexes are built before the server listens, so the first start takes longer when there are many comments.

### P1-1 · done · 2026-12-24
Claim: `Keys.user` has no index, and every private request looks it up and loads the whole key store.
Before: COLLSCAN, 1,201 documents examined for 1 returned. The write of a login and of a sign-up scanned the same 1,201.
After: EXPRESS_IXSCAN { user: 1 }, 1 key and 1 document examined for 1 returned. The write of a login reads 1 document, that of a sign-up none. No other plan of `bench/explain.js` changed.
The access-token path now reads `_id` and `publicKey` only, with `.lean()`. The refresh path still loads the full document.
Requests per second of `node bench/load.js cart`, two runs each: 203 and 111 before, 39 and 203 after, no errors. Other programs used 36%, 100%, 62% and 99% of the processor before those runs, so **this shows neither a gain nor a loss**. The item is judged on the plans alone.
Two logins of one account at the same moment, after a log-out, could store two key stores. The index allows one, and `createKeyToken` tries again when another login was first. A new test sends 10 logins at once: all get 200 and one key store is left.
Changed: src/models/keyToken.model.js, src/services/keyToken.service.js, src/auth/authUtils.js, bench/explain.js (a case for the new lookup), test/access.test.js (one test added, none edited)
Deploy notes: **the server does not start while an account has two key stores**, because the unique index cannot build. Before the deploy, in `mongosh` on the live database (the collection is called `Key`):

1. Find duplicates: `db.Key.aggregate([{ $group: { _id: '$user', count: { $sum: 1 } } }, { $match: { count: { $gt: 1 } } }])`
2. If there are any, remove them. Those accounts have to log in again: `db.Key.aggregate([{ $group: { _id: '$user', count: { $sum: 1 } } }, { $match: { count: { $gt: 1 } } }]).forEach(({ _id }) => db.Key.deleteMany({ user: _id }))`
3. Build the index right away, so that no new duplicate appears before the deploy: `db.Key.createIndex({ user: 1 }, { unique: true })`

### P0-3 · done · 2026-12-24
Claim: nothing shows how many requests the API answers, or how long one takes.
Before: no load script.
After: `node bench/load.js` seeds the data of P0-1, starts the API in a process of its own and sends five flows over 20 connections. `node bench/load.js order cart` runs only those flows. A full run took 62 s and 69 s, seeding included.
Each flow runs in 5 rounds of 1.5 s, in turns with the others, and the middle round is printed next to the slowest and the fastest. An order needs a cart, so the `order` flow adds a product before every order; only the order itself is counted. A refused request is counted as an error, its answer is printed, and the script exits with 1.

Two runs of the same code, first / second:

| Flow | Requests per second | p50 ms | p97.5 ms | p99 ms | Errors |
|---|---|---|---|---|---|
| `list`: product list, first page | 263 / 199 | 65 / 83 | 134 / 191 | 136 / 191 | 0 / 0 |
| `detail`: product detail | 815 / 465 | 21 / 29 | 52 / 122 | 104 / 131 | 0 / 0 |
| `search`: one common word | 163 / 159 | 114 / 111 | 195 / 219 | 213 / 241 | 0 / 0 |
| `cart`: add to cart | 265 / 185 | 65 / 103 | 133 / 200 | 135 / 204 | 0 / 0 |
| `order`: place order, one product, no code | 107 / 80 | 83 / 115 | 149 / 217 | 192 / 218 | 0 / 0 |

**Do not compare a later run with this table.** Other programs used 87% and 54% of the processor just before these two runs, and the same code differs by up to 1.75 times between them. The script prints that percentage. An item that needs P0-3 takes its own numbers before the change, on a quiet machine.
A first version measured each flow in one go of 6 s. There the same code differed by up to 4.8 times, which is why the rounds exist.
Checked on that first version, which sent the same requests: list and search answer 50 products; 770 orders were stored with 770 completed carts and 770 items taken from stock; the process that sends the load used 8 to 15% of one core, so it is not what limits the numbers. Checked on the final version: with a wrong API key every request is an error; stopped halfway, it leaves no process behind, but the data stays in the temp folder as `mongo-mem-*` (234 MB).
The flows do not cover an order with a discount code (P2-1), many orders of one product (P2-2), a comment next to an order of the same product (P2-3) or an order of several products (P2-4). Each of those items adds its own flow.
Changed: bench/load.js, bench/server.js, package.json and package-lock.json (`autocannon` as a dev dependency, agreed by the owner)
Deploy notes: none.

### P0-2 · done · 2026-12-24
Claim: nothing shows which plan MongoDB picks for a query, so an index cannot be judged.
Before: no explain script.
After: `node bench/explain.js` explains 60 commands in 37 cases on the data of P0-1, and prints for each one the plan, the keys and documents examined, and the documents returned. One run took 22 s, another 65 s while other programs kept the CPU busy.
The script holds no copy of a query. It calls the functions of the services, listens to the commands the driver sends and explains those, so after a change in `src/` it measures the changed query. What a case writes is undone.
Checked: `dbHash` of every collection is the same before and after a run, except Carts, which the script fills itself (1,000 carts, none changed by a case). Eight of the results match explains written by hand. Two runs gave the same numbers.

Where the P1 items start from, on MongoDB 8.3.16:

| Item | Query | Plan | Documents examined | Returned |
|---|---|---|---|---|
| P1-1 | Key store of an account, on every private request | COLLSCAN | 1,201 | 1 |
| P1-2 | Top comments of a product | COLLSCAN, sort in memory | 10,000 | 50 |
| P1-2 | Replies of one comment | COLLSCAN, sort in memory | 10,000 | 4 |
| P1-2 | A reply to the first comment, two updates | COLLSCAN | 10,000 each | 9,995 and 9,996 matched |
| P1-3 | Published products of one shop | IXSCAN `isPublish`, sort in memory | 90,000 | 50 |
| P1-3 | Drafts of one shop | IXSCAN `isDraft`, sort in memory | 10,000 | 50 |
| P1-3 | Public list, first page | IXSCAN `_id` | 50 | 50 |
| P1-3 | Public list, page 1000 | IXSCAN `_id` | 55,400 | 50 |
| P1-4 | Orders of an ordinary buyer, who has 50 | IXSCAN `order_userId`, sort in memory | 50 | 50 |
| P1-4 | Orders of the heavy buyer, first page | IXSCAN `_id` | 100 | 50 |
| P1-4 | Orders of the heavy buyer, page 500 | IXSCAN `_id` | 50,000 | 50 |
| P1-4 | Notifications of the heavy buyer, one type | IXSCAN `_id` | 374 | 50 |
| P1-7 | Search for a common word, 3,956 matches | Text index, sort in memory | 7,912 | 50 |

The first page of the public list already reads only what it returns, because nine in ten products are published. `{ isPublish: 1, _id: -1 }` of P1-3 has little to win there.
The seed holds one discount code. On Discounts only the plan says something, not the counts.
Changed: bench/explain.js
Deploy notes: none.

### P0-1 · done · 2026-12-24
Claim: there is no seeded data to measure on.
Before: no `bench/` folder.
After: `node bench/seed.js` fills a MongoDB in memory in 13.7 s (one run) and prints counts read back from the database: 100,000 products (90,000 published, 10,000 drafts) over 200 shops, 500 each, with their 100,000 attribute documents and inventories; 10,000 comments on one product (2,000 top comments with 4 replies each); one discount code with 50,000 uses; 50,000 orders and 50,000 notifications for one account.
Beyond the item: 1,000 buyer accounts, and 50,000 more orders and notifications spread over them (50 each), stored in turns with those of the heavy buyer. Alone in the collection, the heavy buyer's history could be read by walking `_id`, and P1-4 would measure nothing. Every account has a key store (1,201 in all) and an access token, so P1-1 has a collection to scan and P0-3 can call private routes.
The data is the same on every run: values come from the position of the document, not from chance. Only the ids and the tokens differ.
Other scripts call `startSeededDatabase()`, which answers with the API key, accounts with tokens, the hot product, the discount code and `stop()`. The data is not kept between runs; each script seeds again.
Changed: bench/seed.js
Deploy notes: none.

<!--
### P1-2 · done · 2026-12-30
Claim: top-level comments of a product are read with a collection scan.
Before: COLLSCAN, 10,000 examined for 50 returned.
After: IXSCAN { comment_productId: 1, comment_left: 1 }, 50 examined for 50 returned.
Changed: src/models/comment.model.js
Deploy notes: none.
-->
