# Next Claude Code session — kickoff

Use this file when you sit down at your Mac and want Claude Code to continue building the testing suite.

## One-time setup

```bash
cd "/Users/hitesh.gupta/Documents/Claude/Projects/End2EndTesting Suit"

# Install JS deps + Playwright browser
npm install
npx playwright install chromium

# Install the Claude Code slash commands and subagent
bash claude-setup/install.sh

# Sanity check — should print "all 5 checks passed"
npm run verify
```

## Start the session

```bash
cd "/Users/hitesh.gupta/Documents/Claude/Projects/End2EndTesting Suit"
claude
```

Claude Code will auto-load `CLAUDE.md` for context. It now has:
- The full plan in `PLAN.md`
- Slash commands: `/verify`, `/next-phase`, `/fix-failure`
- Subagent: `test-fixer`

## First prompt — copy/paste this

> Read `CLAUDE.md` and `PLAN.md`. Phases 0 and 1 are complete. Plan Phase 2 (AI Test Generation via Claude API) — break it into concrete subtasks, propose them as a TodoList, and confirm with me before writing any code. The deliverable for Phase 2 is `mtest generate <project>` that reads `projects/<project>/inventory.json`, calls Claude with a prompt template per element, and writes Playwright `.spec.ts` files into the project's `testDir`. Idempotent — only regenerate tests for inventory items whose hash has changed.

## Or just use the slash command

```
/next-phase
```

It'll do roughly the same thing.

## What "done" for Phase 2 looks like

- `npm run mtest -- generate sample` runs without error.
- `projects/sample/tests/` contains Playwright spec files derived from the inventory.
- The generator skips items whose hashed ID hasn't changed since last run.
- `npm run verify` still passes (now 5 Phase-0+1 checks plus whatever Phase 2 adds).
- A small section added to `PLAN.md` marking Phase 2 done and listing what was built.

## Quick reference

| What I want | What to type |
|---|---|
| Self-check is good? | `/verify` |
| Continue the project | `/next-phase` |
| Fix a failing test (Phase 6) | `/fix-failure <bundle-id>` |
| What's the plan? | "Read PLAN.md" |
| What's been done? | "Read CLAUDE.md" |
