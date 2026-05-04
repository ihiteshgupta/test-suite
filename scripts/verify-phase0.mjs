#!/usr/bin/env node
/**
 * Phase 0 self-check.
 *
 * Verifies the full integration without invoking the Playwright test runner
 * (which can hang in some sandboxed Linux containers due to worker IPC quirks).
 * Exercises:
 *   1. Repo-root resolution
 *   2. config.yaml schema parsing
 *   3. Playwright Chromium launch
 *   4. A real assertion against an inline data: URL fixture
 *
 * Usage: node scripts/verify-phase0.mjs
 */
import { findRepoRoot, loadProjectConfig } from "@mtest/core";
import { chromium } from "playwright";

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

console.log(cyan("\nmtest Phase 0 self-check\n"));

let repoRoot;
let config;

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

const passed = checks.filter((c) => c.ok).length;
const failed = checks.length - passed;

console.log("");
if (failed === 0) {
  console.log(green(`✓ all ${passed} checks passed — Phase 0 wiring is good.`));
  process.exit(0);
} else {
  console.log(red(`✗ ${failed} of ${checks.length} checks failed.`));
  process.exit(1);
}
