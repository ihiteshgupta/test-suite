import type { DiscoveryInventory, DiscoveryInventoryItem } from "@mtest/core";

export interface ApiSuiteOptions {
  /** Per-request timeout in ms. Default 10_000. */
  timeoutMs?: number;
  /** Skip routes whose URL contains template parameters (e.g. /users/{id}) — they need fixture values we don't yet generate. Default true. */
  skipTemplated?: boolean;
}

export interface ApiSuiteFailure {
  itemId: string;
  method: string;
  url: string;
  expected: string[];
  actual: number;
  error?: string;
}

export interface ApiSuiteResult {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  failures: ApiSuiteFailure[];
}

/**
 * Run lightweight API contract checks against every api-layer inventory item.
 *
 * For each item: send the discovered (method, url) request. The response is
 * compared against the route's declared status codes (from the OpenAPI spec)
 * — any declared code, including 4xx, counts as a pass. A response outside
 * the declared set is a contract violation.
 *
 * Phase 4 scope:
 * - GET / HEAD work as-is.
 * - POST / PUT / PATCH are sent with no body — many APIs return 400 in this
 *   case, which is fine if 400 is declared. Phase 5+ may auto-generate sample
 *   bodies from the OpenAPI schema for richer coverage.
 * - Templated paths like /users/{id} are skipped by default — they need
 *   fixture values we don't yet generate.
 *
 * Hermetic by construction: only network IO is the request itself, and the
 * verify script points it at an in-process fixture server.
 */
export async function runApiSuite(
  inventory: DiscoveryInventory,
  options: ApiSuiteOptions = {}
): Promise<ApiSuiteResult> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const skipTemplated = options.skipTemplated ?? true;

  const apiItems = inventory.items.filter((i) => i.layer === "api");
  const result: ApiSuiteResult = {
    total: apiItems.length,
    passed: 0,
    failed: 0,
    skipped: 0,
    failures: [],
  };

  for (const item of apiItems) {
    if (!item.url || !item.method) {
      result.skipped += 1;
      continue;
    }
    if (skipTemplated && isTemplatedPath(item.url)) {
      // Route has /:param or /{param} — skip until we have fixture values
      result.skipped += 1;
      continue;
    }

    const expected = extractExpectedCodes(item);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(item.url, { method: item.method, signal: ctrl.signal });
      if (matchesExpected(res.status, expected)) {
        result.passed += 1;
      } else {
        result.failed += 1;
        result.failures.push({
          itemId: item.id,
          method: item.method,
          url: item.url,
          expected,
          actual: res.status,
        });
      }
    } catch (err) {
      result.failed += 1;
      result.failures.push({
        itemId: item.id,
        method: item.method,
        url: item.url,
        expected,
        actual: -1,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      clearTimeout(timer);
    }
  }

  return result;
}

function isTemplatedPath(url: string): boolean {
  // `{` and `}` can't legitimately appear in scheme/host, so checking the
  // raw URL is safe. (URL parsing would percent-encode them, defeating the
  // includes() check.)
  if (url.includes("{") || url.includes("}")) return true;
  // For /:param style we need to look at the path only — `:` appears in
  // every http:// URL in the protocol portion.
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    pathname = url;
  }
  return /\/:[A-Za-z]/.test(pathname);
}

function extractExpectedCodes(item: DiscoveryInventoryItem): string[] {
  const declared = item.metadata?.statusCodes;
  if (Array.isArray(declared) && declared.length > 0) {
    return declared.map(String);
  }
  // No declaration (repo-mode discovery doesn't capture status codes): assume
  // any 2xx or 3xx is a pass — that's the conventional success-response range.
  return ["2xx", "3xx"];
}

function matchesExpected(actual: number, expected: string[]): boolean {
  for (const e of expected) {
    if (e === String(actual)) return true;
    if (/^[1-5]xx$/i.test(e)) {
      const family = parseInt(e[0], 10);
      if (actual >= family * 100 && actual < (family + 1) * 100) return true;
    }
  }
  return false;
}
