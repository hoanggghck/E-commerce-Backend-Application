---
name: ship-change
description: Take one feature, bug fix or refactor of this e-commerce backend from the request to a pull request - agree on the outcome, failing test, code, review, npm test, docs, commit. Use for /ship-change, "thêm API", "thêm tính năng", "sửa bug này", "làm chuẩn workflow", "ship cái này". Performance items go to /optimize instead. Never commits, pushes or opens a pull request without a yes.
argument-hint: "<what to change>"
---

# ship-change

One run is one change: one branch, one outcome, one pull request. A small fix to a text or a comment does not need this skill.

## Stop and ask the owner

- The change touches a frozen behaviour, an assertion in `test/`, a path or an answer clients see, the deploy, or needs a new package.
- It grows past what was agreed in step 2.
- It goes against a row in `docs/decisions.md`.

Something else that is wrong on the way is listed in the report and left alone.

## Steps

1. **Read before planning.** `docs/decisions.md`, the code the change touches, and who calls it. The rules of an area load when a file there is opened.

2. **Write down what done means,** before any code: one line per outcome, as a request and what comes back or what is stored. `POST /v1/api/cart with quantity 0 gives 400 and the cart stays as it was.` An outcome nobody can see from outside is not one. Show the lines to the owner. Wait for an answer only when one of the points above applies or the request can be read in two ways.

3. **Branch** from the latest `origin/main`: `feat/<topic>`, `fix/<topic>` or `refactor/<topic>`. Uncommitted work that is already there belongs to the owner: ask, do not stash it.

4. **Test first.** Turn each outcome into a test, as `testing.md` says, and run that one file: `node --test test/<area>.test.js`. A new test that passes before the change proves nothing; rewrite it. A refactor adds no outcome: the tests that exist are its proof, and a gap in them is filled first.

5. **Code.** The shortest version that keeps the rules. Look for a helper that does it already. Remove what the change leaves without a use.

6. **Docs in the same change:** the API table in `README.md`, `.env.example`, a rule that is no longer true. A decision the owner made on the way becomes a row in `docs/decisions.md`.

7. **`/review-diff`,** fix what it finds, then **`npm test` once.** A fix after that means both again, for what it touched.

8. **Report and ask.** Each outcome with the test that proves it, what was not checked, deploy notes (the list is in `/optimize`), and what was noticed and left alone. End with the question whether to commit.

9. **After the yes:** commit as `CLAUDE.md` says. Pushing and opening the pull request need a yes too; one yes may cover all three. The description says why, what changes for a client, how it was tested, and the deploy notes. The owner merges, because a merge deploys.
