import { describe, it, expect, beforeAll } from 'vitest';
import { z } from 'zod';
import { extendZodWithMcpAuth, getMcpMetadata, resolveMcpMetadata } from '../src/extend-zod.js';

beforeAll(() => {
  extendZodWithMcpAuth(z);
});

describe('extendZodWithMcpAuth', () => {
  it('is idempotent — calling twice does not double-wrap', () => {
    extendZodWithMcpAuth(z);
    extendZodWithMcpAuth(z);
    const schema = z.string().requires('admin');
    expect(getMcpMetadata(schema)).toEqual({ requires: 'admin' });
  });
});

describe('.requires()', () => {
  it('stores requires in _def.__mcp', () => {
    const schema = z.string().requires('admin');
    expect(getMcpMetadata(schema)).toEqual({ requires: 'admin' });
  });

  it('works on number', () => {
    const schema = z.number().requires('finance');
    expect(getMcpMetadata(schema)?.requires).toBe('finance');
  });

  it('works on boolean', () => {
    const schema = z.boolean().requires('toggle_feature');
    expect(getMcpMetadata(schema)?.requires).toBe('toggle_feature');
  });

  it('works on enum', () => {
    const schema = z.enum(['a', 'b']).requires('picker');
    expect(getMcpMetadata(schema)?.requires).toBe('picker');
  });

  it('works on object (for union variant gating)', () => {
    const schema = z.object({ id: z.string() }).requires('export');
    expect(getMcpMetadata(schema)?.requires).toBe('export');
  });

  it('works on array', () => {
    const schema = z.array(z.string()).requires('bulk');
    expect(getMcpMetadata(schema)?.requires).toBe('bulk');
  });
});

describe('.dependsOn()', () => {
  it('stores dependsOn in _def.__mcp', () => {
    const schema = z.number().dependsOn('workflow_id');
    expect(getMcpMetadata(schema)).toEqual({ dependsOn: 'workflow_id' });
  });
});

describe('.defaultFor()', () => {
  it('stores defaultForKey in _def.__mcp', () => {
    const schema = z.string().defaultFor('timezone');
    expect(getMcpMetadata(schema)).toEqual({ defaultForKey: 'timezone' });
  });
});

describe('chaining', () => {
  it('preserves all metadata when chaining extension methods', () => {
    const schema = z.string().requires('admin').dependsOn('parent');
    expect(getMcpMetadata(schema)).toEqual({
      requires: 'admin',
      dependsOn: 'parent',
    });
  });
});

describe('metadata preservation through modifiers', () => {
  it('survives .optional()', () => {
    const schema = z.string().requires('admin').optional();
    expect(resolveMcpMetadata(schema)?.requires).toBe('admin');
  });

  it('survives .nullable()', () => {
    const schema = z.string().requires('admin').nullable();
    expect(resolveMcpMetadata(schema)?.requires).toBe('admin');
  });

  it('survives .default()', () => {
    const schema = z.string().requires('admin').default('hello');
    expect(resolveMcpMetadata(schema)?.requires).toBe('admin');
  });

  it('survives .describe()', () => {
    const schema = z.string().requires('admin').describe('A field');
    expect(resolveMcpMetadata(schema)?.requires).toBe('admin');
  });

  it('survives chained .optional().describe()', () => {
    const schema = z.string().requires('admin').optional().describe('desc');
    expect(resolveMcpMetadata(schema)?.requires).toBe('admin');
  });
});
