import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import kleur from "kleur";
import { stringify as stringifyYaml } from "yaml";
import { findRepoRoot, projectDir } from "@mtest/core";

interface InitOptions {
  webUrl?: string;
  apiUrl?: string;
}

export async function initCommand(
  project: string,
  opts: InitOptions
): Promise<void> {
  const repoRoot = findRepoRoot();
  const dir = projectDir(project, repoRoot);

  if (existsSync(dir)) {
    throw new Error(`Project "${project}" already exists at ${dir}`);
  }

  mkdirSync(dir, { recursive: true });
  mkdirSync(resolve(dir, "tests"), { recursive: true });

  const config: Record<string, unknown> = {
    name: project,
    description: `Auto-generated config for ${project}`,
    testDir: "tests",
    auth: { type: "none" },
    generation: {
      includeCategories: ["happy-path", "validation", "auth", "network"],
    },
    agenticLoop: {
      enabled: false,
      mode: "semi-auto",
      maxIterations: 5,
      writableGlobs: ["src/**"],
    },
  };

  if (opts.webUrl) {
    config.web = {
      baseUrl: opts.webUrl,
      startPaths: ["/"],
      excludePaths: [],
      viewports: [{ name: "desktop", width: 1280, height: 720 }],
    };
  }
  if (opts.apiUrl) {
    config.api = { baseUrl: opts.apiUrl };
  }

  writeFileSync(
    resolve(dir, "config.yaml"),
    stringifyYaml(config),
    "utf8"
  );

  // Sample placeholder test
  writeFileSync(
    resolve(dir, "tests", "smoke.spec.ts"),
    `import { test, expect } from '@playwright/test';

test('placeholder smoke — replace me with mtest generate', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/.*/);
});
`,
    "utf8"
  );

  console.log(kleur.green("✓ ") + `Created project "${project}" at ${dir}`);
  console.log(kleur.dim("  next: edit config.yaml, then `mtest run " + project + "`"));
}
