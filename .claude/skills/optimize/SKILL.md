---
name: optimize
description: Take one item of the performance queue in docs/optimization/queue.md through measure, change, test, measure again, record. Use for /optimize, "tối ưu tiếp", "làm mục tối ưu tiếp theo", "optimize the next item", or when asked to act on the optimization plan. `status` = report only. Never commits or pushes without a yes.
argument-hint: "[status | item id such as P1-2]"
---

# optimize

`docs/optimization/queue.md` lists what looks slow in this backend. The list came from reading the code, so each item is a claim, not a fact. This skill turns one claim into a measured change: a number before, the change, the tests, a number after, and the result written back into the queue. The queue is the memory of this work. A later session knows what was done only from what is written there.

One run handles one item. A small change with its own numbers can be judged and undone on its own; three changes measured together cannot.

## Which item

| Argument | Item |
|---|---|
| none | The first `todo` item, top to bottom, whose **Needs** are all `done`. P4 items are never picked this way: they start only when the owner names one. |
| an id, such as `P1-2` | That item. If its Needs are not done, say which, and stop. |
| `status` | No work. Print one line per phase with the count of each status, the next item that would be picked, and the open decisions. Then stop. |

## Steps

1. **Read the queue and pick the item.** Read `docs/decisions.md`, and the hard rules in `CLAUDE.md` if they are not already in context.

2. **If the item is `blocked: Dn`,** ask the owner the question from the Decisions table, with the recommendation first. Write the answer into the table. If the answer changes what the item says, rewrite the item to match, then go on. If the owner does not decide, stop here.

3. **Check the claim against the code as it is now.** The queue was written at one commit and the files may have moved on. Open the files in **Where** and confirm the thing the item describes is still there. If it is not, set the status to `dropped`, write one line under Results saying what you found, and stop.

4. **Say what you will change,** in one or two sentences, before changing anything.

5. **Measure before.** Use the kind of proof that fits the item:

   | The item changes | Proof | Good looks like |
   |---|---|---|
   | A query or an index | `node bench/explain.js` on seeded data: stage, keys examined, documents examined, returned | An index scan, documents examined close to documents returned, no sort in memory |
   | The path of a request, or a transaction | `node bench/load.js` for the flow it touches: requests per second, p50, p97.5, p99, errors | Higher throughput or a lower p99 with zero errors, beyond the spread between two runs of the same code |
   | Deploy or configuration (P3) | The check named in the item | That check passes |

   If the script the proof needs does not exist yet, the P0 item that builds it comes first: say so and switch to it. If the scripts exist but do not cover this query or flow, add the case to the script as part of this item.

   Run a load measurement twice before the change. The gap between the two runs is the noise; a gain smaller than that is not a gain.

6. **Make the change.** The rules in `.claude/rules/` apply. Keep it to what the item says. Something else worth fixing that you notice on the way becomes a new row in the queue, not part of this change.

7. **Run `npm test` once.** Every test must pass without being edited. If the change cannot pass without editing an assertion, or it changes what a client sees in a response, that is a behaviour change: stop, show the owner exactly what would change, and wait for a yes.

8. **Measure after,** the same way, on the same seeded data.

9. **Judge.**
   - Better: keep the change, status `done`.
   - Not better, or within the noise: undo the change, status `no-gain`. This is a good result. It removes a wrong claim from the list.
   - Worse somewhere else (a write got slower because of a new index, for example): put both numbers in the result and let the owner choose.

10. **Record.** Set the status in the table and add an entry at the top of Results, in the shape of the example at the bottom of the queue file: the claim, before, after, files changed, deploy notes. When the result settles something a later change could undo, add a row to `docs/decisions.md`.

11. **Report** to the owner: the item, the two numbers, what was changed, deploy notes if any, and which item is next. Then stop. Do not start the next item in the same run.

## Deploy notes

Some changes are safe in the tests and still need care on a live database. Write these into the result whenever they apply, as commands the owner can run:

- A new unique index: the query that finds existing duplicates. The index cannot build while any exist.
- An index removed from a schema: the `dropIndex` call. Mongoose does not drop it.
- A new index on a large collection: the deploy builds it before it reloads the server, so the deploy takes longer.
- Data that moves to another shape: a script in `scripts/` that can be run twice without harm, and the order of script and deploy.

## Limits

- **Numbers are measured, never estimated.** If a measurement cannot be made, write "not measured" and the reason. Do not fill in what it would probably be.
- **`bench/` and migrations run on `mongodb-memory-server` only.** Never on the database in `.env`; it may be production. Running a migration on a real database is the owner's step.
- **No commit and no push without a yes.** A push to `main` deploys. When the owner asks for a commit, `/review-diff` comes first. It is one commit per item, and the message starts with the item id.
- **A new dependency needs a yes** before it is installed. P0-3 names one.
- **The frozen behaviours stay frozen**: no overselling, no code used past its limit, one order per cart, refresh tokens that work once, prices from the database. An item that makes one of these faster and less certain is not done.
