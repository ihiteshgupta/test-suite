#!/usr/bin/env node
/**
 * mtest self-check.
 *
 * Hermetic, no-network. Verifies the full Phase 0 + Phase 1 wiring without
 * invoking the Playwright test runner (which can hang in some sandboxed
 * Linux containers due to worker IPC quirks).
 *
 * Phase 0:
 *   1. Repo-root resolution
 *   2. config.yaml schema parsing (sample project)
 *   3. Playwright Chromium launch
 *   4. A real assertion against an inline data: URL fixture
 *
 * Phase 1:
 *   5. discoverCommand against the bundled tiny-site fixture writes a
 *      well-formed inventory.json with the expected element kinds.
 *
 * Usage: node scripts/verify.mjs
 */
import { findRepoRoot, loadProjectConfig } from "@mtest/core";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, mkdirSync, writeFileSync, rmSync, existsSync, readdirSync } from "node:fs";
import { resolve, join } from "node:path";

const cyan = (s) => `\x1b[36m${s}\x1b[0m`;
const green = (s) => `\x1b[32m${s}\x1b[0m`;
const red = (s) => `\x1b[31m${s}\x1b[0m`;
const dim = (s) => `\x1b[2m${s}\x1b[0m`;

const checks = [];
async function check(label, fn) {
  process.stdout.write(`  ${dim("…")} ${label} `);
  try {
    const detail = await fn();
    process.stdout.write(`\r  ${green("✓")} ${label}${detail ? " " + dim(detail) : ""}\n`);
    checks.push({ label, ok: true });
  } catch (err) {
    process.stdout.write(`\r  ${red("✗")} ${label}\n`);
    console.error(`     ${red(err.message)}`);
    checks.push({ label, ok: false, err });
  }
}

console.log(cyan("\nmtest self-check\n"));

let repoRoot;
let config;

// ─── Phase 0 ───────────────────────────────────────────────────────────────

await check("resolve repo root", async () => {
  repoRoot = findRepoRoot();
  return `→ ${repoRoot}`;
});

await check("load + validate projects/sample/config.yaml", async () => {
  config = loadProjectConfig("sample", repoRoot);
  if (config.name !== "sample") throw new Error(`expected name="sample", got "${config.name}"`);
  if (!config.web?.baseUrl) throw new Error("web.baseUrl missing");
  return `→ web target ${config.web.baseUrl}`;
});

const browserNeedsNoSandbox =
  process.env.MTEST_NO_BROWSER_SANDBOX === "1" ||
  !!process.env.CI ||
  !!process.env.MTEST_SANDBOX;

let browser;
await check("launch Chromium", async () => {
  const t0 = Date.now();
  browser = await chromium.launch({
    headless: true,
    args: browserNeedsNoSandbox ? ["--no-sandbox", "--disable-dev-shm-usage"] : [],
  });
  return `→ ${Date.now() - t0}ms`;
});

await check("run hermetic page test", async () => {
  const page = await browser.newPage();
  await page.goto(
    "data:text/html," +
      encodeURIComponent(
        '<!doctype html><html><head><title>mtest smoke</title></head><body><h1>margadeshaka-test is wired up</h1><button id="cta">Click me</button><div id="status">idle</div><script>document.getElementById("cta").addEventListener("click",()=>{document.getElementById("status").textContent="clicked";});</script></body></html>'
      )
  );
  const title = await page.title();
  if (title !== "mtest smoke") throw new Error(`expected title "mtest smoke", got "${title}"`);
  await page.click("#cta");
  const status = await page.locator("#status").textContent();
  if (status !== "clicked") throw new Error(`expected status "clicked", got "${status}"`);
  return `→ title ✓, click ✓`;
});

await browser?.close();

// ─── Phase 1 ───────────────────────────────────────────────────────────────

await check("discover against tiny-site fixture writes inventory.json", async () => {
  const fixtureDir = resolve(repoRoot, "scripts/fixtures/tiny-site");
  const projectName = "_verify";
  const projDir = resolve(repoRoot, "projects", projectName);

  rmSync(projDir, { recursive: true, force: true });
  mkdirSync(projDir, { recursive: true });

  const server = createServer((req, res) => {
    let path = req.url === "/" ? "/index.html" : req.url;
    if (!path.endsWith(".html")) path += ".html";
    const file = join(fixtureDir, path);
    if (!existsSync(file)) {
      res.statusCode = 404;
      res.end();
      return;
    }
    res.setHeader("content-type", "text/html");
    res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;

  writeFileSync(
    join(projDir, "config.yaml"),
    `name: ${projectName}\ntestDir: tests\nauth:\n  type: none\nweb:\n  baseUrl: http://127.0.0.1:${port}\n  startPaths: ['/']\n  excludePaths: []\n`
  );

  try {
    const { discoverCommand } = await import(
      "../packages/cli/dist/commands/discover.js"
    );
    // Silence the command's own pretty-printing during the check.
    const origWrite = process.stdout.write.bind(process.stdout);
    const origLog = console.log;
    process.stdout.write = () => true;
    console.log = () => {};
    try {
      await discoverCommand(projectName);
    } finally {
      process.stdout.write = origWrite;
      console.log = origLog;
    }

    const invPath = join(projDir, "inventory.json");
    if (!existsSync(invPath)) throw new Error("inventory.json was not written");
    const inv = JSON.parse(readFileSync(invPath, "utf8"));
    if (inv.project !== projectName) throw new Error(`project mismatch: ${inv.project}`);
    if (!Array.isArray(inv.items) || inv.items.length === 0)
      throw new Error("inventory.items is empty");

    const kinds = new Set(inv.items.map((i) => i.kind));
    for (const required of ["button", "link", "form", "input", "select", "textarea"]) {
      if (!kinds.has(required))
        throw new Error(`missing kind="${required}" in inventory (got: ${[...kinds].join(",")})`);
    }
    const idShape = /^web:[a-z]+:[0-9a-f]{10}$/;
    const badId = inv.items.find((i) => !idShape.test(i.id));
    if (badId) throw new Error(`item has malformed id: ${badId.id}`);

    const externalCrawled = inv.items.some(
      (i) => i.url && i.url.includes("external.example.com")
    );
    if (externalCrawled) throw new Error("crawler followed an external host");

    return `→ ${inv.items.length} items, all kinds present`;
  } finally {
    server.close();
    rmSync(projDir, { recursive: true, force: true });
  }
});

// ─── Phase 2 ───────────────────────────────────────────────────────────────

await check("generate (dry-run) writes specs + manifest, second run is a no-op", async () => {
  const fixtureDir = resolve(repoRoot, "scripts/fixtures/tiny-site");
  const projectName = "_verify";
  const projDir = resolve(repoRoot, "projects", projectName);

  rmSync(projDir, { recursive: true, force: true });
  mkdirSync(projDir, { recursive: true });

  const server = createServer((req, res) => {
    let path = req.url === "/" ? "/index.html" : req.url;
    if (!path.endsWith(".html")) path += ".html";
    const file = join(fixtureDir, path);
    if (!existsSync(file)) {
      res.statusCode = 404;
      res.end();
      return;
    }
    res.setHeader("content-type", "text/html");
    res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;

  writeFileSync(
    join(projDir, "config.yaml"),
    `name: ${projectName}\ntestDir: tests\nauth:\n  type: none\nweb:\n  baseUrl: http://127.0.0.1:${port}\n  startPaths: ['/']\n  excludePaths: []\n`
  );

  // Force dry-run for the duration of this check so we never hit the API.
  const priorDryRun = process.env.MTEST_GENERATE_DRY_RUN;
  process.env.MTEST_GENERATE_DRY_RUN = "1";

  try {
    const { discoverCommand } = await import("../packages/cli/dist/commands/discover.js");
    const { generateCommand } = await import("../packages/cli/dist/commands/generate.js");

    const origWrite = process.stdout.write.bind(process.stdout);
    const origLog = console.log;
    process.stdout.write = () => true;
    console.log = () => {};
    try {
      await discoverCommand(projectName);
      await generateCommand(projectName);
    } finally {
      process.stdout.write = origWrite;
      console.log = origLog;
    }

    const generatedDir = join(projDir, "tests", "generated");
    if (!existsSync(generatedDir)) throw new Error("tests/generated/ was not created");
    const specs = readdirSync(generatedDir).filter((f) => f.endsWith(".spec.ts"));
    if (specs.length === 0) throw new Error("no .spec.ts files were written");

    const manifestPath = join(projDir, ".mtest", "manifest.json");
    if (!existsSync(manifestPath)) throw new Error("manifest.json was not written");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    const entryCount = Object.keys(manifest.entries).length;
    if (entryCount !== specs.length) {
      throw new Error(`manifest entry count (${entryCount}) != spec file count (${specs.length})`);
    }
    if (manifest.promptVersion !== "2026.05.04-v1") {
      throw new Error(`manifest.promptVersion=${manifest.promptVersion} (expected 2026.05.04-v1)`);
    }

    // Idempotency: second run must produce zero new specs.
    const mtimesBefore = specs.map((f) =>
      readFileSync(join(generatedDir, f), "utf8")
    );
    process.stdout.write = () => true;
    console.log = () => {};
    try {
      await generateCommand(projectName);
    } finally {
      process.stdout.write = origWrite;
      console.log = origLog;
    }
    const mtimesAfter = specs.map((f) =>
      readFileSync(join(generatedDir, f), "utf8")
    );
    if (JSON.stringify(mtimesBefore) !== JSON.stringify(mtimesAfter)) {
      throw new Error("second generate run modified spec files (cache miss)");
    }

    return `→ ${specs.length} specs, manifest persisted, idempotent re-run`;
  } finally {
    server.close();
    if (priorDryRun === undefined) delete process.env.MTEST_GENERATE_DRY_RUN;
    else process.env.MTEST_GENERATE_DRY_RUN = priorDryRun;
    rmSync(projDir, { recursive: true, force: true });
  }
});

// ─── Phase 3 ───────────────────────────────────────────────────────────────

await check("report writes coverage matrix.json + dashboard html", async () => {
  const fixtureDir = resolve(repoRoot, "scripts/fixtures/tiny-site");
  const projectName = "_verify";
  const projDir = resolve(repoRoot, "projects", projectName);

  rmSync(projDir, { recursive: true, force: true });
  mkdirSync(projDir, { recursive: true });

  const server = createServer((req, res) => {
    let path = req.url === "/" ? "/index.html" : req.url;
    if (!path.endsWith(".html")) path += ".html";
    const file = join(fixtureDir, path);
    if (!existsSync(file)) {
      res.statusCode = 404;
      res.end();
      return;
    }
    res.setHeader("content-type", "text/html");
    res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;

  writeFileSync(
    join(projDir, "config.yaml"),
    `name: ${projectName}\ntestDir: tests\nauth:\n  type: none\nweb:\n  baseUrl: http://127.0.0.1:${port}\n  startPaths: ['/']\n  excludePaths: []\n`
  );

  const priorDryRun = process.env.MTEST_GENERATE_DRY_RUN;
  process.env.MTEST_GENERATE_DRY_RUN = "1";
  try {
    const { discoverCommand } = await import("../packages/cli/dist/commands/discover.js");
    const { generateCommand } = await import("../packages/cli/dist/commands/generate.js");
    const { reportCommand } = await import("../packages/cli/dist/commands/report.js");

    const origWrite = process.stdout.write.bind(process.stdout);
    const origLog = console.log;
    process.stdout.write = () => true;
    console.log = () => {};
    try {
      await discoverCommand(projectName);
      await generateCommand(projectName);

      // Drop a synthetic Playwright JSON report under the project so the
      // matrix can compute live "passing" cells without running Playwright.
      const synthReport = {
        suites: [
          {
            specs: [
              {
                file: "tests/generated/web-index.spec.ts",
                tests: [{ results: [{ status: "passed" }] }],
              },
              {
                file: "tests/generated/web-about.html.spec.ts",
                tests: [{ results: [{ status: "passed" }] }],
              },
              {
                file: "tests/generated/web-form.html.spec.ts",
                tests: [
                  { results: [{ status: "passed" }] },
                  { results: [{ status: "failed" }] },
                ],
              },
            ],
          },
        ],
      };
      mkdirSync(join(projDir, "playwright-report"), { recursive: true });
      writeFileSync(
        join(projDir, "playwright-report", "results.json"),
        JSON.stringify(synthReport)
      );

      await reportCommand(projectName);
    } finally {
      process.stdout.write = origWrite;
      console.log = origLog;
    }

    const matrixPath = join(projDir, "coverage", "matrix.json");
    const htmlPath = join(projDir, "coverage", "index.html");
    if (!existsSync(matrixPath)) throw new Error("coverage/matrix.json was not written");
    if (!existsSync(htmlPath)) throw new Error("coverage/index.html was not written");

    const matrix = JSON.parse(readFileSync(matrixPath, "utf8"));
    if (matrix.totalCells === 0) throw new Error("matrix has no cells");
    // With the synthetic report, web-index + web-about pass, web-form is flaky.
    if (matrix.byStatus.passing === 0)
      throw new Error("expected ≥1 passing cell (synthetic report had 2 fully-passing groups)");
    if (matrix.byStatus.flaky === 0)
      throw new Error("expected ≥1 flaky cell (synthetic report had a 1-pass+1-fail group)");

    const html = readFileSync(htmlPath, "utf8");
    if (!html.startsWith("<!doctype html>")) throw new Error("dashboard html doesn't look like html");
    if (!html.includes(matrix.project))
      throw new Error("dashboard html doesn't mention the project name");

    return `→ ${matrix.totalCells} cells, ${matrix.byStatus.passing}p/${matrix.byStatus.flaky}f, html ok`;
  } finally {
    server.close();
    if (priorDryRun === undefined) delete process.env.MTEST_GENERATE_DRY_RUN;
    else process.env.MTEST_GENERATE_DRY_RUN = priorDryRun;
    rmSync(projDir, { recursive: true, force: true });
  }
});

// ─── Phase 4 ───────────────────────────────────────────────────────────────

await check("api contract runner enforces declared status codes", async () => {
  const { runApiSuite } = await import("../packages/adapter-api/dist/index.js");
  const server = createServer((req, res) => {
    if (req.url === "/users" && req.method === "GET") {
      res.statusCode = 200;
      res.end();
    } else if (req.url === "/users" && req.method === "POST") {
      res.statusCode = 400;
      res.end();
    } else if (req.url === "/health") {
      res.statusCode = 200;
      res.end();
    } else if (req.url === "/missing") {
      res.statusCode = 404;
      res.end();
    } else {
      res.statusCode = 500;
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;

  try {
    const inventory = {
      project: "p",
      generatedAt: "x",
      items: [
        {
          id: "a1",
          layer: "api",
          kind: "route",
          method: "GET",
          url: `${base}/users`,
          metadata: { statusCodes: ["200", "401"] },
        },
        {
          id: "a2",
          layer: "api",
          kind: "route",
          method: "POST",
          url: `${base}/users`,
          metadata: { statusCodes: ["201", "400"] },
        },
        {
          id: "a3",
          layer: "api",
          kind: "route",
          method: "GET",
          url: `${base}/health`,
          metadata: { statusCodes: ["200"] },
        },
        {
          id: "a4",
          layer: "api",
          kind: "route",
          method: "GET",
          url: `${base}/missing`,
          metadata: { statusCodes: ["200"] },
        },
        {
          id: "a5",
          layer: "api",
          kind: "route",
          method: "GET",
          url: `${base}/users/{id}`,
          metadata: { statusCodes: ["200"] },
        },
      ],
    };
    const result = await runApiSuite(inventory);
    if (result.passed !== 3) throw new Error(`expected 3 passed, got ${result.passed}`);
    if (result.failed !== 1) throw new Error(`expected 1 failed, got ${result.failed}`);
    if (result.skipped !== 1) throw new Error(`expected 1 skipped, got ${result.skipped}`);
    if (result.failures[0]?.actual !== 404)
      throw new Error(`expected /missing to fail with 404, got ${result.failures[0]?.actual}`);
    return `→ 3p / 1f / 1s, contract-violation correctly flagged`;
  } finally {
    server.close();
  }
});

await check("self-heal + triage modules return well-formed dry-run stubs", async () => {
  const priorDryRun = process.env.MTEST_GENERATE_DRY_RUN;
  process.env.MTEST_GENERATE_DRY_RUN = "1";
  try {
    const { proposeSelectorFix, triageFailure } = await import(
      "../packages/generator/dist/index.js"
    );
    const fix = await proposeSelectorFix({
      failingSelector: "#old",
      pageHtml: '<button data-testid="x">Hi</button>',
      kind: "button",
    });
    if (!fix.dryRun) throw new Error("expected dryRun=true");
    if (typeof fix.selector !== "string" || fix.selector.length === 0)
      throw new Error("missing selector in fix output");

    const triage = await triageFailure({
      testName: "demo test",
      stack: "TimeoutError: locator.click",
    });
    if (!triage.dryRun) throw new Error("expected dryRun=true");
    if (typeof triage.summary !== "string" || triage.summary.length === 0)
      throw new Error("missing summary in triage output");
    if (
      !["selector-drift", "network", "assertion", "timeout", "unknown"].includes(
        triage.category
      )
    )
      throw new Error(`unexpected category: ${triage.category}`);
    return `→ both stubs well-formed (selector=${fix.selector.slice(0, 30)}…, category=${triage.category})`;
  } finally {
    if (priorDryRun === undefined) delete process.env.MTEST_GENERATE_DRY_RUN;
    else process.env.MTEST_GENERATE_DRY_RUN = priorDryRun;
  }
});

await check("failure-bundle reporter writes manifest + prompt + console", async () => {
  const { default: FailureBundleReporter } = await import(
    "../packages/adapter-web/dist/failure-reporter.js"
  );
  const outDir = resolve(repoRoot, "_verify_failure_bundles");
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const priorOut = process.env.MTEST_FAILURE_BUNDLE_DIR;
  const priorProj = process.env.MTEST_PROJECT;
  process.env.MTEST_FAILURE_BUNDLE_DIR = outDir;
  process.env.MTEST_PROJECT = "_verify";

  try {
    const reporter = new FailureBundleReporter();
    reporter.onBegin({}, {});
    reporter.onTestEnd(
      {
        id: "tid",
        title: "demo failing test",
        titlePath: () => ["Suite", "demo failing test"],
        location: { file: "tests/demo.spec.ts", line: 12 },
      },
      {
        status: "failed",
        duration: 100,
        retry: 0,
        error: { message: "Timeout 5000ms exceeded.", stack: "TimeoutError: ...\n    at locator.click" },
        stdout: ["log line\n"],
        stderr: [],
      }
    );
    reporter.onEnd({});

    const bundles = readdirSync(outDir);
    if (bundles.length !== 1) throw new Error(`expected 1 bundle, got ${bundles.length}`);
    const bundleDir = resolve(outDir, bundles[0]);
    const files = readdirSync(bundleDir).sort();
    for (const required of ["console.log", "error.txt", "manifest.json", "prompt.md"]) {
      if (!files.includes(required)) throw new Error(`missing ${required} in bundle`);
    }
    const manifest = JSON.parse(readFileSync(resolve(bundleDir, "manifest.json"), "utf8"));
    if (manifest.testTitle !== "demo failing test") throw new Error("testTitle wrong");
    const prompt = readFileSync(resolve(bundleDir, "prompt.md"), "utf8");
    if (!prompt.includes("## Constraints"))
      throw new Error("prompt.md missing Constraints section");
    return `→ bundle ${bundles[0].slice(-30)} with all 4 expected files`;
  } finally {
    if (priorOut === undefined) delete process.env.MTEST_FAILURE_BUNDLE_DIR;
    else process.env.MTEST_FAILURE_BUNDLE_DIR = priorOut;
    if (priorProj === undefined) delete process.env.MTEST_PROJECT;
    else process.env.MTEST_PROJECT = priorProj;
    rmSync(outDir, { recursive: true, force: true });
  }
});

await check("mcp server registers all four expected tools", async () => {
  const { createServer, TOOL_NAMES } = await import(
    "../packages/mcp-server/dist/index.js"
  );
  if (TOOL_NAMES.length !== 4) throw new Error(`expected 4 tools, got ${TOOL_NAMES.length}`);
  const server = createServer();
  if (server.constructor.name !== "Server") throw new Error("createServer didn't return Server");
  const expected = ["replay_failure", "run_test", "get_coverage", "propose_fix"];
  for (const t of expected) {
    if (!TOOL_NAMES.includes(t)) throw new Error(`missing tool: ${t}`);
  }
  return `→ ${TOOL_NAMES.join(", ")}`;
});

await check("github actions workflow file exists and looks valid", async () => {
  const path = resolve(repoRoot, ".github/workflows/mtest.yml");
  if (!existsSync(path)) throw new Error("mtest.yml missing");
  const text = readFileSync(path, "utf8");
  for (const required of ["name: mtest", "verify:", "pipeline:", "actions/checkout@v4", "MTEST_GENERATE_DRY_RUN"]) {
    if (!text.includes(required)) throw new Error(`workflow missing "${required}"`);
  }
  return `→ ${text.split("\n").length} lines, both jobs declared`;
});

await check("maestro emitter produces flow yaml grouped by screen", async () => {
  const { emitMaestroFlows } = await import("../packages/adapter-mobile/dist/index.js");
  const config = {
    name: "p",
    testDir: "tests",
    auth: { type: "none" },
    generation: { model: "m", includeCategories: [] },
    agenticLoop: { enabled: false, mode: "semi-auto", maxIterations: 5, writableGlobs: [] },
    mobile: { platform: "ios", bundleId: "com.example.demo" },
  };
  const items = [
    { id: "m1", layer: "mobile", kind: "button", metadata: { screen: "login", accessibleName: "Sign In" } },
    { id: "m2", layer: "mobile", kind: "button", metadata: { screen: "login", testId: "forgot" } },
    { id: "m3", layer: "mobile", kind: "button", metadata: { screen: "home", accessibleName: "Profile" } },
  ];
  const flows = emitMaestroFlows(config, items);
  if (flows.length !== 2) throw new Error(`expected 2 flows, got ${flows.length}`);
  const login = flows.find((f) => f.filename === "login.flow.yaml");
  if (!login) throw new Error("login.flow.yaml not emitted");
  if (!login.yaml.includes("appId: com.example.demo"))
    throw new Error("flow yaml missing appId");
  if (!login.yaml.includes("Sign In") || !login.yaml.includes("forgot"))
    throw new Error("flow yaml missing tap targets");
  return `→ 2 flows, ${flows[0].itemIds.length + flows[1].itemIds.length} items mapped`;
});

// ─── Phase 7 ───────────────────────────────────────────────────────────────

await check("dronacharya placeholder config loads + mtest init produces valid output", async () => {
  // 1. The committed dronacharya config should load cleanly through Zod.
  const dronacharyaConfig = loadProjectConfig("dronacharya", repoRoot);
  if (dronacharyaConfig.name !== "dronacharya")
    throw new Error("dronacharya config name mismatch");
  if (!dronacharyaConfig.web?.baseUrl)
    throw new Error("dronacharya config missing web.baseUrl");

  // 2. Round-trip mtest init: scaffold a temp project, load its config, clean up.
  const tmpProject = "_verify_init";
  const tmpDir = resolve(repoRoot, "projects", tmpProject);
  rmSync(tmpDir, { recursive: true, force: true });
  try {
    const { initCommand } = await import("../packages/cli/dist/commands/init.js");
    const origWrite = process.stdout.write.bind(process.stdout);
    const origLog = console.log;
    process.stdout.write = () => true;
    console.log = () => {};
    try {
      await initCommand(tmpProject, { webUrl: "https://example.com" });
    } finally {
      process.stdout.write = origWrite;
      console.log = origLog;
    }
    const fresh = loadProjectConfig(tmpProject, repoRoot);
    if (fresh.name !== tmpProject) throw new Error("init config name mismatch");
    if (!fresh.web?.baseUrl) throw new Error("init config missing web.baseUrl");
    if (fresh.generation.model !== "claude-sonnet-4-6")
      throw new Error("init config missing generation.model default");
    return `→ dronacharya + ${tmpProject} both load + validate cleanly`;
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

const passed = checks.filter((c) => c.ok).length;
const failed = checks.length - passed;

console.log("");
if (failed === 0) {
  console.log(
    green(
      `✓ all ${passed} checks passed — every phase (0-7) is wired up.`
    )
  );
  process.exit(0);
} else {
  console.log(red(`✗ ${failed} of ${checks.length} checks failed.`));
  process.exit(1);
}
