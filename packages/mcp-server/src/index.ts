/**
 * @mtest/mcp-server — exposes the testing suite to MCP clients (Claude Code,
 * etc.) so the test loop can be driven by the model without shell hops.
 */
export { createServer, TOOL_NAMES, type ToolName } from "./server.js";
