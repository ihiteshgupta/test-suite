import { z } from "zod";

/**
 * The per-project config.yaml schema.
 * One YAML per project is the entire setup surface.
 */

const AuthSchema = z
  .object({
    type: z.enum(["none", "basic", "session", "oauth"]).default("none"),
    storageStatePath: z.string().optional(),
    loginUrl: z.string().url().optional(),
    username: z.string().optional(),
    password: z.string().optional(),
  })
  .default({ type: "none" });

const WebTargetSchema = z.object({
  baseUrl: z.string().url(),
  startPaths: z.array(z.string()).default(["/"]),
  excludePaths: z.array(z.string()).default([]),
  viewports: z
    .array(
      z.object({
        name: z.string(),
        width: z.number(),
        height: z.number(),
      })
    )
    .default([{ name: "desktop", width: 1280, height: 720 }]),
});

const MobileTargetSchema = z.object({
  platform: z.enum(["ios", "android", "both"]),
  bundleId: z.string().optional(),
  deviceName: z.string().optional(),
});

const ApiTargetSchema = z.object({
  baseUrl: z.string().url(),
  openApiPath: z.string().optional(), // path or URL to OpenAPI/Swagger spec
  routesFromRepo: z
    .object({
      framework: z.enum(["express", "fastapi", "flask", "nestjs", "auto"]),
      sourceDir: z.string(),
    })
    .optional(),
});

export const ProjectConfigSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  web: WebTargetSchema.optional(),
  mobile: MobileTargetSchema.optional(),
  api: ApiTargetSchema.optional(),
  auth: AuthSchema,
  testDir: z.string().default("tests"),
  // Generation knobs (used in Phase 2)
  generation: z
    .object({
      includeCategories: z
        .array(
          z.enum([
            "happy-path",
            "validation",
            "auth",
            "network",
            "edge-inputs",
            "accessibility",
            "responsive",
          ])
        )
        .default(["happy-path", "validation", "auth", "network"]),
    })
    .default({ includeCategories: ["happy-path", "validation", "auth", "network"] }),
  // Agentic loop knobs (used in Phase 6)
  agenticLoop: z
    .object({
      enabled: z.boolean().default(false),
      mode: z.enum(["manual", "semi-auto", "full-auto"]).default("semi-auto"),
      maxIterations: z.number().int().positive().default(5),
      writableGlobs: z.array(z.string()).default(["src/**"]),
    })
    .default({
      enabled: false,
      mode: "semi-auto",
      maxIterations: 5,
      writableGlobs: ["src/**"],
    }),
});

export type ProjectConfig = z.infer<typeof ProjectConfigSchema>;
