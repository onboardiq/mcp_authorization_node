"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRequestHandler = createRequestHandler;
const index_js_1 = require("@modelcontextprotocol/sdk/server/index.js");
const types_js_1 = require("@modelcontextprotocol/sdk/types.js");
const streamableHttp_js_1 = require("@modelcontextprotocol/sdk/server/streamableHttp.js");
const tool_js_1 = require("./tool.js");
/**
 * Create an HTTP request handler that materializes a fresh MCP Server
 * per request — each user sees only the tools and schema fields
 * their permissions allow.
 *
 * Uses the low-level Server class (not McpServer) so we can return
 * pre-compiled JSON Schema directly in tools/list, bypassing the SDK's
 * static tool registration.
 *
 * Mirrors the Ruby gem's McpController#handle pattern:
 *   1. Extract auth context from request
 *   2. Materialize tools for this user
 *   3. Create fresh Server + stateless transport
 *   4. Handle the request and tear down
 */
function createRequestHandler(options) {
    const registry = new tool_js_1.ToolRegistry();
    registry.register(...options.tools);
    return async (req, res) => {
        const ctx = await options.contextBuilder(req);
        const materialized = registry.materialize(ctx);
        const server = new index_js_1.Server({ name: options.name, version: options.version }, { capabilities: { tools: {} } });
        server.setRequestHandler(types_js_1.ListToolsRequestSchema, async () => ({
            tools: materialized.map((tool) => ({
                name: tool.name,
                description: tool.description,
                inputSchema: tool.inputSchema,
                ...(tool.outputSchema
                    ? { outputSchema: tool.outputSchema }
                    : undefined),
            })),
        }));
        server.setRequestHandler(types_js_1.CallToolRequestSchema, async (request) => {
            const tool = materialized.find((t) => t.name === request.params.name);
            if (!tool) {
                throw new types_js_1.McpError(types_js_1.ErrorCode.InvalidParams, `Unknown tool: ${request.params.name}`);
            }
            const result = await tool.handler(request.params.arguments ?? {}, ctx);
            return {
                content: [
                    {
                        type: 'text',
                        text: typeof result === 'string'
                            ? result
                            : JSON.stringify(result),
                    },
                ],
            };
        });
        const transport = new streamableHttp_js_1.StreamableHTTPServerTransport({
            sessionIdGenerator: undefined, // Stateless mode
        });
        await server.connect(transport);
        try {
            await transport.handleRequest(req, res, req.body);
        }
        finally {
            await transport.close();
            await server.close();
        }
    };
}
//# sourceMappingURL=server.js.map