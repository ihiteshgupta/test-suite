import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type {
  Reporter,
  TestCase,
  TestResult,
  FullConfig,
  Suite,
  FullResult,
} from "@playwright/test/reporter";

/**
 * Phase 6 failure-bundle reporter.
 *
 * For every test that ends in a failed state, writes a structured bundle
 * under `<projectDir>/failure-bundles/<bundle-id>/`:
 *   - manifest.json: machine-readable metadata
 *   - prompt.md:     templated prompt ready to feed into `claude -p`
 *   - console.log:   stdout + stderr captured during the test
 *   - error.txt:     the raw error.message + stack
 *
 * The bundle ID is `<ISO-date-no-punct>-<test-id>`, sortable by time.
 *
 * Wired in via runner.ts's generated Playwright config — projects don't have
 * to opt in. Set MTEST_FAILURE_BUNDLE_DIR env var to override the output
 * location (default: cwd/failure-bundles, since Playwright runs with cwd =
 * project dir under our runner).
 */
export default class FailureBundleReporter implements Reporter {
  private outDir: string = "";
  private projectName: string = "";

  onBegin(_config: FullConfig, _suite: Suite): void {
    this.outDir = process.env.MTEST_FAILURE_BUNDLE_DIR ??
      resolve(process.cwd(), "failure-bundles");
    this.projectName = process.env.MTEST_PROJECT ?? "(unknown)";
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    if (result.status !== "failed" && result.status !== "timedOut") return;
    this.writeBundle(test, result);
  }

  onEnd(_result: FullResult): void | Promise<void> {
    // No final summary needed — we already wrote bundles in onTestEnd.
  }

  private writeBundle(test: TestCase, result: TestResult): void {
    const isoStamp = new Date().toISOString().replace(/[-:.]/g, "").slice(0, 15);
    const safeTitle = test.title.replace(/[^a-z0-9]+/gi, "-").slice(0, 40);
    const bundleId = `${isoStamp}-${safeTitle}`;
    const bundleDir = resolve(this.outDir, bundleId);
    mkdirSync(bundleDir, { recursive: true });

    const manifest = {
      bundleId,
      project: this.projectName,
      testId: test.id,
      testTitle: test.title,
      testPath: test.titlePath().join(" > "),
      sourceFile: test.location.file,
      sourceLine: test.location.line,
      status: result.status,
      durationMs: result.duration,
      retry: result.retry,
      errorMessage: result.error?.message,
      generatedAt: new Date().toISOString(),
    };
    writeFileSync(
      resolve(bundleDir, "manifest.json"),
      JSON.stringify(manifest, null, 2),
      "utf8"
    );

    writeFileSync(
      resolve(bundleDir, "error.txt"),
      `${result.error?.message ?? "(no error message)"}\n\n${result.error?.stack ?? "(no stack)"}\n`,
      "utf8"
    );

    const consoleLog = (result.stdout ?? [])
      .map((c) => (typeof c === "string" ? c : c.toString("utf8")))
      .concat(
        (result.stderr ?? []).map((c) =>
          typeof c === "string" ? c : c.toString("utf8")
        )
      )
      .join("");
    writeFileSync(resolve(bundleDir, "console.log"), consoleLog, "utf8");

    writeFileSync(
      resolve(bundleDir, "prompt.md"),
      buildPrompt(manifest, result),
      "utf8"
    );
  }
}

interface BundleManifest {
  bundleId: string;
  project: string;
  testTitle: string;
  testPath: string;
  sourceFile: string;
  sourceLine: number;
  status: string;
  errorMessage?: string;
}

function buildPrompt(manifest: BundleManifest, result: TestResult): string {
  return `# Test failure to fix

A Playwright test failed. Read the context below and propose a fix to the
PRODUCT source code (NOT the test file). Open a PR on a fix/${manifest.bundleId}
branch when done.

## Test
- **Project:** ${manifest.project}
- **Title:** ${manifest.testTitle}
- **Path:** ${manifest.testPath}
- **Source:** ${manifest.sourceFile}:${manifest.sourceLine}
- **Status:** ${manifest.status}

## Error

\`\`\`
${result.error?.message ?? "(no error message)"}
\`\`\`

## Stack

\`\`\`
${(result.error?.stack ?? "").slice(0, 4000)}
\`\`\`

## Constraints

- Don't modify the test file (\`${manifest.sourceFile}\`) unless you have
  evidence the test itself is wrong — and even then, surface that finding
  before changing it.
- Don't change DB schemas, deployment config, or shared infrastructure.
- Open the fix as a PR on branch \`fix/${manifest.bundleId}\`.
- After the fix, run the failing test and confirm it passes before
  marking the work done.

## Reproduction

Re-run only this test:

\`\`\`
node packages/cli/bin/mtest.js run ${manifest.project}
\`\`\`

(or via Playwright directly with --grep "${manifest.testTitle}")
`;
}
