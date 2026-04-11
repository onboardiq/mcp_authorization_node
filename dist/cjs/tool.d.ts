import type { z } from 'zod';
import type { AnyToolDefinition, MaterializedTool, McpAuthContext, ToolDefinition } from './types.js';
/**
 * Define an MCP tool with typed input/output schemas and authorization metadata.
 *
 * This is an identity function that provides full TypeScript inference:
 *
 *   const listOrders = defineTool({
 *     name: 'list_orders',
 *     description: 'List orders',
 *     authorization: 'view_orders',
 *     input: z.object({ status: z.enum(['pending', 'active']) }),
 *     handler: async (params, ctx) => { ... },
 *   });
 */
export declare function defineTool<TInput extends z.ZodTypeAny, TOutput extends z.ZodTypeAny>(def: ToolDefinition<TInput, TOutput>): ToolDefinition<TInput, TOutput>;
/**
 * Registry that holds tool definitions and materializes them per-user.
 *
 * Materialization = tool-level permission filtering + schema compilation.
 * The result is a set of tools with pre-compiled JSON Schemas tailored
 * to the specific user's permissions.
 */
export declare class ToolRegistry {
    private tools;
    register(...tools: AnyToolDefinition[]): void;
    /**
     * Materialize tools for a specific user context.
     *
     * 1. Filter out tools the user cannot see (tool-level authorization)
     * 2. Compile input/output schemas with permission-based field filtering
     * 3. Resolve dynamic descriptions
     */
    materialize(ctx: McpAuthContext): MaterializedTool[];
}
//# sourceMappingURL=tool.d.ts.map