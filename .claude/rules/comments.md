---
paths:
  - "**/*.js"
---

# Comments

A comment says **why**, in plain words, and only where the code cannot: a race, a limit of MongoDB, an order that matters, a value from outside. `inventory.repo.js` and `keyToken.service.js` show the tone.

**Write one for:**

- a name that says too little or the wrong thing, such as `discount_max_use`, until it can be renamed
- a function whose callers must know something its signature does not say: what `false` or `null` means, what the caller has to undo. Use `/** */` right above it
- an index, with the query it is there for

**Do not write:**

- what the next line does: `// init middleware`, `// GET`
- a banner around a group of methods, or a list of them at the top of a file
- code that is commented out. Git keeps it
- what the code used to do, or the task that changed it. That goes into the commit message

A few lines are enough. Longer reasons go to `docs/decisions.md`. A change that makes a comment untrue changes the comment too.

Lint refuses a comment that is not in English, one that stands behind code on the same line, and `TODO`, `FIXME` or `XXX`. Work that is left goes into a queue or an issue. Text in backticks may be in any language: it is quoted. Lint sees letters with accents only, so Vietnamese written without them is found in review.
