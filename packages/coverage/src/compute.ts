import type { DiscoveryInventory, DiscoveryInventoryItem } from "@mtest/core";
import type { GenerationManifest } from "@mtest/generator";

export type CellStatus =
  | "passing" // tests exist for this group AND all passed
  | "failing" // tests exist AND ≥1 failed
  | "flaky" // tests exist AND mix of pass/fail/retry
  | "stale" // manifest entry exists but its content hash no longer matches the inventory
  | "uncovered"; // no manifest entry yet

export interface CoverageCell {
  itemId: string;
  category: string;
  status: CellStatus;
  groupKey?: string;
  specPath?: string;
  testCount?: number;
  failingTestCount?: number;
}

export interface CoverageMatrix {
  project: string;
  generatedAt: string;
  totalCells: number;
  byStatus: Record<CellStatus, number>;
  cells: CoverageCell[];
  /** Items present in the inventory but with no manifest entry at all. */
  uncoveredItems: string[];
}

/**
 * Minimal subset of Playwright's JSON reporter we need. Full schema is large;
 * we only read what's required to derive per-spec pass/fail counts.
 */
export interface PlaywrightJsonReport {
  suites?: PlaywrightSuite[];
}

interface PlaywrightSuite {
  title?: string;
  file?: string;
  specs?: Array<{
    title?: string;
    file?: string;
    tests?: Array<{
      results?: Array<{ status?: string }>;
    }>;
  }>;
  suites?: PlaywrightSuite[];
}

export interface ComputeCoverageInput {
  inventory: DiscoveryInventory;
  manifest: GenerationManifest;
  /** Categories the project asked us to generate. */
  categories: ReadonlyArray<string>;
  /** Optional Playwright JSON report (parsed). */
  playwrightReport?: PlaywrightJsonReport;
}

/**
 * Cross-product the inventory items and the configured categories, then for
 * each cell determine status from the manifest + (optional) test outcomes.
 *
 * MVP scope: status is computed at *spec-file* (manifest entry) granularity —
 * if the spec exists and ran green, every cell that points at it is "passing";
 * if any test in the spec failed, every cell that points at it is "failing".
 * Per-test → per-item attribution is a Phase 4+ refinement (would require
 * threading itemIds through into test names, which Phase 2 doesn't do yet).
 */
export function computeCoverage(input: ComputeCoverageInput): CoverageMatrix {
  const { inventory, manifest, categories, playwrightReport } = input;

  // Build a lookup: spec-file path → { passed, failed }
  const specStats = collectSpecStats(playwrightReport);

  // Reverse-lookup: itemId → manifest entry that includes it
  const itemToEntry = new Map<string, { groupKey: string; specPath: string; testCount: number; failingTestCount: number; isStale: boolean }>();
  for (const [groupKey, entry] of Object.entries(manifest.entries)) {
    const stats = specStats.get(entry.specPath);
    const totalTests = (stats?.passed ?? 0) + (stats?.failed ?? 0);
    for (const itemId of entry.itemIds) {
      itemToEntry.set(itemId, {
        groupKey,
        specPath: entry.specPath,
        testCount: totalTests,
        failingTestCount: stats?.failed ?? 0,
        // Manifest content hash is checked at generate-time, not here. We
        // surface "stale" only when the manifest entry's itemIds reference
        // ids no longer present in the inventory — see below.
        isStale: false,
      });
    }
  }

  const inventoryItemIds = new Set(inventory.items.map((i) => i.id));

  // Mark stale: an item id is in a manifest entry but no longer in the inventory
  for (const [groupKey, entry] of Object.entries(manifest.entries)) {
    if (!entry.itemIds.some((id) => !inventoryItemIds.has(id))) continue;
    for (const itemId of entry.itemIds) {
      const ent = itemToEntry.get(itemId);
      if (ent) ent.isStale = true;
    }
  }

  const cells: CoverageCell[] = [];
  const byStatus: Record<CellStatus, number> = {
    passing: 0,
    failing: 0,
    flaky: 0,
    stale: 0,
    uncovered: 0,
  };
  const uncoveredItems: string[] = [];

  for (const item of inventory.items) {
    const entry = itemToEntry.get(item.id);
    const itemEverCovered = !!entry;
    if (!itemEverCovered) uncoveredItems.push(item.id);

    for (const category of categories) {
      const status = decideStatus(entry);
      byStatus[status] += 1;
      cells.push({
        itemId: item.id,
        category,
        status,
        groupKey: entry?.groupKey,
        specPath: entry?.specPath,
        testCount: entry?.testCount,
        failingTestCount: entry?.failingTestCount,
      });
    }
  }

  return {
    project: inventory.project,
    generatedAt: new Date().toISOString(),
    totalCells: cells.length,
    byStatus,
    cells,
    uncoveredItems,
  };
}

function decideStatus(entry: ReturnType<Map<string, unknown>["get"]> extends infer _ ? {
  groupKey: string;
  specPath: string;
  testCount: number;
  failingTestCount: number;
  isStale: boolean;
} | undefined : never): CellStatus {
  if (!entry) return "uncovered";
  if (entry.isStale) return "stale";
  if (entry.testCount === 0) return "uncovered"; // manifest entry exists but tests haven't run
  if (entry.failingTestCount === 0) return "passing";
  if (entry.failingTestCount === entry.testCount) return "failing";
  return "flaky";
}

function collectSpecStats(
  report: PlaywrightJsonReport | undefined
): Map<string, { passed: number; failed: number }> {
  const out = new Map<string, { passed: number; failed: number }>();
  if (!report?.suites) return out;

  const visit = (suite: PlaywrightSuite): void => {
    if (suite.specs) {
      for (const spec of suite.specs) {
        const file = spec.file ?? suite.file ?? "";
        const cur = out.get(file) ?? { passed: 0, failed: 0 };
        for (const t of spec.tests ?? []) {
          const finalResult = t.results?.[t.results.length - 1];
          const status = finalResult?.status ?? "skipped";
          if (status === "passed" || status === "expected") cur.passed += 1;
          else if (status === "failed" || status === "timedOut" || status === "interrupted") cur.failed += 1;
        }
        out.set(file, cur);
      }
    }
    for (const child of suite.suites ?? []) visit(child);
  };

  for (const suite of report.suites) visit(suite);
  return out;
}

/** Discovery items not represented in any cell (e.g. mobile items when only web categories are tested). */
export function listOrphanedItems(
  inventory: DiscoveryInventory,
  matrix: CoverageMatrix
): DiscoveryInventoryItem[] {
  const cellItemIds = new Set(matrix.cells.map((c) => c.itemId));
  return inventory.items.filter((i) => !cellItemIds.has(i.id));
}
