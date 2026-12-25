---
name: review-diff
description: Review the change that is about to be committed in this repo - project rules, bugs, races, dead code, stale docs, things to cut - and leave the receipt the commit gate asks for. Use for /review-diff, "review code", "review trước khi commit", and before every commit that touches more than .md files. Changes no code.
---

# review-diff

Read the staged change as somebody who did not write it. `git commit` is refused in a Claude Code session until this has run on exactly what is staged.

**The change gets smaller, not bigger.** Do not propose a new wrapper, option or helper. A finding needs a `file:line` or a search result behind it; "might be unused" is not a finding.

## Steps

1. **Stage the files of this change by name,** then read `git diff --cached`. Nothing staged and nothing changed: say so and stop.

2. **Look through each lens.** Lint owns the direction of the layers, unwrapped handlers, unused variables, and the language and place of a comment: do not repeat it.

   | Lens | What to look for |
   |---|---|
   | Rules | Every file in `.claude/rules/` whose `paths` match a changed file, and the hard rules in `CLAUDE.md`. Something settled in `docs/decisions.md` is not opened again |
   | Correct | This input or state gives this wrong result. No such case, no finding. Open every caller of a changed function |
   | Two at once | Two requests at the same moment: a read, a decision in JavaScript, then a write. A query inside a transaction without `session`. An outside effect before the commit |
   | Safe | A request value that reaches a query without `validate.js`, a whole body handed to a write, an id of another account, a secret in an answer or a log |
   | Load | A query per item of a list, a query without an index for its filter and its sort, a list without paging, an array that grows with use |
   | Dead | Added and used nowhere. Or left without a caller by this change: search with `git grep` |
   | Stale | A comment, `README.md`, a rule or a queue that describes the old behaviour |
   | Clients | A changed path, status or field of an answer that the owner has not agreed to |
   | Tests | What `testing.md` asks for this kind of change. An edited assertion needs the owner's yes |
   | Cut | An existing helper does it already, a parameter nobody passes, a comment that `comments.md` does not ask for |

3. **Report** one table, worst first: `severity | rule or lens | file:line | what is wrong | what to do`. Severity is `blocker` (breaks a hard rule or loses data), `bug`, or `minor`. Then `Not checked:` with what mattered and was out of reach. Leave that line out when there is nothing.

4. **Write the receipt** with the real counts, only after the table is there:

   `node .claude/hooks/review-gate.js --write <blockers> <bugs>`

The receipt belongs to one staged change. After a fix, stage it, review what changed since, and write the receipt again. A `minor` may stay when the report says why.
