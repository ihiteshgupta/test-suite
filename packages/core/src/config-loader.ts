import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import { ProjectConfigSchema, type ProjectConfig } from "./config-schema.js";
import { projectDir } from "./paths.js";

export class ConfigError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = "ConfigError";
  }
}

/**
 * Load and validate a project's config.yaml.
 * @param projectName - the folder name under projects/
 * @param repoRoot - the absolute path of the monorepo root
 */
export function loadProjectConfig(
  projectName: string,
  repoRoot: string
): ProjectConfig {
  const configPath = resolve(projectDir(projectName, repoRoot), "config.yaml");

  if (!existsSync(configPath)) {
    throw new ConfigError(
      `No config.yaml for project "${projectName}". Expected at ${configPath}.\nRun: mtest init ${projectName}`
    );
  }

  let rawText: string;
  try {
    rawText = readFileSync(configPath, "utf8");
  } catch (err) {
    throw new ConfigError(`Failed to read ${configPath}`, err);
  }

  let parsed: unknown;
  try {
    parsed = parseYaml(rawText);
  } catch (err) {
    throw new ConfigError(`Invalid YAML in ${configPath}`, err);
  }

  const result = ProjectConfigSchema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new ConfigError(
      `Invalid config.yaml for "${projectName}":\n${issues}`
    );
  }

  return result.data;
}
