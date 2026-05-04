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

# Sanity check — should print "all 4 checks passed"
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

> Read `CLAUDE.md` and `PLAN.md`. Phase 0 is complete. Plan Phase 1 (Auto-Discovery) — break it into concrete subtasks, propose them as a TodoList, and confirm with me before writing any code. The deliverable for Phase 1 is `mtest discover <project>` that, given a project's `web.baseUrl`, crawls reachable pages and writes `projects/<project>/inventory.json` containing every interactive element (buttons, links, forms, inputs) with stable IDs. Also support OpenAPI parsing if `api.openApiPath` is set in the config.

## Or just use the slash command

```
/next-phase
```

It'll do roughly the same thing.

## What "done" for Phase 1 looks like

- `npm run mtest -- discover sample` runs without error.
- `projects/sample/inventory.json` is written, contains the entries discovered from the sample's web target.
- `npm run verify` still passes.
- A small section added to `PLAN.md` marking Phase 1 done and listing what was built.

## Quick reference

| What I want | What to type |
|---|---|
| Self-check is good? | `/verify` |
| Continue the project | `/next-phase` |
| Fix a failing test (Phase 6) | `/fix-failure <bundle-id>` |
| What's the plan? | "Read PLAN.md" |
| What's been done? | "Read CLAUDE.md" |
