import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { defineTool, ToolRegistry } from '../src/tool.js';
import type { McpAuthContext } from '../src/types.js';

function ctxWith(...permissions: string[]): McpAuthContext {
  return { can: (p) => permissions.includes(p) };
}

const listOrders = defineTool({
  name: 'list_orders',
  description: 'List orders',
  authorization: 'view_orders',
  input: z.object({
    status: z.enum(['pending', 'active']),
    includeArchived: z.boolean().requires('admin').optional(),
  }),
  handler: async (params) => ({ orders: [], status: params.status }),
});

const deleteOrder = defineTool({
  name: 'delete_order',
  description: 'Delete an order',
  authorization: 'delete_orders',
  input: z.object({ orderId: z.string() }),
  handler: async (params) => ({ deleted: params.orderId }),
});

const publicTool = defineTool({
  name: 'get_status',
  description: 'Get system status',
  input: z.object({}),
  handler: async () => ({ status: 'ok' }),
});

const dynamicDescTool = defineTool({
  name: 'dynamic_tool',
  description: (ctx) =>
    ctx.can('admin') ? 'Full admin tool' : 'Limited tool',
  input: z.object({}),
  handler: async () => ({}),
});

describe('defineTool', () => {
  it('returns the tool definition', () => {
    expect(listOrders.name).toBe('list_orders');
    expect(listOrders.authorization).toBe('view_orders');
  });
});

describe('ToolRegistry', () => {
  it('filters out tools the user cannot access', () => {
    const registry = new ToolRegistry();
    registry.register(listOrders, deleteOrder, publicTool);

    const tools = registry.materialize(ctxWith('view_orders'));
    const names = tools.map((t) => t.name);
    expect(names).toContain('list_orders');
    expect(names).toContain('get_status');
    expect(names).not.toContain('delete_order');
  });

  it('includes all tools when user has all permissions', () => {
    const registry = new ToolRegistry();
    registry.register(listOrders, deleteOrder, publicTool);

    const tools = registry.materialize(
      ctxWith('view_orders', 'delete_orders'),
    );
    expect(tools).toHaveLength(3);
  });

  it('always includes tools without authorization gate', () => {
    const registry = new ToolRegistry();
    registry.register(publicTool);

    const tools = registry.materialize(ctxWith());
    expect(tools).toHaveLength(1);
    expect(tools[0].name).toBe('get_status');
  });

  it('compiles input schemas with field-level filtering', () => {
    const registry = new ToolRegistry();
    registry.register(listOrders);

    // User without admin — includeArchived should be gone
    const [tool] = registry.materialize(ctxWith('view_orders'));
    const props = tool.inputSchema.properties as Record<string, unknown>;
    expect(props.status).toBeDefined();
    expect(props.includeArchived).toBeUndefined();

    // User with admin — includeArchived should be present
    const [adminTool] = registry.materialize(
      ctxWith('view_orders', 'admin'),
    );
    const adminProps = adminTool.inputSchema.properties as Record<
      string,
      unknown
    >;
    expect(adminProps.includeArchived).toBeDefined();
  });

  it('resolves dynamic descriptions', () => {
    const registry = new ToolRegistry();
    registry.register(dynamicDescTool);

    const [adminView] = registry.materialize(ctxWith('admin'));
    expect(adminView.description).toBe('Full admin tool');

    const [userView] = registry.materialize(ctxWith());
    expect(userView.description).toBe('Limited tool');
  });

  it('handler is callable', async () => {
    const registry = new ToolRegistry();
    registry.register(listOrders);

    const [tool] = registry.materialize(ctxWith('view_orders'));
    const result = await tool.handler(
      { status: 'pending' },
      ctxWith('view_orders'),
    );
    expect(result).toEqual({ orders: [], status: 'pending' });
  });
});
