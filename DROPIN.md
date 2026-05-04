# Drop mtest into a new project

This is the playbook for taking an existing Margadeshaka project (Dronacharya,
Sakha, future apps) and getting it under mtest from scratch. End state: every
PR runs `mtest verify` + `discover` + `generate` + `run` + `report` in CI, and
failing tests can be auto-fixed via `mtest fix-failure`.

## 1. Initialize the project config

```bash
npm run mtest -- init dronacharya \
  --web-url https://dronacharya.example.com \
  --api-url https://api.dronacharya.example.com
```

That writes `projects/dronacharya/config.yaml` and a placeholder smoke spec.
Edit the config to:

- Add `auth:` (likely `type: session` with a `storageStatePath`)
- Add `api.openApiPath` if the backend has an OpenAPI spec, else
  `api.routesFromRepo` pointing at the source tree
- Add `mobile:` if you want Maestro flows generated alongside web specs

The schema source-of-truth is `packages/core/src/config-schema.ts`.

## 2. Crawl the surface

```bash
npm run mtest -- discover dronacharya
```

Produces `projects/dronacharya/inventory.json` — every interactive web element +
every API route, with stable content-hashed IDs. Eyeball the file: it should
match what you'd expect a comprehensive QA pass to cover.

## 3. Generate tests

```bash
export ANTHROPIC_API_KEY=sk-ant-...
npm run mtest -- generate dronacharya
```

Claude reads the inventory and writes one `.spec.ts` file per page/route group
under `projects/dronacharya/tests/generated/`. Subsequent runs are idempotent
via `projects/dronacharya/.mtest/manifest.json` — only changed groups get
regenerated.

For a token-free dry run (writes `test.skip()` stubs):

```bash
MTEST_GENERATE_DRY_RUN=1 npm run mtest -- generate dronacharya
```

## 4. Run the tests

```bash
npm run mtest -- run dronacharya
```

Standard Playwright Test execution. Failures produce structured bundles under
`projects/dronacharya/failure-bundles/<id>/` with prompt.md / manifest.json /
console.log / error.txt — ready for the agentic feedback loop.

## 5. Coverage

```bash
npm run mtest -- report dronacharya
open projects/dronacharya/coverage/index.html
```

Cells are colored passing / failing / flaky / stale / uncovered. Anything red
or grey is a known QA hole.

## 6. Auto-fix failing tests with Claude Code

```bash
npm run mtest -- fix-failure dronacharya 20260504T120000-checkout-flow-001
```

Reads the bundle's prompt.md and runs `claude -p` headlessly. Claude Code uses
its own Edit/Bash tools to fix the source on a `fix/<bundle-id>` branch.

## 7. Wire CI

Copy `.github/workflows/mtest.yml` into the project's repo. Set
`ANTHROPIC_API_KEY` as a repo secret to enable live test generation in CI;
otherwise CI runs in dry-run.

## 8. (Optional) Wire the MCP server into Claude Code

Add to your Claude Code `~/.claude/settings.json`:

```json
{
  "mcpServers": {
    "mtest": { "command": "node", "args": ["packages/mcp-server/bin/mtest-mcp.js"], "cwd": "/abs/path/to/margadeshaka-test" }
  }
}
```

Then Claude Code can call `replay_failure`, `run_test`, `get_coverage`, and
`propose_fix` directly inside conversations — no shell hops.

## What to watch for on the first real drop-in

- **Crawler depth:** the default is depth 2 / 50 pages. Bump per-project if
  the app has deep nested routes (knob lives in `crawler.ts` — surface it via
  the schema if you find yourself overriding it often).
- **Auth gating:** discovery currently runs unauthenticated. For routes behind
  login, use Playwright's `playwright codegen` to record a `storageState.json`
  and reference it from `auth.storageStatePath` — the crawler will pick it up
  in a future phase (deferred).
- **Templated API routes:** `runApiSuite` skips `/users/{id}` by default since
  we don't auto-generate fixture values. For now, hit those routes manually
  with `curl` / Postman; auto-generation is on the deferred list.

## Reference flow for any future project

```bash
mtest init <name> --web-url <url> --api-url <url>
# edit projects/<name>/config.yaml
mtest discover <name>
mtest generate <name>
mtest run <name>
mtest report <name>
# (failures emit bundles automatically; fix with `mtest fix-failure <name> <id>`)
```
