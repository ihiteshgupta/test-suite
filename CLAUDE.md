# CLAUDE.md

> Auto-loaded by Claude Code at session start. Keep concise — full plan lives in `PLAN.md`.

## What this repo is

`margadeshaka-test` — an AI-native end-to-end testing suite. The goal is a reusable framework that drops into any Margadeshaka project (Dronacharya, Sakha, future) and exhaustively tests web, mobile, and API layers, with a feedback loop where failing tests become prompts for Claude Code to auto-fix the source.

Founder: Hitesh. Read `PLAN.md` for the full vision and the 7-phase roadmap.

## Current status

**Phase 1 — Auto-Discovery: COMPLETE.**

What works:
- npm workspaces monorepo: `@mtest/core`, `@mtest/adapter-web`, `@mtest/adapter-api`, `@mtest/cli`
- `mtest` CLI: `init`, `run`, `discover` (live), plus stubs for `generate`, `report`
- Per-project `config.yaml` schema (Zod-validated)
- Playwright wrapper that runs tests against a project's `tests/` folder
- **Web crawler** in `@mtest/adapter-web` — BFS walks every reachable in-domain URL, captures every button/link/form/input/select/textarea with semantic selectors (data-testid → id → role+name → tag+nth)
- **OpenAPI parser** in `@mtest/adapter-api` — derefs the spec and emits one inventory item per (path, method)
- **Express repo-mode extractor** — regex-walks source for `app.METHOD(...)` / `router.METHOD(...)` (FastAPI/Flask/NestJS will throw "not yet implemented" until later)
- **Stable element IDs** in `@mtest/core` — `web:button:4e96d756f0`-shaped, deterministic across re-runs, JSON-delimited inputs so adjacent fields can't fuse into a collision
- `mtest discover <project>` writes `projects/<name>/inventory.json` (well-formed, deterministic)
- Sample project at `projects/sample/` proves the wiring
- `npm run verify` runs `scripts/verify.mjs` — 5 checks (4 Phase-0 + 1 Phase-1, hermetic, ~2s)

What's next: **Phase 2 — AI Test Generation**. Use Claude API + the inventory.json from Phase 1 to generate Playwright `.spec.ts` test files into the project's test folder. Idempotent — only regenerates tests for changed inventory items. See PLAN.md §4 Phase 2.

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
| `packages/cli/src/commands/discover.ts` | Phase 1 orchestrator — fans out to all 3 adapters and writes inventory.json |
| `packages/adapter-web/src/runner.ts` | Generates Playwright config + spawns runner |
| `packages/adapter-web/src/crawler.ts` | Phase 1 web crawler (BFS + interactive-element collection) |
| `packages/adapter-api/src/openapi.ts` | OpenAPI / Swagger spec → inventory items |
| `packages/adapter-api/src/repo-routes.ts` | Express source-tree → inventory items |
| `projects/sample/config.yaml` | Reference config — keep this valid |
| `scripts/fixtures/tiny-site/` | Hermetic 3-page fixture used by `verify.mjs` |
| `scripts/verify.mjs` | Self-check — proves Phase 0+1 wiring without the test runner |

## Commands

```bash
npm install
npx playwright install chromium    # one-time
npm run build                       # build all workspaces (core → adapter-web → adapter-api → cli)
npm run verify                      # self-check (~2s, hermetic, 5 checks)
npm run test:sample                 # full Playwright runner against the sample
npm run mtest -- init <project>     # scaffold a new project
npm run mtest -- discover <project> # crawl + parse → projects/<name>/inventory.json
npm run mtest -- run <project>      # run a project's suite
```

## Working with this repo — guidance for Claude Code

1. **Always run `npm run verify` after changing core, paths, or schema.** Fast hermetic check.
2. **Add new commands as `packages/cli/src/commands/<name>.ts`**, then wire in `packages/cli/src/index.ts`.
3. **Adapter packages own their concerns.** The CLI never imports Playwright or swagger-parser directly — only through `@mtest/adapter-web` / `@mtest/adapter-api`. Same pattern for `@mtest/adapter-mobile` when it lands.
4. **Generated files go in `projects/<name>/`**, not in `packages/`.
5. **Keep `@mtest/core` framework-agnostic.** No Playwright/Maestro imports. Pure schema + path + type stuff.
6. **When introducing a new dependency**, add it to the workspace that uses it, not the root.
7. **Test runner choice** is Playwright Test for web. Don't add Jest/Vitest. The framework's own dogfooding can be plain Node scripts (like `verify.mjs`).

## Phase ordering reminder

| Phase | Focus | Lands |
|---|---|---|
| 0 | Foundation | ✅ Done |
| 1 | Auto-Discovery (web crawler + OpenAPI parse + repo-mode) | ✅ Done |
| 2 | AI Test Generation via Claude API | Next |
| 3 | Coverage Matrix dashboard | |
| 4 | Mobile (Maestro) + API parity | |
| 5 | Self-healing tests + CI | |
| 6 | **Agentic Feedback Loop with Claude Code** — failures auto-fix product code | |
| 7 | First real project drop-in (Dronacharya) | |

Don't skip phases without good reason. Each phase builds on the prior one.

## Slash commands available

- `/verify` — run the self-check
- `/next-phase` — start work on the next unfinished phase
- `/fix-failure` — Phase 6 entry point (test failure → fix PR via subagent)

## Subagents available

- `test-fixer` — scoped agent for fixing failing tests (Phase 6 building block)

## When in doubt

Read `PLAN.md` first. Then `packages/core/src/config-schema.ts` to see what a project can configure. Then the relevant adapter.
