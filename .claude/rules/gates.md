---
paths:
  - ".claude/settings.json"
  - ".claude/hooks/**"
  - ".githooks/**"
---

# Gates and hooks

A rule that a machine can check gets a gate. A rule that needs judgement stays in text, and `/review-diff` reads it.

| When | What runs | Binds |
|---|---|---|
| A session starts | `.claude/hooks/check-setup.js`: says so when the commit gates are off | The agent |
| The agent writes a `.js` file | `.claude/hooks/lint-on-edit.js`: hands lint errors straight back | The agent |
| The agent pushes, merges a pull request or installs a package | `ask` in `.claude/settings.json` | The agent |
| The agent skips a hook, turns the hooks off or runs a script of `scripts/` | `deny` in `.claude/settings.json` | The agent |
| `git commit` | `.githooks/pre-commit`: lint | Everybody |
| `git commit` | `.githooks/commit-msg`: a message in English | Everybody |
| `git commit` of more than `.md` files | `.githooks/commit-msg`: a receipt of `/review-diff` for exactly this change | The agent |
| A pull request, and a push to `main` | The `test` job: lint and all tests | Everybody |

- **The permission rules match the text of a command.** They stop a slip, not somebody who looks for a way around. Finding another spelling for a refused command breaks the rule it stands for.
- The same matching refuses a harmless command that only mentions a refused one, such as a shell command that writes documentation. Write the file with the edit tools instead.
- Every permission rule stands there twice, for `Bash` and for `PowerShell`.
- A refusal says what to do next.
- A gate that breaks lets the work go on and says that it was skipped. Lint is the exception.
- Hooks are plain Node.js without packages of their own, or POSIX `sh`, so they run the same on Windows and Linux.
- **Prove a gate in both directions** before trusting it: one case it refuses, one it lets through. Try commits in a clone in a temporary folder, not here.
- Never change what the code does to get past a gate. Loosening a gate needs the owner's yes.
