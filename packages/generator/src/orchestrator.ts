import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createHash } from "node:crypto";
import {
  type ProjectConfig,
  type DiscoveryInventory,
  type DiscoveryInventoryItem,
  projectDir,
} from "@mtest/core";
import { readManifest, writeManifest, type GenerationManifest } from "./manifest.js";
import { buildPrompt, PROMPT_VERSION, type PageGroup, type ProjectContext } from "./prompt.js";
import { callClaude, type CallClaudeOutput } from "./claude.js";

export interface GenerateProgressEvent {
  type: "group-start" | "group-skip" | "group-done" | "group-error";
  groupKey: string;
  label: string;
  itemCount: number;
  /** Populated on group-done / group-skip. */
  cacheHit?: boolean;
  /** Populated on group-done. */
  usage?: CallClaudeOutput["usage"];
  /** Populated on group-error. */
  error?: Error;
}

export interface GenerateOptions {
  onProgress?: (event: GenerateProgressEvent) => void;
}

export interface GenerateResult {
  /** Groups whose spec was (re)written this run. */
  generated: number;
  /** Groups skipped because manifest hash matched and the spec file still exists. */
  skipped: number;
  /** Groups that errored out. The manifest is NOT updated for these so the next run retries. */
  failed: number;
  /** True if the run was a dry-run (no API calls). */
  dryRun: boolean;
  /** Total token usage across all live (non-dry-run) calls. */
  usage: CallClaudeOutput["usage"];
}

/**
 * The Phase 2 entry point. Reads inventory, groups items by route, computes
 * a content hash per group, and either re-generates the spec via Claude or
 * skips it via the manifest cache.
 *
 * Failure mode: a single group's failure does NOT abort the whole run. Failed
 * groups are reported in the result; their manifest entries are left alone so
 * the next run retries only the failed ones (idempotency-friendly).
 */
export async function generateForProject(
  config: ProjectConfig,
  repoRoot: string,
  options: GenerateOptions = {}
): Promise<GenerateResult> {
  const projDir = projectDir(config.name, repoRoot);
  const inventoryPath = resolve(projDir, "inventory.json");
  if (!existsSync(inventoryPath)) {
    throw new Error(
      `No inventory.json found at ${inventoryPath}. ` +
        `Run \`mtest discover ${config.name}\` first.`
    );
  }

  const inventory = JSON.parse(readFileSync(inventoryPath, "utf8")) as DiscoveryInventory;
  const groups = groupInventory(inventory.items);
  const manifest = readManifest(repoRoot, config.name, PROMPT_VERSION);
  const projectContext: ProjectContext = {
    name: config.name,
    description: config.description,
    baseUrl: config.web?.baseUrl ?? config.api?.baseUrl ?? "",
    auth: config.auth,
  };
  const categories = config.generation.includeCategories;
  const model = config.generation.model;

  const generatedDir = resolve(projDir, config.testDir, "generated");
  mkdirSync(generatedDir, { recursive: true });

  const result: GenerateResult = {
    generated: 0,
    skipped: 0,
    failed: 0,
    dryRun: process.env.MTEST_GENERATE_DRY_RUN === "1",
    usage: {
      inputTokens: 0,
      outputTokens: 0,
      cacheCreationInputTokens: 0,
      cacheReadInputTokens: 0,
    },
  };

  for (const group of groups) {
    const contentHash = hashGroup(group.items, categories, PROMPT_VERSION, model);
    const specRelPath = `${config.testDir}/generated/${specFilename(group.key)}`;
    const specAbsPath = resolve(projDir, specRelPath);

    const existing = manifest.entries[group.key];
    if (
      existing &&
      existing.contentHash === contentHash &&
      existsSync(resolve(projDir, existing.specPath))
    ) {
      result.skipped += 1;
      options.onProgress?.({
        type: "group-skip",
        groupKey: group.key,
        label: group.label,
        itemCount: group.items.length,
        cacheHit: true,
      });
      continue;
    }

    options.onProgress?.({
      type: "group-start",
      groupKey: group.key,
      label: group.label,
      itemCount: group.items.length,
    });

    try {
      const { system, user } = buildPrompt({
        pageGroup: group,
        projectContext,
        categories,
      });
      const claudeResult = await callClaude({
        model,
        system,
        user,
        pageGroupLabel: group.label,
        itemCount: group.items.length,
      });

      mkdirSync(dirname(specAbsPath), { recursive: true });
      writeFileSync(specAbsPath, claudeResult.specCode, "utf8");

      manifest.entries[group.key] = {
        contentHash,
        specPath: specRelPath,
        itemIds: group.items.map((i) => i.id),
        generatedAt: new Date().toISOString(),
        model,
      };
      result.generated += 1;
      result.usage.inputTokens += claudeResult.usage.inputTokens;
      result.usage.outputTokens += claudeResult.usage.outputTokens;
      result.usage.cacheCreationInputTokens += claudeResult.usage.cacheCreationInputTokens;
      result.usage.cacheReadInputTokens += claudeResult.usage.cacheReadInputTokens;

      options.onProgress?.({
        type: "group-done",
        groupKey: group.key,
        label: group.label,
        itemCount: group.items.length,
        cacheHit: false,
        usage: claudeResult.usage,
      });
    } catch (err) {
      result.failed += 1;
      options.onProgress?.({
        type: "group-error",
        groupKey: group.key,
        label: group.label,
        itemCount: group.items.length,
        error: err instanceof Error ? err : new Error(String(err)),
      });
    }
  }

  manifest.promptVersion = PROMPT_VERSION;
  manifest.generatedAt = new Date().toISOString();
  writeManifest(repoRoot, config.name, manifest);

  return result;
}

/**
 * Group inventory items into one logical spec file per group.
 * - Web items group by URL pathname (one spec per page).
 * - API items group by first path segment (one spec per resource family).
 * - Mobile items get a single mobile group (Phase 4 will refine).
 */
function groupInventory(items: DiscoveryInventoryItem[]): PageGroup[] {
  const buckets = new Map<string, PageGroup>();

  for (const item of items) {
    const { key, label } = groupKeyFor(item);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { key, label, items: [] };
      buckets.set(key, bucket);
    }
    bucket.items.push(item);
  }

  return [...buckets.values()].sort((a, b) => a.key.localeCompare(b.key));
}

function groupKeyFor(item: DiscoveryInventoryItem): { key: string; label: string } {
  if (item.layer === "web") {
    const route = (item.metadata?.route as string | undefined) ?? "/";
    return {
      key: `web:${route}`,
      label: route === "/" ? "Home page" : `Page: ${route}`,
    };
  }
  if (item.layer === "api") {
    const route = (item.metadata?.route as string | undefined) ?? "/";
    const firstSegment = route.split("/").filter(Boolean)[0] ?? "root";
    return {
      key: `api:/${firstSegment}`,
      label: `API: /${firstSegment} routes`,
    };
  }
  // Mobile (Phase 4) and any future layers fall through to a single bucket.
  return { key: `${item.layer}:default`, label: `${item.layer} surface` };
}

/** Turn a group key into a filesystem-safe spec filename. */
function specFilename(groupKey: string): string {
  // Special case the root route up front: "web:/" or "web:" -> "web-index"
  // (the trailing-slash strip below would otherwise leave us with bare "web").
  const rootMatch = groupKey.match(/^([a-z]+):\/?$/);
  if (rootMatch) return `${rootMatch[1]}-index.spec.ts`;

  // "web:/login" -> "web-login.spec.ts"
  // "web:/users/profile" -> "web-users-profile.spec.ts"
  // "api:/users" -> "api-users.spec.ts"
  const sanitized = groupKey
    .replace(/^([a-z]+):/, "$1-")
    .replace(/\//g, "-")
    .replace(/[{}]/g, "")
    .replace(/-+/g, "-")
    .replace(/-$/g, "");
  return `${sanitized}.spec.ts`;
}

/**
 * Deterministic content hash for cache invalidation. Sorts items + categories
 * so re-runs of an unchanged inventory always produce the same hash.
 */
function hashGroup(
  items: DiscoveryInventoryItem[],
  categories: ReadonlyArray<string>,
  promptVersion: string,
  model: string
): string {
  const sortedItems = [...items]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((i) => ({
      id: i.id,
      kind: i.kind,
      selector: i.selector,
      url: i.url,
      method: i.method,
      route: i.metadata?.route,
      accessibleName: i.metadata?.accessibleName,
    }));
  const payload = JSON.stringify({
    items: sortedItems,
    categories: [...categories].sort(),
    promptVersion,
    model,
  });
  return createHash("sha1").update(payload).digest("hex");
}
