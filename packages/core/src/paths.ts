import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";

/**
 * Find the monorepo root by walking up looking for the root package.json
 * whose `name` is "margadeshaka-test". Robust against being called from
 * any depth (src, dist, scripts, sandbox mounts).
 */
export function findRepoRoot(startFrom?: string): string {
  const start =
    startFrom ?? dirname(fileURLToPath(import.meta.url));

  let dir = resolve(start);
  // Walk up until we hit the filesystem root.
  while (true) {
    const pkgPath = resolve(dir, "package.json");
    if (existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
          name?: string;
        };
        if (pkg.name === "margadeshaka-test") {
          return dir;
        }
      } catch {
        // ignore — not the root package.json
      }
    }
    const parent = dirname(dir);
    if (parent === dir) {
      throw new Error(
        `Could not find margadeshaka-test repo root walking up from ${start}`
      );
    }
    dir = parent;
  }
}

export function projectDir(projectName: string, repoRoot: string): string {
  return resolve(repoRoot, "projects", projectName);
}

export function projectTestsDir(
  projectName: string,
  repoRoot: string,
  testDir: string
): string {
  return resolve(projectDir(projectName, repoRoot), testDir);
}
