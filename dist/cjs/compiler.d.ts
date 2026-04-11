import type { z } from 'zod';
import type { McpAuthContext } from './types.js';
type JsonSchema = Record<string, unknown>;
/**
 * Compile a Zod schema into a JSON Schema, filtering fields and variants
 * based on the user's permissions.
 *
 * This is the core of schema-level authorization discrimination:
 * different users get different JSON Schemas from the same Zod definition.
 */
export declare function compileSchema(schema: z.ZodTypeAny, ctx: McpAuthContext): JsonSchema;
/**
 * Compile input schema — ensures result is an object schema
 * suitable for MCP tool inputSchema.
 */
export declare function compileInputSchema(schema: z.ZodTypeAny, ctx: McpAuthContext): JsonSchema;
/**
 * Compile output schema, if provided.
 */
export declare function compileOutputSchema(schema: z.ZodTypeAny | undefined, ctx: McpAuthContext): JsonSchema | undefined;
export {};
//# sourceMappingURL=compiler.d.ts.map