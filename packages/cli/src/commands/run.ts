import kleur from "kleur";
import { findRepoRoot, loadProjectConfig } from "@mtest/core";
import { runWebSuite } from "@mtest/adapter-web";

interface RunOptions {
  layer: "web" | "mobile" | "api";
}

export async function runCommand(
  project: string,
  opts: RunOptions
): Promise<void> {
  const repoRoot = findRepoRoot();
  const config = loadProjectConfig(project, repoRoot);

  console.log(
    kleur.bold().cyan(`▶ Running ${project}`) +
      kleur.dim(` (layer=${opts.layer})`)
  );

  if (opts.layer === "web") {
    if (!config.web) {
      throw new Error(
        `Project "${project}" has no web target configured in config.yaml`
      );
    }
    const result = await runWebSuite(project, config, repoRoot);
    if (result.failed > 0) {
      console.log(kleur.red(`✗ ${result.failed} failure(s) in ${result.durationMs}ms`));
      process.exit(1);
    } else {
      console.log(
        kleur.green(`✓ all green`) +
          kleur.dim(` in ${result.durationMs}ms`)
      );
    }
    return;
  }

  if (opts.layer === "mobile") {
    console.log(
      kleur.yellow("! ") +
        "mobile runner ships in Phase 4. Use --layer web for now."
    );
    return;
  }

  if (opts.layer === "api") {
    console.log(
      kleur.yellow("! ") +
        "api runner ships in Phase 4. Use --layer web for now."
    );
    return;
  }
}
