import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { compileSchema, compileInputSchema } from '../src/compiler.js';
import type { McpAuthContext } from '../src/types.js';

function ctxWith(...permissions: string[]): McpAuthContext {
  return {
    can: (p) => permissions.includes(p),
    defaultFor: (key) => {
      if (key === 'timezone') return 'America/Chicago';
      return undefined;
    },
  };
}

describe('compileSchema — object field filtering', () => {
  const schema = z.object({
    name: z.string(),
    status: z.enum(['pending', 'active']),
    adminOverride: z.boolean().requires('admin'),
  });

  it('includes gated field when user has permission', () => {
    const result = compileSchema(schema, ctxWith('admin'));
    const props = result.properties as Record<string, unknown>;
    expect(props.adminOverride).toBeDefined();
    expect(props.name).toBeDefined();
    expect(props.status).toBeDefined();
  });

  it('excludes gated field when user lacks permission', () => {
    const result = compileSchema(schema, ctxWith());
    const props = result.properties as Record<string, unknown>;
    expect(props.adminOverride).toBeUndefined();
    expect(props.name).toBeDefined();
    expect(props.status).toBeDefined();
  });

  it('removes gated field from required array', () => {
    const result = compileSchema(schema, ctxWith());
    const required = result.required as string[] | undefined;
    expect(required).not.toContain('adminOverride');
    expect(required).toContain('name');
  });
});

describe('compileSchema — optional gated field', () => {
  const schema = z.object({
    name: z.string(),
    debug: z.boolean().requires('admin').optional(),
  });

  it('includes optional gated field with permission', () => {
    const result = compileSchema(schema, ctxWith('admin'));
    const props = result.properties as Record<string, unknown>;
    expect(props.debug).toBeDefined();
  });

  it('excludes optional gated field without permission', () => {
    const result = compileSchema(schema, ctxWith());
    const props = result.properties as Record<string, unknown>;
    expect(props.debug).toBeUndefined();
  });
});

describe('compileSchema — union variant filtering', () => {
  const schema = z.discriminatedUnion('type', [
    z.object({ type: z.literal('summary'), count: z.number() }),
    z
      .object({
        type: z.literal('detailed'),
        orders: z.array(z.object({ id: z.string() })),
      })
      .requires('export_data'),
  ]);

  it('includes all variants when user has permission', () => {
    const result = compileSchema(schema, ctxWith('export_data'));
    const variants =
      (result.oneOf as unknown[]) ?? (result.anyOf as unknown[]);
    expect(variants).toHaveLength(2);
  });

  it('removes gated variant when user lacks permission', () => {
    const result = compileSchema(schema, ctxWith());
    // Single variant should be unwrapped from oneOf
    expect(result.oneOf).toBeUndefined();
    expect(result.anyOf).toBeUndefined();
    // Should have the summary variant's properties
    const props = result.properties as Record<string, unknown>;
    expect(props.type).toBeDefined();
    expect(props.count).toBeDefined();
    expect(props.orders).toBeUndefined();
  });
});

describe('compileSchema — no metadata passthrough', () => {
  it('passes schema through unchanged when no __mcp metadata', () => {
    const schema = z.object({
      name: z.string(),
      age: z.number(),
    });
    const result = compileSchema(schema, ctxWith());
    const props = result.properties as Record<string, unknown>;
    expect(props.name).toBeDefined();
    expect(props.age).toBeDefined();
  });
});

describe('compileSchema — dependsOn', () => {
  const schema = z.object({
    workflowId: z.string().optional(),
    step: z.number().dependsOn('workflowId'),
  });

  it('produces dependentRequired in JSON Schema', () => {
    const result = compileSchema(schema, ctxWith());
    expect(result.dependentRequired).toEqual({
      workflowId: ['step'],
    });
  });
});

describe('compileSchema — defaultFor', () => {
  const schema = z.object({
    timezone: z.string().defaultFor('timezone'),
  });

  it('resolves dynamic default from context', () => {
    const result = compileSchema(schema, ctxWith());
    const props = result.properties as Record<string, { default?: unknown }>;
    expect(props.timezone.default).toBe('America/Chicago');
  });

  it('omits default when context returns undefined', () => {
    const ctx: McpAuthContext = {
      can: () => true,
      defaultFor: () => undefined,
    };
    const result = compileSchema(schema, ctx);
    const props = result.properties as Record<string, { default?: unknown }>;
    expect(props.timezone.default).toBeUndefined();
  });
});

describe('compileInputSchema', () => {
  it('ensures type: object on result', () => {
    const schema = z.object({ name: z.string() });
    const result = compileInputSchema(schema, ctxWith());
    expect(result.type).toBe('object');
  });
});
