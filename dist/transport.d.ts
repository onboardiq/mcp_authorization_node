import type { IncomingMessage, ServerResponse } from 'node:http';
import type { McpAuthServerOptions } from './types.js';
/**
 * Framework-agnostic MCP request handler.
 *
 * Wire this into any Node.js HTTP framework:
 *
 *   // Express
 *   app.post('/mcp', express.json(), (req, res) => handleMcpRequest(req, res, options));
 *
 *   // Node http
 *   http.createServer((req, res) => {
 *     if (req.method === 'POST') handleMcpRequest(req, res, options);
 *   });
 */
export declare function handleMcpRequest(req: IncomingMessage & {
    body?: unknown;
}, res: ServerResponse, options: McpAuthServerOptions): Promise<void>;
/**
 * Create an Express-compatible middleware for MCP authorization.
 *
 * Usage:
 *   import express from 'express';
 *   const app = express();
 *   app.use(express.json());
 *   app.use('/mcp', mcpAuthMiddleware(options));
 */
export declare function mcpAuthMiddleware(options: McpAuthServerOptions): (req: IncomingMessage & {
    body?: unknown;
}, res: ServerResponse, next?: () => void) => void;
//# sourceMappingURL=transport.d.ts.map