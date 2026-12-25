---
paths:
  - "eslint.config.js"
  - "package.json"
  - ".githooks/**"
---

# Lint

ESLint, configured in `eslint.config.js`. It checks three things:

- **Mistakes**: the recommended set, plus `eqeqeq`, `no-var` and `prefer-const`.
- **The direction of the layers**: what a route, controller, service, repository or model may `require`, and that every route handler is wrapped in `asyncHandle`. The table is in `layers.md`.
- **Comments**: English, on a line of their own, no `TODO`. The rest is in `comments.md`.

It does not check layout. There is no formatter; spacing, quotes and semicolons follow the file you are in.

## The gate

| Where | What happens when lint fails |
|---|---|
| The agent edits a file | `.claude/hooks/lint-on-edit.js` hands the errors back at once |
| `npm run lint` | Exits with an error. A warning counts as a failure |
| `npm test` | Runs lint first (`pretest`). The tests do not start |
| `git commit` | `.githooks/pre-commit` refuses the commit |
| A pull request, or a push to `main` | The `test` job fails, and the deploy does not start |

The commit hook is turned on once in every clone: `git config core.hooksPath .githooks`. The other gates are in `gates.md`.

## When lint fails

**Fix the code.** Each of these gets past the gate without fixing anything, and each needs the owner's yes:

- an `eslint-disable` comment
- a new entry in `ignores` or in `SERVICES_WITH_OWN_QUERIES`
- a rule turned off or set to `warn`
- `git commit --no-verify`

## Changing the rules

- A convention a machine can check becomes a rule here, with a message that says what to do instead. One that needs judgement stays in `.claude/rules/`.
- **Prove a new rule fires** before trusting it. Send a line that breaks it under the path it is meant for, and see the error:
  `echo "require('../models/cart.model')" | npx eslint --stdin --stdin-filename src/controllers/x.controller.js`
- A rule the code breaks today is added together with the fix, or not at all. There is no `warn` level here: a warning nobody has to fix is one nobody reads.
- `src/tests/` is not linted. It holds experiments, not the API.
