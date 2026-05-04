import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { findRepoRoot, projectDir } from "@mtest/core";
import { proposeSelectorFix } from "@mtest/generator";

/**
 * Phase 6 MCP server. Exposes four tools to a connected MCP client (e.g.
 * Claude Code) so it can drive the test loop without bouncing through the
 * shell:
 *
 *   - replay_failure  — re-run the failing test from a saved bundle
 *   - run_test        — run a specific spec file
 *   - get_coverage    — read the project's coverage matrix
 *   - propose_fix     — get a Claude-suggested replacement selector
 *
 * Phase 6 scope: get_coverage + propose_fix are fully implemented. The two
 * "run" tools return guidance about how to invoke them externally — full
 * impl needs to refactor runWebSuite to be programmatically embeddable
 * outside the CLI process. Tracked as a Phase 7+ refinement.
 */
export const TOOL_NAMES = [
  "replay_failure",
  "run_test",
  "get_coverage",
  "propose_fix",
] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

export function createServer(): Server {
  const server = new Server(
    { name: "@mtest/mcp-server", version: "0.1.0" },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: "replay_failure",
        description:
          "Re-run only the failing test from a failure-bundle. Inputs: project name + bundle ID.",
        inputSchema: {
          type: "object",
          properties: {
            project: { type: "string" },
            bundleId: { type: "string" },
          },
          required: ["project", "bundleId"],
        },
      },
      {
        name: "run_test",
        description: "Run a specific Playwright spec file.",
        inputSchema: {
          type: "object",
          properties: {
            project: { type: "string" },
            specPath: { type: "string", description: "Relative to projects/<project>/" },
          },
          required: ["project", "specPath"],
        },
      },
      {
        name: "get_coverage",
        description:
          "Return the coverage matrix for a project (must have run mtest report first).",
        inputSchema: {
          type: "object",
          properties: { project: { type: "string" } },
          required: ["project"],
        },
      },
      {
        name: "propose_fix",
        description:
          "Given a failing selector + the current page HTML, propose a corrected selector.",
        inputSchema: {
          type: "object",
          properties: {
            failingSelector: { type: "string" },
            pageHtml: { type: "string" },
            accessibleName: { type: "string" },
            kind: { type: "string" },
          },
          required: ["failingSelector", "pageHtml"],
        },
      },
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const name = req.params.name as ToolName;
    const args = (req.params.arguments ?? {}) as Record<string, unknown>;

    switch (name) {
      case "replay_failure":
        return {
          content: [
            {
              type: "text",
              text: "Replay not yet wired through MCP. Use \`mtest run <project>\` from the shell, filtered to the failing test title via Playwright's --grep. Phase 7+ will plumb this through programmatically.",
            },
          ],
        };
      case "run_test":
        return {
          content: [
            { type: "text", text: `run_test is a Phase 7 refinement. Use \`mtest run ${args.project}\` from the shell for now.` },
          ],
        };
      case "get_coverage": {
        const repoRoot = findRepoRoot();
        const matrixPath = resolve(
          projectDir(String(args.project), repoRoot),
          "coverage",
          "matrix.json"
        );
        if (!existsSync(matrixPath)) {
          return {
            content: [
              {
                type: "text",
                text: `No coverage matrix found at ${matrixPath}. Run \`mtest report ${args.project}\` first.`,
              },
            ],
            isError: true,
          };
        }
        return {
          content: [{ type: "text", text: readFileSync(matrixPath, "utf8") }],
        };
      }
      case "propose_fix": {
        const fix = await proposeSelectorFix({
          failingSelector: String(args.failingSelector),
          pageHtml: String(args.pageHtml),
          accessibleName: args.accessibleName ? String(args.accessibleName) : undefined,
          kind: args.kind ? String(args.kind) : undefined,
        });
        return {
          content: [{ type: "text", text: JSON.stringify(fix, null, 2) }],
        };
      }
      default:
        return {
          content: [{ type: "text", text: `Unknown tool: ${String(name)}` }],
          isError: true,
        };
    }
  });

  return server;
}
