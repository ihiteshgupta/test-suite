import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import kleur from "kleur";
import {
  findRepoRoot,
  loadProjectConfig,
  projectDir,
  type DiscoveryInventory,
} from "@mtest/core";
import { readManifest } from "@mtest/generator";
import {
  computeCoverage,
  renderDashboard,
  type PlaywrightJsonReport,
} from "@mtest/coverage";

/**
 * Build the coverage matrix from the project's current inventory + manifest
 * + (optional) Playwright JSON report, then write:
 *   - projects/<name>/coverage/matrix.json   (machine-readable)
 *   - projects/<name>/coverage/index.html    (human-readable dashboard)
 *
 * Pre-flight: inventory.json must exist. Manifest is optional (a project
 * with discovery but no generation will produce an "all uncovered" matrix —
 * that's a useful state to surface, not an error).
 */
export async function reportCommand(project: string): Promise<void> {
  const repoRoot = findRepoRoot();
  const config = loadProjectConfig(project, repoRoot);

  const projDir = projectDir(project, repoRoot);
  const inventoryPath = resolve(projDir, "inventory.json");
  if (!existsSync(inventoryPath)) {
    throw new Error(
      `No inventory.json for "${project}". Run \`mtest discover ${project}\` first.`
    );
  }

  const inventory = JSON.parse(readFileSync(inventoryPath, "utf8")) as DiscoveryInventory;
  const manifest = readManifest(repoRoot, project, "");

  // Optional Playwright JSON report. Looks for these in priority order:
  //   1. projects/<name>/playwright-report/results.json
  //   2. projects/<name>/test-results/results.json
  let playwrightReport: PlaywrightJsonReport | undefined;
  for (const candidate of [
    resolve(projDir, "playwright-report", "results.json"),
    resolve(projDir, "test-results", "results.json"),
  ]) {
    if (existsSync(candidate)) {
      try {
        playwrightReport = JSON.parse(readFileSync(candidate, "utf8"));
        break;
      } catch {
        // ignore parse errors — fall through to the next candidate
      }
    }
  }

  const matrix = computeCoverage({
    inventory,
    manifest,
    categories: config.generation.includeCategories,
    playwrightReport,
  });

  const outDir = resolve(projDir, "coverage");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(outDir, "matrix.json"), JSON.stringify(matrix, null, 2), "utf8");
  writeFileSync(resolve(outDir, "index.html"), renderDashboard(matrix), "utf8");

  const total = matrix.totalCells;
  const covered = matrix.byStatus.passing + matrix.byStatus.flaky + matrix.byStatus.failing;
  const pct = total === 0 ? 0 : Math.round((covered / total) * 100);

  console.log(
    kleur.bold().cyan(`▶ Coverage report for ${project}`) +
      kleur.dim(` (${pct}% covered, ${total} cells)`)
  );
  console.log(
    kleur.dim(
      `  passing=${matrix.byStatus.passing} failing=${matrix.byStatus.failing} flaky=${matrix.byStatus.flaky} stale=${matrix.byStatus.stale} uncovered=${matrix.byStatus.uncovered}`
    )
  );
  if (!playwrightReport) {
    console.log(
      kleur.yellow("  ! ") +
        kleur.dim("No Playwright JSON report found — coverage shows manifest-only state. Run `mtest run` after `mtest generate` for live cell colors.")
    );
  }
  console.log(kleur.dim(`  → ${resolve(outDir, "index.html")}`));
}
