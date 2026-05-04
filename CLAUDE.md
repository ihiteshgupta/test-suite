# CLAUDE.md

> Auto-loaded by Claude Code at session start. Keep concise — full plan lives in `PLAN.md`.

## What this repo is

`margadeshaka-test` — an AI-native end-to-end testing suite. The goal is a reusable framework that drops into any Margadeshaka project (Dronacharya, Sakha, future) and exhaustively tests web, mobile, and API layers, with a feedback loop where failing tests become prompts for Claude Code to auto-fix the source.

Founder: Hitesh. Read `PLAN.md` for the full vision and the 7-phase roadmap.

## Current status

**All phases (0-7) complete. v1 framework is in place.**

What works:
- npm workspaces monorepo: `@mtest/core`, `@mtest/adapter-web`, `@mtest/adapter-api`, `@mtest/adapter-mobile`, `@mtest/generator`, `@mtest/coverage`, `@mtest/mcp-server`, `@mtest/cli`
- `mtest` CLI: `init`, `run`, `discover` (live), `generate` (live), `report` (live)
- **Coverage matrix** in `@mtest/coverage` — crosses inventory × categories with manifest entries + (optional) Playwright JSON report; per-cell status passing/failing/flaky/stale/uncovered
- **`mtest report <project>`** writes `projects/<name>/coverage/{matrix.json,index.html}` — self-contained HTML dashboard, no JS framework, color-coded grid + uncovered-items list
- Per-project `config.yaml` schema (Zod-validated). New: `generation.model` (default `claude-sonnet-4-6`)
- Playwright wrapper that runs tests against a project's `tests/` folder
- **Web crawler + OpenAPI/Express parsers** writing `projects/<name>/inventory.json` with stable, content-hashed element IDs
- **Test generator** in `@mtest/generator` — reads inventory, groups items by route (one spec file per page / API resource family), calls Claude with a project-stable system prompt + per-call user prompt
- **Prompt caching** via `cache_control: { type: 'ephemeral' }` on the system block — system prompt sized to clear Sonnet 4.6's 2048-token cache floor
- **Manifest-based idempotency** at `projects/<name>/.mtest/manifest.json` — content hash of `(items + categories + PROMPT_VERSION + model)`, second run skips unchanged groups
- **Dry-run mode** (`MTEST_GENERATE_DRY_RUN=1`) emits `test.skip()` stubs without calling the API — used by the verify check and CI
- **`ANTHROPIC_API_KEY` env var** required for live runs; CLI gives a clear actionable error if missing
- Generated specs land at `projects/<name>/<testDir>/generated/` (e.g. `web-login.spec.ts`, `api-users.spec.ts`)
- Sample project at `projects/sample/` proves the wiring
- **API contract runner** in `@mtest/adapter-api` — `runApiSuite(inventory)` sends a request per route, asserts response status is in declared `statusCodes` (supports 2xx/3xx wildcards for repo-mode routes); skips templated paths until fixture-value generation lands
- **Maestro flow emitter** in `@mtest/adapter-mobile` — `emitMaestroFlows(config, items)` groups mobile-layer items by `metadata.screen` and emits one runnable `.flow.yaml` per screen (execution requires the Maestro CLI; mobile inventory generation itself is a later phase)
- **Self-healing helpers** in `@mtest/generator/src/self-heal.ts` — `proposeSelectorFix({...})` returns `{selector, rationale}`, `triageFailure({...})` returns `{summary, category}` (categories: selector-drift, network, assertion, timeout, unknown). Dry-run-aware
- **GitHub Actions workflow** at `.github/workflows/mtest.yml` — verify + full-pipeline jobs; live generation activates if `ANTHROPIC_API_KEY` is set as a repo secret, else dry-run
- **Failure-bundle reporter** at `packages/adapter-web/src/failure-reporter.ts` — Playwright reporter wired into the auto-generated config; writes `<projectDir>/failure-bundles/<id>/{manifest.json, prompt.md, error.txt, console.log}` per failed/timed-out test
- **`mtest fix-failure <project> <bundle-id>`** — reads the bundle's prompt.md and runs `claude -p` headlessly. `MTEST_FIX_DRY_RUN=1` skips the shellout
- **MCP server** at `@mtest/mcp-server` — exposes `replay_failure`, `run_test`, `get_coverage`, `propose_fix` tools to MCP clients (Claude Code). `bin/mtest-mcp` is the stdio entry point
- **`mtest init` wizard** writes a fully-defaulted config (`generation.model`, all auth/agentic-loop fields) and a numbered "next steps" guide
- **`projects/dronacharya/config.yaml`** is committed as the first-real-project drop-in starter (TODO comments mark the placeholder URLs)
- **`DROPIN.md`** documents the 8-step drop-in flow for any future project (init → discover → generate → run → report → fix-failure → CI → MCP)
- `npm run verify` runs `scripts/verify.mjs` — 14 checks (Phase 0-7, hermetic, ~3s)

What's next: validate against a real Dronacharya environment. The scaffolding is in place; the next session should replace the placeholder URLs in `projects/dronacharya/config.yaml`, run the full pipeline against the real backend, and watch for the "what to watch for" items in `DROPIN.md` (crawler depth, auth-gated discovery, templated API routes — all logged in `DEFERRED_QUESTIONS.md`).

## Conventions

- TypeScript everywhere. ES modules (`"type": "module"` in every workspace).
- Imports use `.js` extensions even in `.ts` files (NodeNext module resolution).
- Zod for runtime validation of any external input (config, API payloads, LLM output).
- Each command is its own file under `packages/cli/src/commands/<name>.ts`.
- Generated artifacts go into `projects/<name>/` (e.g., `inventory.json`, `playwright-report/`, `failure-bundles/`). All gitignored.
- The Playwright config is **generated** by the runner — do not commit a hand-written one.
- Run all commands from the repo root via `npm run mtest -- <command>` or directly via `node packages/cli/bin/mtest.js`.

## Key files

| File | Purpose |
|---|---|
| `PLAN.md` | Master plan, 7 phases, agentic feedback loop spec |
| `architecture.mermaid` | System diagram |
| `packages/core/src/config-schema.ts` | The per-project `config.yaml` schema. **Source of truth** for what a project can configure. |
| `packages/core/src/config-loader.ts` | YAML reader + Zod validator |
| `packages/core/src/paths.ts` | `findRepoRoot`, `projectDir`, `projectTestsDir` |
| `packages/core/src/element-id.ts` | `hashElementId({...})` — deterministic IDs for every inventory item |
| `packages/cli/src/index.ts` | CLI command wiring |
| `packages/cli/src/commands/discover.ts` | Phase 1 orchestrator — fans out to all 3 discovery adapters and writes inventory.json |
| `packages/cli/src/commands/generate.ts` | Phase 2 thin wrapper — pre-flight checks + delegates to `@mtest/generator` |
| `packages/cli/src/commands/report.ts` | Phase 3 thin wrapper — loads inventory + manifest + (optional) Playwright JSON, writes coverage dashboard |
| `packages/coverage/src/compute.ts` | `computeCoverage(...)` — produces the (item × category) matrix |
| `packages/coverage/src/renderer.ts` | `renderDashboard(...)` — self-contained HTML output |
| `packages/adapter-web/src/runner.ts` | Generates Playwright config + spawns runner |
| `packages/adapter-web/src/crawler.ts` | Phase 1 web crawler (BFS + interactive-element collection) |
| `packages/adapter-api/src/openapi.ts` | OpenAPI / Swagger spec → inventory items |
| `packages/adapter-api/src/repo-routes.ts` | Express source-tree → inventory items |
| `packages/adapter-api/src/runner.ts` | Phase 4 — `runApiSuite()` contract testing |
| `packages/adapter-mobile/src/maestro.ts` | Phase 4 — Maestro flow YAML emitter |
| `packages/generator/src/self-heal.ts` | Phase 5 — Claude-powered selector repair + failure triage |
| `.github/workflows/mtest.yml` | Phase 5 — CI workflow; copy into any project that drops in mtest |
| `packages/adapter-web/src/failure-reporter.ts` | Phase 6 — Playwright reporter that writes failure bundles |
| `packages/cli/src/commands/fix-failure.ts` | Phase 6 — `claude -p` shell wrapper |
| `packages/mcp-server/src/server.ts` | Phase 6 — MCP tool definitions (replay_failure, run_test, get_coverage, propose_fix) |
| `projects/dronacharya/config.yaml` | Phase 7 — placeholder Dronacharya config (TODO: real URLs) |
| `DROPIN.md` | Phase 7 — 8-step drop-in playbook for any new project |
| `DEFERRED_QUESTIONS.md` | Items logged during the autonomous Phase 3-7 run that need human review |
| `packages/generator/src/prompt.ts` | Phase 2 system+user prompt builder. **Bump `PROMPT_VERSION` here** to force regenerate. |
| `packages/generator/src/claude.ts` | Anthropic SDK wrapper — only place that imports `@anthropic-ai/sdk` |
| `packages/generator/src/orchestrator.ts` | Phase 2 orchestrator — group → hash → cache-skip-or-call-Claude |
| `packages/generator/src/manifest.ts` | Per-project manifest read/write at `projects/<name>/.mtest/manifest.json` |
| `projects/sample/config.yaml` | Reference config — keep this valid |
| `scripts/fixtures/tiny-site/` | Hermetic 3-page fixture used by `verify.mjs` |
| `scripts/verify.mjs` | Self-check — proves Phase 0+1+2 wiring without the test runner |

## Commands

```bash
npm install
npx playwright install chromium    # one-time
npm run build                       # build all workspaces (core → adapter-web → adapter-api → generator → coverage → cli)
npm run verify                      # self-check (~3s, hermetic, 7 checks)
npm run test:sample                 # full Playwright runner against the sample
npm run mtest -- init <project>     # scaffold a new project
npm run mtest -- discover <project> # crawl + parse → projects/<name>/inventory.json
npm run mtest -- generate <project> # Claude → projects/<name>/<testDir>/generated/*.spec.ts
npm run mtest -- run <project>      # run a project's suite
npm run mtest -- report <project>   # coverage matrix → projects/<name>/coverage/{matrix.json,index.html}

# Phase 2 controls
ANTHROPIC_API_KEY=...                       # required for live `mtest generate`
MTEST_GENERATE_DRY_RUN=1                    # bypass the API; emit test.skip() stubs instead
```

## Working with this repo — guidance for Claude Code

1. **Always run `npm run verify` after changing core, paths, or schema.** Fast hermetic check.
2. **Add new commands as `packages/cli/src/commands/<name>.ts`**, then wire in `packages/cli/src/index.ts`.
3. **Adapter and feature packages own their third-party concerns.** The CLI never imports Playwright, swagger-parser, or `@anthropic-ai/sdk` directly — only through `@mtest/adapter-web` / `@mtest/adapter-api` / `@mtest/generator`. Same pattern for `@mtest/adapter-mobile` when it lands.
4. **Generated files go in `projects/<name>/`**, not in `packages/`.
5. **Keep `@mtest/core` framework-agnostic.** No Playwright/Maestro imports. Pure schema + path + type stuff.
6. **When introducing a new dependency**, add it to the workspace that uses it, not the root.
7. **Test runner choice** is Playwright Test for web. Don't add Jest/Vitest. The framework's own dogfooding can be plain Node scripts (like `verify.mjs`).

## Phase ordering reminder

| Phase | Focus | Lands |
|---|---|---|
| 0 | Foundation | ✅ Done |
| 1 | Auto-Discovery (web crawler + OpenAPI parse + repo-mode) | ✅ Done |
| 2 | AI Test Generation via Claude API | ✅ Done |
| 3 | Coverage Matrix dashboard | ✅ Done |
| 4 | Mobile (Maestro) + API parity | ✅ Done (mobile = YAML emitter; execution stub) |
| 5 | Self-healing tests + CI | ✅ Done |
| 6 | **Agentic Feedback Loop with Claude Code** — failures auto-fix product code | ✅ Done |
| 7 | First real project drop-in (Dronacharya scaffolded) | ✅ Done |

Don't skip phases without good reason. Each phase builds on the prior one.

## Slash commands available

- `/verify` — run the self-check
- `/next-phase` — start work on the next unfinished phase
- `/fix-failure` — Phase 6 entry point (test failure → fix PR via subagent)

## Subagents available

- `test-fixer` — scoped agent for fixing failing tests (Phase 6 building block)

## When in doubt

Read `PLAN.md` first. Then `packages/core/src/config-schema.ts` to see what a project can configure. Then the relevant adapter.
