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

> Read `CLAUDE.md`, `DROPIN.md`, and `DEFERRED_QUESTIONS.md`. All 8 phases (0-7) are scaffolded; the framework is wired up end-to-end with 14 hermetic verify checks passing. Now I want to validate against a real Dronacharya environment. Walk me through replacing the placeholder URLs in `projects/dronacharya/config.yaml`, running the full pipeline, and reviewing what surfaces in `DEFERRED_QUESTIONS.md`. Confirm before making any production-affecting changes.

## What was scaffolded autonomously vs what needs real-env validation

- **Fully implemented + hermetically tested:** Phase 0 foundation, Phase 1 discovery (web crawler, OpenAPI, Express extractor), Phase 2 AI test generation (with prompt caching, manifest idempotency, dry-run), Phase 3 coverage matrix + dashboard, Phase 4 API contract runner, Phase 5 self-healing helpers + GitHub Actions, Phase 6 failure bundles + fix-failure CLI + MCP server.
- **Scaffolded but needs real-environment validation:** Phase 4 mobile (Maestro YAML emitter — needs an emulator + real mobile inventory), Phase 7 Dronacharya (placeholder URLs — replace with real ones).
- **Deferred questions:** see `DEFERRED_QUESTIONS.md`. Items: mobile inventory generation strategy, OpenAPI body fixture generation, MCP run/replay tools needing runWebSuite refactor.

## Quick reference

| What I want | What to type |
|---|---|
| Self-check is good? | `/verify` |
| Drop into a new project | Read `DROPIN.md` |
| Fix a failing test (Phase 6) | `mtest fix-failure <project> <bundle-id>` |
| What's been done? | "Read CLAUDE.md" |
| What's deferred? | "Read DEFERRED_QUESTIONS.md" |

## Quick reference

| What I want | What to type |
|---|---|
| Self-check is good? | `/verify` |
| Continue the project | `/next-phase` |
| Fix a failing test (Phase 6) | `/fix-failure <bundle-id>` |
| What's the plan? | "Read PLAN.md" |
| What's been done? | "Read CLAUDE.md" |
