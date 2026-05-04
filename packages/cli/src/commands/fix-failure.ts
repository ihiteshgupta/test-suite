import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import kleur from "kleur";
import { findRepoRoot, projectDir } from "@mtest/core";

interface FixFailureOptions {
  /** Override the claude binary path (default: "claude" on PATH). */
  claudeBin?: string;
}

/**
 * Phase 6 — feed a failure-bundle's prompt.md to Claude Code headlessly.
 *
 * Reads the bundle's prompt.md, then runs:
 *
 *   claude -p "$(cat prompt.md)"
 *
 * The `-p` flag puts Claude Code in non-interactive headless mode (single
 * turn, prints output, exits). Claude Code is expected to use its own
 * tools (Edit/Bash/etc.) to fix the source and open a PR per the prompt's
 * instructions.
 *
 * MTEST_FIX_DRY_RUN=1 skips the shellout entirely — useful for the verify
 * script and CI smoke tests that don't have `claude` on PATH.
 */
export async function fixFailureCommand(
  project: string,
  bundleId: string,
  opts: FixFailureOptions = {}
): Promise<void> {
  const repoRoot = findRepoRoot();
  const bundleDir = resolve(projectDir(project, repoRoot), "failure-bundles", bundleId);
  const promptPath = resolve(bundleDir, "prompt.md");

  if (!existsSync(promptPath)) {
    throw new Error(
      `No prompt.md found at ${promptPath}. Did you run \`mtest run\` after a failure?`
    );
  }
  const prompt = readFileSync(promptPath, "utf8");

  console.log(
    kleur.bold().cyan(`▶ Fix failure ${bundleId}`) +
      kleur.dim(` (project=${project})`)
  );

  if (process.env.MTEST_FIX_DRY_RUN === "1") {
    console.log(kleur.yellow("  ! ") + kleur.dim("MTEST_FIX_DRY_RUN=1 — skipping `claude -p` shellout."));
    console.log(kleur.dim(`  Would invoke: ${opts.claudeBin ?? "claude"} -p < ${promptPath}`));
    console.log(kleur.dim(`  Prompt size: ${prompt.length} chars`));
    return;
  }

  const claudeBin = opts.claudeBin ?? "claude";
  const exitCode = await new Promise<number>((res, rej) => {
    const child = spawn(claudeBin, ["-p", prompt], {
      cwd: repoRoot,
      stdio: "inherit",
      env: process.env,
    });
    child.on("error", rej);
    child.on("exit", (code) => res(code ?? 1));
  });

  if (exitCode === 0) {
    console.log(kleur.green(`✓ claude -p exited cleanly`));
  } else {
    console.log(kleur.red(`✗ claude -p exited with code ${exitCode}`));
    process.exit(exitCode);
  }
}
