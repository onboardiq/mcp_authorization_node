import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequestHandler } from './server.js';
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
export async function handleMcpRequest(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
  options: McpAuthServerOptions,
): Promise<void> {
  const handler = createRequestHandler(options);
  return handler(req, res);
}

/**
 * Create an Express-compatible middleware for MCP authorization.
 *
 * Usage:
 *   import express from 'express';
 *   const app = express();
 *   app.use(express.json());
 *   app.use('/mcp', mcpAuthMiddleware(options));
 */
export function mcpAuthMiddleware(
  options: McpAuthServerOptions,
): (
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
  next?: () => void,
) => void {
  const handler = createRequestHandler(options);

  return (req, res, next) => {
    if (req.method === 'POST') {
      handler(req, res).catch((err) => {
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              jsonrpc: '2.0',
              error: {
                code: -32603,
                message: err instanceof Error ? err.message : 'Internal error',
              },
            }),
          );
        }
      });
    } else if (req.method === 'GET' || req.method === 'DELETE') {
      res.writeHead(405, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          jsonrpc: '2.0',
          error: {
            code: -32601,
            message: 'Stateless mode — only POST is supported',
          },
        }),
      );
    } else if (next) {
      next();
    }
  };
}
