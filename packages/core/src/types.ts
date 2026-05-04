/**
 * Shared types used across packages.
 */

export interface RunResult {
  project: string;
  passed: number;
  failed: number;
  skipped: number;
  durationMs: number;
  failureBundles: string[]; // paths to bundles produced (Phase 6)
}

export interface DiscoveryInventoryItem {
  id: string;
  layer: "web" | "mobile" | "api";
  kind: string; // button, link, form, route, screen, ...
  selector?: string;
  url?: string;
  method?: string;
  metadata?: Record<string, unknown>;
}

export interface DiscoveryInventory {
  project: string;
  generatedAt: string;
  items: DiscoveryInventoryItem[];
}
