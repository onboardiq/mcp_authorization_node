"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMcpMetadata = getMcpMetadata;
exports.unwrapToInner = unwrapToInner;
exports.resolveMcpMetadata = resolveMcpMetadata;
exports.extendZodWithMcpAuth = extendZodWithMcpAuth;
/** Extract __mcp metadata from a Zod schema, if present */
function getMcpMetadata(schema) {
    return schema._def.__mcp;
}
/** Unwrap wrapper types (Optional, Nullable, Default, Effects) to reach the inner schema */
function unwrapToInner(schema) {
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
function resolveMcpMetadata(schema) {
    return getMcpMetadata(schema) ?? getMcpMetadata(unwrapToInner(schema));
}
/**
 * Preserve __mcp metadata through Zod modifier methods that return new instances.
 * Follows the exact pattern from @asteasolutions/zod-to-openapi.
 */
function preserveMetadataFromModifier(zod, modifier) {
    const proto = zod.ZodType.prototype;
    const original = proto[modifier];
    proto[modifier] = function (...args) {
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
function extendZodWithMcpAuth(zod) {
    if (typeof zod.ZodType.prototype.requires !== 'undefined') {
        return; // Already extended — idempotent
    }
    zod.ZodType.prototype.requires = function (permission) {
        const result = new this.constructor({
            ...this._def,
            __mcp: { ...this._def.__mcp, requires: permission },
        });
        return result;
    };
    zod.ZodType.prototype.dependsOn = function (field) {
        const result = new this.constructor({
            ...this._def,
            __mcp: { ...this._def.__mcp, dependsOn: field },
        });
        return result;
    };
    zod.ZodType.prototype.defaultFor = function (key) {
        const result = new this.constructor({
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
//# sourceMappingURL=extend-zod.js.map