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
      model: "claude-sonnet-4-6",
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

  console.log(kleur.green("✓ ") + kleur.bold(`Created project "${project}"`) + kleur.dim(` at ${dir}`));
  console.log("");
  console.log(kleur.bold("Next steps:"));
  if (!opts.webUrl) {
    console.log(
      kleur.yellow("  1. ") +
        `Set ${kleur.cyan("web.baseUrl")} in ${kleur.dim(`projects/${project}/config.yaml`)} (or re-run with --web-url)`
    );
  }
  console.log(
    kleur.yellow(`  ${opts.webUrl ? "1" : "2"}. `) +
      kleur.cyan(`mtest discover ${project}`) +
      kleur.dim("   # crawl the UI + API → inventory.json")
  );
  console.log(
    kleur.yellow(`  ${opts.webUrl ? "2" : "3"}. `) +
      `${kleur.dim("export ANTHROPIC_API_KEY=...")} ${kleur.dim("&&")} ` +
      kleur.cyan(`mtest generate ${project}`) +
      kleur.dim("   # Claude → tests/generated/")
  );
  console.log(
    kleur.yellow(`  ${opts.webUrl ? "3" : "4"}. `) +
      kleur.cyan(`mtest run ${project}`) +
      kleur.dim("   # execute via Playwright")
  );
  console.log(
    kleur.yellow(`  ${opts.webUrl ? "4" : "5"}. `) +
      kleur.cyan(`mtest report ${project}`) +
      kleur.dim("   # coverage matrix → coverage/index.html")
  );
}
