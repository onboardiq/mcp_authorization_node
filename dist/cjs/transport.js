"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleMcpRequest = handleMcpRequest;
exports.mcpAuthMiddleware = mcpAuthMiddleware;
const server_js_1 = require("./server.js");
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
async function handleMcpRequest(req, res, options) {
    const handler = (0, server_js_1.createRequestHandler)(options);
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
function mcpAuthMiddleware(options) {
    const handler = (0, server_js_1.createRequestHandler)(options);
    return (req, res, next) => {
        if (req.method === 'POST') {
            handler(req, res).catch((err) => {
                if (!res.headersSent) {
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({
                        jsonrpc: '2.0',
                        error: {
                            code: -32603,
                            message: err instanceof Error ? err.message : 'Internal error',
                        },
                    }));
                }
            });
        }
        else if (req.method === 'GET' || req.method === 'DELETE') {
            res.writeHead(405, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                jsonrpc: '2.0',
                error: {
                    code: -32601,
                    message: 'Stateless mode — only POST is supported',
                },
            }));
        }
        else if (next) {
            next();
        }
    };
}
//# sourceMappingURL=transport.js.map