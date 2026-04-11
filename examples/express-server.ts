/**
 * Example: MCP server with per-user schema-level authorization.
 *
 * Run:
 *   npx tsx examples/express-server.ts
 *
 * Test with curl:
 *   # As viewer — sees list_orders (without adminOverride), no admin_panel
 *   curl -X POST http://localhost:3000/mcp \
 *     -H 'Content-Type: application/json' \
 *     -H 'X-Role: viewer' \
 *     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
 *
 *   # As admin — sees list_orders (with adminOverride + detailed variant) + admin_panel
 *   curl -X POST http://localhost:3000/mcp \
 *     -H 'Content-Type: application/json' \
 *     -H 'X-Role: admin' \
 *     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
 *
 *   # Call a tool
 *   curl -X POST http://localhost:3000/mcp \
 *     -H 'Content-Type: application/json' \
 *     -H 'X-Role: viewer' \
 *     -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"list_orders","arguments":{"status":"active"}}}'
 */

import express from 'express';
import { z } from 'zod';
import {
  extendZodWithMcpAuth,
  defineTool,
  mcpAuthMiddleware,
} from '../src/index.js';

// --- Step 1: Extend Zod once at startup ---
extendZodWithMcpAuth(z);

// --- Step 2: Define role → permissions map ---
const ROLE_PERMISSIONS: Record<string, string[]> = {
  viewer: ['view_orders'],
  manager: ['view_orders', 'export_data'],
  admin: ['view_orders', 'export_data', 'admin'],
};

// --- Step 3: Define tools with authorization annotations ---

const listOrders = defineTool({
  name: 'list_orders',
  description: 'List orders for the current company',
  authorization: 'view_orders',
  input: z.object({
    status: z.enum(['pending', 'active', 'closed']),
    includeArchived: z.boolean().optional().requires('admin'),
  }),
  output: z.discriminatedUnion('type', [
    z.object({ type: z.literal('summary'), count: z.number() }),
    z
      .object({
        type: z.literal('detailed'),
        orders: z.array(
          z.object({ id: z.string(), total: z.number() }),
        ),
      })
      .requires('export_data'),
  ]),
  handler: async (params, ctx) => {
    if (ctx.can('export_data')) {
      return {
        type: 'detailed',
        orders: [
          { id: 'ord_1', total: 99.99 },
          { id: 'ord_2', total: 149.5 },
        ],
      };
    }
    return { type: 'summary', count: 42 };
  },
});

const adminPanel = defineTool({
  name: 'admin_panel',
  description: 'Administrative operations',
  authorization: 'admin',
  input: z.object({
    action: z.enum(['reset_cache', 'rotate_keys', 'view_logs']),
  }),
  handler: async (params) => ({
    action: params.action,
    result: 'completed',
  }),
});

// --- Step 4: Wire up Express ---

const app = express();
app.use(express.json());

app.use(
  '/mcp',
  mcpAuthMiddleware({
    name: 'orders-api',
    version: '1.0.0',
    tools: [listOrders, adminPanel],
    contextBuilder: (req) => {
      const role =
        (req as express.Request).headers['x-role']?.toString() ?? 'viewer';
      const permissions = ROLE_PERMISSIONS[role] ?? [];
      return {
        can: (p: string) => permissions.includes(p),
      };
    },
  }),
);

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`MCP auth server running on http://localhost:${PORT}/mcp`);
  console.log('Try: curl -X POST http://localhost:3000/mcp \\');
  console.log("  -H 'Content-Type: application/json' \\");
  console.log("  -H 'X-Role: viewer' \\");
  console.log(
    '  -d \'{"jsonrpc":"2.0","id":1,"method":"tools/list"}\'',
  );
});
