#!/usr/bin/env node
/**
 * Stdio entry point — connects the MCP server to a stdio transport so an MCP
 * client (Claude Code) can spawn `mtest-mcp` and talk to it over stdin/stdout.
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";

async function main(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("[mtest-mcp] fatal:", err);
  process.exit(1);
});
