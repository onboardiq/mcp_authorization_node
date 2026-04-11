import type { IncomingMessage, ServerResponse } from 'node:http';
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
export declare function createRequestHandler(options: McpAuthServerOptions): (req: IncomingMessage & {
    body?: unknown;
}, res: ServerResponse) => Promise<void>;
//# sourceMappingURL=server.d.ts.map