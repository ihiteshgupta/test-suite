import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { projectDir } from "@mtest/core";

/**
 * Persisted record of what we last generated for a project, so subsequent
 * `mtest generate` runs can skip groups whose inputs haven't changed.
 *
 * Keyed by *group* (one entry per emitted .spec.ts file), not per inventory
 * item — the cache invalidation granularity matches the file we'd rewrite.
 */
export interface GenerationManifest {
  project: string;
  promptVersion: string;
  generatedAt: string;
  entries: Record<string, ManifestEntry>;
}

export interface ManifestEntry {
  /** sha1 of (items in group + categories + promptVersion + model). */
  contentHash: string;
  /** Path of the emitted spec, relative to the project root. */
  specPath: string;
  /** Inventory item IDs that contributed to this group — useful for debugging. */
  itemIds: string[];
  /** ISO timestamp of the generation that produced this entry. */
  generatedAt: string;
  /** Model name used. Recorded so a model change invalidates correctly. */
  model: string;
}

const MANIFEST_REL_PATH = ".mtest/manifest.json";

/**
 * Read the manifest for a project. Returns a fresh empty manifest if the
 * file doesn't exist (first run case).
 */
export function readManifest(
  repoRoot: string,
  project: string,
  promptVersion: string
): GenerationManifest {
  const path = resolve(projectDir(project, repoRoot), MANIFEST_REL_PATH);
  if (!existsSync(path)) {
    return {
      project,
      promptVersion,
      generatedAt: new Date(0).toISOString(),
      entries: {},
    };
  }
  const raw = JSON.parse(readFileSync(path, "utf8")) as GenerationManifest;
  // Defensive: malformed manifests get treated as empty rather than crashing
  // a regeneration run.
  if (typeof raw !== "object" || raw === null || typeof raw.entries !== "object") {
    return {
      project,
      promptVersion,
      generatedAt: new Date(0).toISOString(),
      entries: {},
    };
  }
  return raw;
}

export function writeManifest(
  repoRoot: string,
  project: string,
  manifest: GenerationManifest
): void {
  const path = resolve(projectDir(project, repoRoot), MANIFEST_REL_PATH);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(manifest, null, 2), "utf8");
}

export function manifestPath(repoRoot: string, project: string): string {
  return resolve(projectDir(project, repoRoot), MANIFEST_REL_PATH);
}
