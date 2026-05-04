import { existsSync } from "node:fs";
import { resolve } from "node:path";
import kleur from "kleur";
import { findRepoRoot, loadProjectConfig, projectDir } from "@mtest/core";
import { generateForProject, type GenerateProgressEvent } from "@mtest/generator";

/**
 * Generate Playwright .spec.ts files from inventory.json via Claude.
 *
 * Pre-flight checks (in order):
 *   1. Project config loads cleanly.
 *   2. inventory.json exists (else: hint to run `mtest discover` first).
 *   3. ANTHROPIC_API_KEY is set OR MTEST_GENERATE_DRY_RUN=1 (else: throw).
 *
 * Live per-group progress prints to stdout. Final summary includes counts
 * and (for live runs) cumulative token usage with cache-hit accounting.
 */
export async function generateCommand(project: string): Promise<void> {
  const repoRoot = findRepoRoot();
  const config = loadProjectConfig(project, repoRoot);

  const inventoryPath = resolve(projectDir(project, repoRoot), "inventory.json");
  if (!existsSync(inventoryPath)) {
    throw new Error(
      `No inventory.json for "${project}". Run \`mtest discover ${project}\` first.`
    );
  }

  const dryRun = process.env.MTEST_GENERATE_DRY_RUN === "1";
  if (!dryRun && !process.env.ANTHROPIC_API_KEY) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set. Either export it, or run with " +
        "MTEST_GENERATE_DRY_RUN=1 to skip the API call (useful for dry trials and CI)."
    );
  }

  console.log(
    kleur.bold().cyan(`▶ Generating tests for ${project}`) +
      kleur.dim(
        ` (model=${config.generation.model}, categories=${config.generation.includeCategories.join(",")}${dryRun ? ", DRY RUN" : ""})`
      )
  );

  const onProgress = (event: GenerateProgressEvent): void => {
    const tag = `[${event.label}]`;
    switch (event.type) {
      case "group-start":
        process.stdout.write(kleur.dim(`  … generating ${tag} (${event.itemCount} items)`));
        break;
      case "group-done": {
        const cacheRead = event.usage?.cacheReadInputTokens ?? 0;
        const cacheTag = cacheRead > 0 ? kleur.dim(` cache:${cacheRead}t`) : "";
        process.stdout.write(
          `\r  ${kleur.green("✓")} generated ${tag}${kleur.dim(` (${event.itemCount} items)`)}${cacheTag}\n`
        );
        break;
      }
      case "group-skip":
        process.stdout.write(
          `  ${kleur.dim("○ skipped  " + tag + ` (${event.itemCount} items, manifest cache)`)}\n`
        );
        break;
      case "group-error":
        process.stdout.write(
          `\r  ${kleur.red("✗")} failed    ${tag}: ${event.error?.message}\n`
        );
        break;
    }
  };

  const result = await generateForProject(config, repoRoot, { onProgress });

  console.log("");
  const total = result.generated + result.skipped + result.failed;
  if (result.failed > 0) {
    console.log(
      kleur.bold().yellow(
        `! Generated ${result.generated} / Skipped ${result.skipped} / ${kleur.red(`Failed ${result.failed}`)} of ${total}`
      )
    );
  } else {
    console.log(
      kleur.bold().green(`✓ Generated ${result.generated}`) +
        kleur.dim(` (${result.skipped} skipped via manifest cache, ${total} groups total)`)
    );
  }

  if (!result.dryRun && result.usage.inputTokens > 0) {
    const u = result.usage;
    console.log(
      kleur.dim(
        `  tokens: in=${u.inputTokens} out=${u.outputTokens} cached_read=${u.cacheReadInputTokens} cache_write=${u.cacheCreationInputTokens}`
      )
    );
  }

  if (result.failed > 0) {
    process.exit(1);
  }
}
