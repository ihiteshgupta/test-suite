# margadeshaka-test

> AI-native end-to-end testing suite. Auto-discovers every button, screen, and API in your project, lets Claude generate exhaustive tests, runs them across web/mobile/backend, and feeds failures back to Claude Code for autonomous fixes.

**Status:** Phase 0 scaffold — CLI shell + first green Playwright test.

## Quick start

```bash
# 1. Install dependencies (npm workspaces, Node 20+)
npm install

# 2. Install Playwright browsers (one time)
npx playwright install chromium

# 3. Build all packages
npm run build

# 4. Self-check — proves the framework is wired up correctly
npm run verify

# 5. Run the sample project's smoke test (full Playwright Test Runner)
npm run test:sample
```

`npm run verify` exercises config loading, repo-root resolution, and a hermetic
Playwright assertion. It runs in any environment (including locked-down sandboxes).

`npm run test:sample` runs the full Playwright Test Runner against `projects/sample/tests/`.

## CLI

The `mtest` CLI is the entry point for everything. From the repo root:

```bash
npm run mtest -- <command> <project>
```

Available commands (Phase 0 — most are stubs that will be filled in later phases):

| Command | What it does | Phase |
|---|---|---|
| `mtest init <name>` | Scaffold a new project config | 0 |
| `mtest discover <project>` | Crawl UI + parse APIs → `inventory.json` | 1 |
| `mtest generate <project>` | Claude generates tests from inventory | 2 |
| `mtest run <project>` | Execute the test suite | 0 |
| `mtest report <project>` | Open the coverage dashboard | 3 |

## Repo layout

```
margadeshaka-test/
├── packages/
│   ├── core/            # @mtest/core — config schema, shared types
│   ├── cli/             # @mtest/cli — the `mtest` command
│   └── adapter-web/     # @mtest/adapter-web — Playwright wrapper
├── projects/
│   └── sample/          # Example project (tests playwright.dev)
│       ├── config.yaml
│       └── tests/
└── PLAN.md              # Master plan & roadmap
```

## How a new project drops in

```bash
npm run mtest -- init dronacharya
# wizard creates projects/dronacharya/config.yaml

npm run mtest -- run dronacharya
# runs the full suite
```

See [PLAN.md](./PLAN.md) for the full roadmap and architecture.
