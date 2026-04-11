import type { z as zType } from 'zod';
import type { McpAuthMetadata } from './types.js';

// Module augmentation — adds __mcp metadata and extension methods to all Zod types
declare module 'zod' {
  interface ZodTypeDef {
    __mcp?: McpAuthMetadata;
  }
  interface ZodType {
    /** Gate this field/variant — removed from schema if user lacks permission */
    requires(permission: string): this;
    /** This field is only required when the named field is present */
    dependsOn(field: string): this;
    /** Resolve a dynamic default from McpAuthContext.defaultFor(key) */
    defaultFor(key: string): this;
  }
}

/** Extract __mcp metadata from a Zod schema, if present */
export function getMcpMetadata(
  schema: zType.ZodTypeAny,
): McpAuthMetadata | undefined {
  return schema._def.__mcp;
}

/** Unwrap wrapper types (Optional, Nullable, Default, Effects) to reach the inner schema */
export function unwrapToInner(schema: zType.ZodTypeAny): zType.ZodTypeAny {
  const def = schema._def;
  if (def.typeName === 'ZodOptional' || def.typeName === 'ZodNullable') {
    return unwrapToInner(def.innerType);
  }
  if (def.typeName === 'ZodDefault') {
    return unwrapToInner(def.innerType);
  }
  if (def.typeName === 'ZodEffects') {
    return unwrapToInner(def.schema);
  }
  return schema;
}

/**
 * Resolve __mcp metadata from a schema, checking wrappers if the top level has none.
 * This handles z.string().requires('admin').optional() where the metadata
 * might live on the inner type if preservation didn't propagate.
 */
export function resolveMcpMetadata(
  schema: zType.ZodTypeAny,
): McpAuthMetadata | undefined {
  return getMcpMetadata(schema) ?? getMcpMetadata(unwrapToInner(schema));
}

/**
 * Preserve __mcp metadata through Zod modifier methods that return new instances.
 * Follows the exact pattern from @asteasolutions/zod-to-openapi.
 */
function preserveMetadataFromModifier(
  zod: typeof zType,
  modifier: string,
): void {
  const proto = zod.ZodType.prototype as any;
  const original = proto[modifier];
  proto[modifier] = function (this: zType.ZodTypeAny, ...args: unknown[]) {
    const result = original.apply(this, args);
    if (this._def.__mcp) {
      result._def.__mcp = this._def.__mcp;
    }
    return result;
  };
}

/**
 * Extend Zod with MCP authorization methods: .requires(), .dependsOn(), .defaultFor()
 *
 * Call once at startup, before defining any schemas:
 *   import { z } from 'zod';
 *   extendZodWithMcpAuth(z);
 */
export function extendZodWithMcpAuth(zod: typeof zType): void {
  if (typeof (zod.ZodType.prototype as any).requires !== 'undefined') {
    return; // Already extended — idempotent
  }

  zod.ZodType.prototype.requires = function (permission: string) {
    const result = new (this as any).constructor({
      ...this._def,
      __mcp: { ...this._def.__mcp, requires: permission },
    });
    return result;
  };

  zod.ZodType.prototype.dependsOn = function (field: string) {
    const result = new (this as any).constructor({
      ...this._def,
      __mcp: { ...this._def.__mcp, dependsOn: field },
    });
    return result;
  };

  zod.ZodType.prototype.defaultFor = function (key: string) {
    const result = new (this as any).constructor({
      ...this._def,
      __mcp: { ...this._def.__mcp, defaultForKey: key },
    });
    return result;
  };

  // Preserve __mcp through modifiers that clone the schema
  preserveMetadataFromModifier(zod, 'optional');
  preserveMetadataFromModifier(zod, 'nullable');
  preserveMetadataFromModifier(zod, 'default');
  preserveMetadataFromModifier(zod, 'transform');
  preserveMetadataFromModifier(zod, 'refine');
  preserveMetadataFromModifier(zod, 'describe');
}
