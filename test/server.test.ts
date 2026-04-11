import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { defineTool, ToolRegistry } from '../src/tool.js';
import type { McpAuthContext } from '../src/types.js';

/**
 * Server-level tests verify the materialization pipeline end-to-end:
 * two users with different permissions see different tool lists and schemas.
 *
 * We test at the ToolRegistry.materialize() level rather than HTTP because
 * that's the unit of per-user discrimination. The HTTP transport is a thin
 * pass-through tested via the example server.
 */

function ctxWith(...permissions: string[]): McpAuthContext {
  return { can: (p) => permissions.includes(p) };
}

const listOrders = defineTool({
  name: 'list_orders',
  description: 'List orders',
  authorization: 'view_orders',
  input: z.object({
    status: z.enum(['pending', 'active']),
    adminOverride: z.boolean().requires('admin').optional(),
  }),
  output: z.discriminatedUnion('type', [
    z.object({ type: z.literal('summary'), count: z.number() }),
    z
      .object({
        type: z.literal('detailed'),
        orders: z.array(z.object({ id: z.string() })),
      })
      .requires('export_data'),
  ]),
  handler: async (params) => ({ type: 'summary', count: 42 }),
});

const adminTool = defineTool({
  name: 'admin_panel',
  description: 'Admin operations',
  authorization: 'admin',
  input: z.object({ action: z.string() }),
  handler: async (params) => ({ done: true }),
});

describe('end-to-end: two users see different schemas', () => {
  const registry = new ToolRegistry();
  registry.register(listOrders, adminTool);

  it('regular user: sees list_orders without admin fields, no admin_panel', () => {
    const tools = registry.materialize(ctxWith('view_orders'));
    const names = tools.map((t) => t.name);
    expect(names).toEqual(['list_orders']);

    const [tool] = tools;
    // Input: adminOverride should be filtered out
    const inputProps = tool.inputSchema.properties as Record<string, unknown>;
    expect(inputProps.status).toBeDefined();
    expect(inputProps.adminOverride).toBeUndefined();

    // Output: detailed variant should be filtered out, single variant unwrapped
    expect(tool.outputSchema).toBeDefined();
    expect(tool.outputSchema!.oneOf).toBeUndefined();
    const outputProps = tool.outputSchema!.properties as Record<
      string,
      unknown
    >;
    expect(outputProps.count).toBeDefined();
    expect(outputProps.orders).toBeUndefined();
  });

  it('admin user: sees both tools, all fields and variants', () => {
    const tools = registry.materialize(
      ctxWith('view_orders', 'admin', 'export_data'),
    );
    const names = tools.map((t) => t.name);
    expect(names).toContain('list_orders');
    expect(names).toContain('admin_panel');

    const orderTool = tools.find((t) => t.name === 'list_orders')!;
    // Input: adminOverride should be present
    const inputProps = orderTool.inputSchema.properties as Record<
      string,
      unknown
    >;
    expect(inputProps.adminOverride).toBeDefined();

    // Output: both variants should be present
    const variants =
      (orderTool.outputSchema!.oneOf as unknown[]) ??
      (orderTool.outputSchema!.anyOf as unknown[]);
    expect(variants).toHaveLength(2);
  });
});

describe('tools/call for hidden tool', () => {
  it('handler is not available for tools filtered out', () => {
    const registry = new ToolRegistry();
    registry.register(adminTool);

    const tools = registry.materialize(ctxWith());
    expect(tools).toHaveLength(0);
    expect(tools.find((t) => t.name === 'admin_panel')).toBeUndefined();
  });
});
