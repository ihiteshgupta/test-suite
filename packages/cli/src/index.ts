import { Command } from "commander";
import kleur from "kleur";
import { initCommand } from "./commands/init.js";
import { runCommand } from "./commands/run.js";
import { discoverCommand } from "./commands/discover.js";
import { generateCommand } from "./commands/generate.js";
import { reportCommand } from "./commands/report.js";
import { fixFailureCommand } from "./commands/fix-failure.js";

const program = new Command();

program
  .name("mtest")
  .description(
    "AI-native E2E testing — discover, generate, run, fix.\n" +
      "Phase 0: scaffold + run. discover/generate/report come in later phases."
  )
  .version("0.1.0");

program
  .command("init <project>")
  .description("Scaffold a new project config (config.yaml + tests/ folder)")
  .option("--web-url <url>", "Web base URL")
  .option("--api-url <url>", "API base URL")
  .action(initCommand);

program
  .command("discover <project>")
  .description("Crawl UI + parse APIs to build inventory.json (Phase 1)")
  .action(discoverCommand);

program
  .command("generate <project>")
  .description("Generate tests from inventory using Claude (Phase 2)")
  .action(generateCommand);

program
  .command("run <project>")
  .description("Run the project's test suite")
  .option("--layer <layer>", "Filter to one layer: web|mobile|api", "web")
  .action(runCommand);

program
  .command("report <project>")
  .description("Open the coverage matrix dashboard (Phase 3)")
  .action(reportCommand);

program
  .command("fix-failure <project> <bundle-id>")
  .description("Feed a failure bundle to Claude Code (`claude -p`) for autofix (Phase 6)")
  .action(fixFailureCommand);

program.parseAsync(process.argv).catch((err) => {
  console.error(kleur.red("✗ ") + (err instanceof Error ? err.message : String(err)));
  process.exit(1);
});
