import SwaggerParser from "@apidevtools/swagger-parser";
import {
  type ProjectConfig,
  type DiscoveryInventoryItem,
  hashElementId,
} from "@mtest/core";

const HTTP_METHODS = [
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
] as const;
type HttpMethod = (typeof HTTP_METHODS)[number];

interface ParsedOperation {
  operationId?: string;
  summary?: string;
  parameters?: Array<{ name: string; in: string; required?: boolean }>;
  responses?: Record<string, unknown>;
}

/**
 * Discover API routes from an OpenAPI / Swagger spec.
 *
 * Accepts either a local file path (relative to the project root or absolute)
 * or an HTTP(S) URL. swagger-parser handles both transparently and
 * dereferences $refs so we see the resolved schemas.
 *
 * Returns one DiscoveryInventoryItem per (path, method) pair. Returns []
 * silently if `config.api?.openApiPath` is not set.
 */
export async function discoverFromOpenApi(
  config: ProjectConfig
): Promise<DiscoveryInventoryItem[]> {
  const apiTarget = config.api;
  if (!apiTarget?.openApiPath) return [];

  const spec = (await SwaggerParser.dereference(apiTarget.openApiPath)) as {
    paths?: Record<string, Record<string, ParsedOperation>>;
  };
  const paths = spec.paths ?? {};
  const items: DiscoveryInventoryItem[] = [];

  for (const [path, pathItem] of Object.entries(paths)) {
    if (!pathItem || typeof pathItem !== "object") continue;
    for (const method of HTTP_METHODS) {
      const op = pathItem[method] as ParsedOperation | undefined;
      if (!op) continue;
      const fullUrl = joinUrl(apiTarget.baseUrl, path);
      const statusCodes = Object.keys(op.responses ?? {}).filter(
        (k) => k !== "default"
      );
      items.push({
        id: hashElementId({
          layer: "api",
          kind: "route",
          method: method.toUpperCase(),
          route: path,
        }),
        layer: "api",
        kind: "route",
        url: fullUrl,
        method: method.toUpperCase(),
        metadata: {
          route: path,
          source: "openapi",
          operationId: op.operationId,
          summary: op.summary,
          statusCodes,
          parameters: op.parameters?.map((p) => ({
            name: p.name,
            in: p.in,
            required: p.required ?? false,
          })),
        },
      });
    }
  }

  return items;
}

function joinUrl(base: string, path: string): string {
  // Preserve OpenAPI path templating like {id} — we want the templated URL,
  // not a substituted one. Phase 2's generator fills in real values.
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const baseTrimmed = base.replace(/\/+$/, "");
  const pathPrefixed = path.startsWith("/") ? path : `/${path}`;
  return baseTrimmed + pathPrefixed;
}
