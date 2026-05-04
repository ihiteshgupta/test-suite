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

# Sanity check — should print "all 6 checks passed"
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

> Read `CLAUDE.md` and `PLAN.md`. Phases 0, 1, and 2 are complete. Plan Phase 3 (Coverage Matrix dashboard) — break it into concrete subtasks, propose them as a TodoList, and confirm with me before writing any code. The deliverable for Phase 3 is a live HTML dashboard at `projects/<name>/coverage/` that surfaces every (element × state × input) cell from the inventory crossed with the test outcomes — red cells for uncovered, green for passing, yellow for flaky. Should regenerate from `inventory.json` + the latest Playwright JSON report whenever `mtest report <project>` runs.

## Or just use the slash command

```
/next-phase
```

It'll do roughly the same thing.

## What "done" for Phase 3 looks like

- `npm run mtest -- report sample` runs without error.
- `projects/sample/coverage/` contains an HTML dashboard you can open in a browser.
- Cells correctly reflect (element × state × input) × pass/fail/flaky/uncovered.
- `npm run verify` still passes (now 6 Phase-0+1+2 checks plus whatever Phase 3 adds).
- A small section added to `PLAN.md` marking Phase 3 done and listing what was built.

## Quick reference

| What I want | What to type |
|---|---|
| Self-check is good? | `/verify` |
| Continue the project | `/next-phase` |
| Fix a failing test (Phase 6) | `/fix-failure <bundle-id>` |
| What's the plan? | "Read PLAN.md" |
| What's been done? | "Read CLAUDE.md" |
