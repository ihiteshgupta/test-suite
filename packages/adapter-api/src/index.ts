/**
 * @mtest/adapter-api — API-layer discovery + (later) execution.
 *
 * Phase 1 scope: produce DiscoveryInventoryItem[] from either an OpenAPI spec
 * or a source-tree walk of route definitions.
 */
export type { DiscoveryInventoryItem } from "@mtest/core";
export { discoverFromOpenApi } from "./openapi.js";
export { discoverFromRepo } from "./repo-routes.js";
export {
  runApiSuite,
  type ApiSuiteOptions,
  type ApiSuiteResult,
  type ApiSuiteFailure,
} from "./runner.js";
