# claude-setup/

Drop-in Claude Code configuration for this repo.

## What's in here

- `settings.json` — pre-allowlisted bash commands (npm scripts, playwright, git basics) so Claude Code doesn't have to ask permission for every routine action.
- `commands/` — slash commands available in this repo's Claude Code session:
  - `/verify` — run the Phase 0 self-check
  - `/next-phase` — pick up where the project left off, plan the next phase, then execute
  - `/fix-failure <bundle-id>` — Phase 6 entry: turn a failure bundle into a fix via the `test-fixer` subagent
- `agents/test-fixer.md` — a scoped subagent that fixes failing tests within hard rules (never touches test files, stays inside `writableGlobs`, hard iteration budget).
- `install.sh` — copies all of the above into `.claude/`.

## Why it's not already in `.claude/`

Cowork mode (the tool that scaffolded this repo) is sandboxed out of the `.claude/` directory for safety. So the configs ship here, and you opt-in by running the installer once.

## Install

```bash
bash claude-setup/install.sh
```

That's it. `claude` (Claude Code CLI) will pick everything up on next session start.
