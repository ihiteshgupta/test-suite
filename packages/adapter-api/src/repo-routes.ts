import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve, join, isAbsolute } from "node:path";
import {
  type ProjectConfig,
  type DiscoveryInventoryItem,
  hashElementId,
} from "@mtest/core";

const EXPRESS_METHODS = [
  "get",
  "post",
  "put",
  "patch",
  "delete",
  "options",
  "head",
  "all",
] as const;

const SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  "build",
  ".git",
  ".next",
  "coverage",
  ".turbo",
]);

const SCANNABLE_EXTS = [".js", ".ts", ".mjs", ".cjs", ".jsx", ".tsx"];

/**
 * Discover API routes by parsing source code, when no OpenAPI spec is
 * available. Phase 1 MVP supports Express only; FastAPI / Flask / NestJS
 * throw a clear "not yet implemented" error so users know to either supply
 * an openApiPath or wait for the relevant extractor.
 *
 * Returns [] silently if config.api.routesFromRepo is not set.
 */
export async function discoverFromRepo(
  config: ProjectConfig,
  repoRoot: string
): Promise<DiscoveryInventoryItem[]> {
  const apiTarget = config.api;
  if (!apiTarget?.routesFromRepo) return [];

  const { framework, sourceDir } = apiTarget.routesFromRepo;
  const absoluteSource = isAbsolute(sourceDir)
    ? sourceDir
    : resolve(repoRoot, sourceDir);

  switch (framework) {
    case "express":
    case "auto":
      return scanExpress(absoluteSource, apiTarget.baseUrl);
    case "fastapi":
    case "flask":
    case "nestjs":
      throw new Error(
        `Repo-mode route extraction for "${framework}" is not yet implemented. ` +
          `Phase 1 supports Express only. Either supply api.openApiPath or wait for the ${framework} extractor.`
      );
  }
}

function scanExpress(
  sourceDir: string,
  baseUrl: string
): DiscoveryInventoryItem[] {
  const items: DiscoveryInventoryItem[] = [];
  const seen = new Set<string>();

  for (const filePath of walkSource(sourceDir)) {
    const text = readFileSync(filePath, "utf8");
    for (const route of extractExpressRoutes(text)) {
      const dedupeKey = `${route.method} ${route.path}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      items.push({
        id: hashElementId({
          layer: "api",
          kind: "route",
          method: route.method,
          route: route.path,
        }),
        layer: "api",
        kind: "route",
        url: joinUrl(baseUrl, route.path),
        method: route.method,
        metadata: {
          route: route.path,
          source: "repo",
          framework: "express",
          sourceFile: filePath,
        },
      });
    }
  }

  return items;
}

interface ExtractedRoute {
  method: string;
  path: string;
}

/**
 * Match app.get('/path', ...), router.post("/users", ...), and template-
 * literal paths without interpolation. Skips dynamic paths (those built from
 * variables or ${...} expressions) - those are visible only at runtime.
 */
function extractExpressRoutes(source: string): ExtractedRoute[] {
  const methodAlt = EXPRESS_METHODS.join("|");
  const routePattern = new RegExp(
    "\\b(?:app|router|route)\\.(" +
      methodAlt +
      ")\\s*\\(\\s*(['\"`])([^'\"`\\n$]+)\\2",
    "g"
  );

  const out: ExtractedRoute[] = [];
  let m: RegExpExecArray | null;
  while ((m = routePattern.exec(source)) !== null) {
    out.push({ method: m[1].toUpperCase(), path: m[3] });
  }
  return out;
}

function* walkSource(dir: string): Generator<string> {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    let stat;
    try {
      stat = statSync(full);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      yield* walkSource(full);
    } else if (stat.isFile() && SCANNABLE_EXTS.some((ext) => full.endsWith(ext))) {
      yield full;
    }
  }
}

function joinUrl(base: string, path: string): string {
  const baseTrimmed = base.replace(/\/+$/, "");
  const pathPrefixed = path.startsWith("/") ? path : `/${path}`;
  return baseTrimmed + pathPrefixed;
}
