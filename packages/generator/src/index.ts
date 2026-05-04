/**
 * @mtest/generator — Claude-powered test generation from inventory.json.
 *
 * Phase 2 entry point. Reads a project's discovered inventory and emits
 * Playwright .spec.ts files into the project's test folder. Idempotent:
 * a content-hashed manifest skips groups whose inputs (items + categories
 * + prompt version + model) haven't changed.
 */
export type { DiscoveryInventoryItem, ProjectConfig } from "@mtest/core";
export {
  readManifest,
  writeManifest,
  manifestPath,
  type GenerationManifest,
  type ManifestEntry,
} from "./manifest.js";
export {
  PROMPT_VERSION,
  buildPrompt,
  extractSpecCode,
  type PageGroup,
  type ProjectContext,
  type BuildPromptInput,
  type BuiltPrompt,
} from "./prompt.js";
export {
  callClaude,
  type CallClaudeInput,
  type CallClaudeOutput,
} from "./claude.js";
export {
  generateForProject,
  type GenerateOptions,
  type GenerateResult,
  type GenerateProgressEvent,
} from "./orchestrator.js";
export {
  proposeSelectorFix,
  triageFailure,
  type ProposeSelectorFixInput,
  type ProposeSelectorFixOutput,
  type TriageFailureInput,
  type TriageFailureOutput,
} from "./self-heal.js";
