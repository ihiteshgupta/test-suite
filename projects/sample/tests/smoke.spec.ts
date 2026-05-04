import { test, expect } from "@playwright/test";

/**
 * Phase 0 hermetic smoke test.
 * Confirms: monorepo wiring, Playwright install, mtest runner, project config loader.
 *
 * Uses an inline data: URL so it runs anywhere with zero network dependency.
 * Phase 2 replaces this with Claude-generated specs against the real project under test.
 */

const FIXTURE = `data:text/html,<!doctype html>
<html><head><title>mtest smoke</title></head>
<body>
  <h1>margadeshaka-test is wired up</h1>
  <button id="cta">Click me</button>
  <div id="status">idle</div>
  <script>
    document.getElementById('cta').addEventListener('click', () => {
      document.getElementById('status').textContent = 'clicked';
    });
  </script>
</body></html>`;

test("page loads and title is correct", async ({ page }) => {
  await page.goto(FIXTURE);
  await expect(page).toHaveTitle("mtest smoke");
});

test("heading is visible", async ({ page }) => {
  await page.goto(FIXTURE);
  await expect(
    page.getByRole("heading", { name: "margadeshaka-test is wired up" })
  ).toBeVisible();
});

test("button click updates status", async ({ page }) => {
  await page.goto(FIXTURE);
  await expect(page.locator("#status")).toHaveText("idle");
  await page.locator("#cta").click();
  await expect(page.locator("#status")).toHaveText("clicked");
});
