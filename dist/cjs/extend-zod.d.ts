import type { z as zType } from 'zod';
import type { McpAuthMetadata } from './types.js';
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
export declare function getMcpMetadata(schema: zType.ZodTypeAny): McpAuthMetadata | undefined;
/** Unwrap wrapper types (Optional, Nullable, Default, Effects) to reach the inner schema */
export declare function unwrapToInner(schema: zType.ZodTypeAny): zType.ZodTypeAny;
/**
 * Resolve __mcp metadata from a schema, checking wrappers if the top level has none.
 * This handles z.string().requires('admin').optional() where the metadata
 * might live on the inner type if preservation didn't propagate.
 */
export declare function resolveMcpMetadata(schema: zType.ZodTypeAny): McpAuthMetadata | undefined;
/**
 * Extend Zod with MCP authorization methods: .requires(), .dependsOn(), .defaultFor()
 *
 * Call once at startup, before defining any schemas:
 *   import { z } from 'zod';
 *   extendZodWithMcpAuth(z);
 */
export declare function extendZodWithMcpAuth(zod: typeof zType): void;
//# sourceMappingURL=extend-zod.d.ts.map