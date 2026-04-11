import type { IncomingMessage, ServerResponse } from 'node:http';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  ErrorCode,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { ToolRegistry } from './tool.js';
import type { McpAuthServerOptions } from './types.js';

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
export function createRequestHandler(
  options: McpAuthServerOptions,
): (
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
) => Promise<void> {
  const registry = new ToolRegistry();
  registry.register(...options.tools);

  return async (req, res) => {
    const ctx = await options.contextBuilder(req);
    const materialized = registry.materialize(ctx);

    const server = new Server(
      { name: options.name, version: options.version },
      { capabilities: { tools: {} } },
    );

    server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: materialized.map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema as {
          type: 'object';
          properties?: Record<string, unknown>;
        },
        ...(tool.outputSchema
          ? { outputSchema: tool.outputSchema }
          : undefined),
      })),
    }));

    server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const tool = materialized.find(
        (t) => t.name === request.params.name,
      );
      if (!tool) {
        throw new McpError(
          ErrorCode.InvalidParams,
          `Unknown tool: ${request.params.name}`,
        );
      }
      const result = await tool.handler(
        request.params.arguments ?? {},
        ctx,
      );
      return {
        content: [
          {
            type: 'text' as const,
            text:
              typeof result === 'string'
                ? result
                : JSON.stringify(result),
          },
        ],
      };
    });

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // Stateless mode
    });

    await server.connect(transport);

    try {
      await transport.handleRequest(req, res, req.body);
    } finally {
      await transport.close();
      await server.close();
    }
  };
}
