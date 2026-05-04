import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import kleur from "kleur";
import {
  findRepoRoot,
  loadProjectConfig,
  projectDir,
  type DiscoveryInventory,
  type DiscoveryInventoryItem,
} from "@mtest/core";
import { crawlWeb } from "@mtest/adapter-web";
import { discoverFromOpenApi, discoverFromRepo } from "@mtest/adapter-api";

/**
 * Crawl the project's UI + parse its API surface, then write
 * `projects/<name>/inventory.json` containing every discovered item.
 *
 * Failure mode: if any one source (web crawl, OpenAPI parse, repo scan)
 * throws, the error propagates with a non-zero exit so CI doesn't silently
 * publish a half-empty inventory.
 */
export async function discoverCommand(project: string): Promise<void> {
  const repoRoot = findRepoRoot();
  const config = loadProjectConfig(project, repoRoot);

  console.log(
    kleur.bold().cyan(`▶ Discovering ${project}`) +
      kleur.dim(
        ` (web=${!!config.web} api.openApi=${!!config.api?.openApiPath} api.repo=${!!config.api?.routesFromRepo})`
      )
  );

  const items: DiscoveryInventoryItem[] = [];
  const counts = { web: 0, apiOpenApi: 0, apiRepo: 0 };

  if (config.web) {
    process.stdout.write(kleur.dim("  … crawling web target"));
    const webItems = await crawlWeb(config);
    counts.web = webItems.length;
    items.push(...webItems);
    process.stdout.write(`\r  ${kleur.green("✓")} web crawl ${kleur.dim(`(${counts.web} items)`)}\n`);
  }

  if (config.api?.openApiPath) {
    process.stdout.write(kleur.dim("  … parsing OpenAPI spec"));
    const apiItems = await discoverFromOpenApi(config);
    counts.apiOpenApi = apiItems.length;
    items.push(...apiItems);
    process.stdout.write(`\r  ${kleur.green("✓")} openapi    ${kleur.dim(`(${counts.apiOpenApi} routes)`)}\n`);
  }

  if (config.api?.routesFromRepo) {
    process.stdout.write(kleur.dim("  … scanning repo routes"));
    const repoItems = await discoverFromRepo(config, repoRoot);
    counts.apiRepo = repoItems.length;
    items.push(...repoItems);
    process.stdout.write(`\r  ${kleur.green("✓")} repo scan  ${kleur.dim(`(${counts.apiRepo} routes)`)}\n`);
  }

  if (items.length === 0) {
    console.log(
      kleur.yellow("! ") +
        "Nothing was discovered. Configure web.baseUrl or api.openApiPath / api.routesFromRepo in config.yaml."
    );
    return;
  }

  const inventory: DiscoveryInventory = {
    project,
    generatedAt: new Date().toISOString(),
    items,
  };

  const outDir = projectDir(project, repoRoot);
  mkdirSync(outDir, { recursive: true });
  const outPath = resolve(outDir, "inventory.json");
  writeFileSync(outPath, JSON.stringify(inventory, null, 2), "utf8");

  const total = counts.web + counts.apiOpenApi + counts.apiRepo;
  console.log(
    kleur.bold().green(`✓ Discovered ${total} items`) +
      kleur.dim(
        ` (web=${counts.web}, api.openapi=${counts.apiOpenApi}, api.repo=${counts.apiRepo})`
      )
  );
  console.log(kleur.dim(`  → ${outPath}`));
}
