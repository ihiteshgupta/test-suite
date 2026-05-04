# CLAUDE.md

> Auto-loaded by Claude Code at session start. Keep concise — full plan lives in `PLAN.md`.

## What this repo is

`margadeshaka-test` — an AI-native end-to-end testing suite. The goal is a reusable framework that drops into any Margadeshaka project (Dronacharya, Sakha, future) and exhaustively tests web, mobile, and API layers, with a feedback loop where failing tests become prompts for Claude Code to auto-fix the source.

Founder: Hitesh. Read `PLAN.md` for the full vision and the 7-phase roadmap.

## Current status

**Phase 0 — Foundation: COMPLETE.**

What works:
- npm workspaces monorepo with `@mtest/core`, `@mtest/adapter-web`, `@mtest/cli`
- `mtest` CLI with `init`, `run`, plus stubs for `discover`, `generate`, `report`
- Per-project `config.yaml` schema (Zod-validated)
- Playwright wrapper that runs tests against a project's `tests/` folder
- Sample project at `projects/sample/` proving the wiring
- `npm run verify` runs `scripts/verify-phase0.mjs` — green self-check

What's next: **Phase 1 — Auto-Discovery**. Build `mtest discover <project>` that crawls the project's web target, parses APIs, and writes `inventory.json` listing every interactive element + endpoint. See PLAN.md §4 Phase 1.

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
| `packages/cli/src/index.ts` | CLI command wiring |
| `packages/adapter-web/src/runner.ts` | Generates Playwright config + spawns runner |
| `projects/sample/config.yaml` | Reference config — keep this valid |
| `scripts/verify-phase0.mjs` | Self-check — proves wiring without test runner |

## Commands

```bash
npm install
npx playwright install chromium    # one-time
npm run build                       # build all workspaces (core → adapter-web → cli)
npm run verify                      # self-check (~1s, hermetic)
npm run test:sample                 # full Playwright runner against the sample
npm run mtest -- init <project>     # scaffold a new project
npm run mtest -- run <project>      # run a project's suite
```

## Working with this repo — guidance for Claude Code

1. **Always run `npm run verify` after changing core, paths, or schema.** Fast hermetic check.
2. **Add new commands as `packages/cli/src/commands/<name>.ts`**, then wire in `packages/cli/src/index.ts`.
3. **Adapter packages own their concerns.** The CLI never imports Playwright directly — only through `@mtest/adapter-web`. Same pattern for `@mtest/adapter-mobile` and `@mtest/adapter-api` when those land.
4. **Generated files go in `projects/<name>/`**, not in `packages/`.
5. **Keep `@mtest/core` framework-agnostic.** No Playwright/Maestro imports. Pure schema + path + type stuff.
6. **When introducing a new dependency**, add it to the workspace that uses it, not the root.
7. **Test runner choice** is Playwright Test for web. Don't add Jest/Vitest. The framework's own dogfooding can be plain Node scripts (like `verify-phase0.mjs`).

## Phase ordering reminder

| Phase | Focus | Lands |
|---|---|---|
| 0 | Foundation | ✅ Done |
| 1 | Auto-Discovery (web crawler + OpenAPI parse) | Next |
| 2 | AI Test Generation via Claude API | After P1 |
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
