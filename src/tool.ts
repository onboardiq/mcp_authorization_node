import type { z } from 'zod';
import { compileInputSchema, compileOutputSchema } from './compiler.js';
import type {
  AnyToolDefinition,
  MaterializedTool,
  McpAuthContext,
  ToolDefinition,
} from './types.js';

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
export function defineTool<
  TInput extends z.ZodTypeAny,
  TOutput extends z.ZodTypeAny,
>(def: ToolDefinition<TInput, TOutput>): ToolDefinition<TInput, TOutput> {
  return def;
}

/**
 * Registry that holds tool definitions and materializes them per-user.
 *
 * Materialization = tool-level permission filtering + schema compilation.
 * The result is a set of tools with pre-compiled JSON Schemas tailored
 * to the specific user's permissions.
 */
export class ToolRegistry {
  private tools: AnyToolDefinition[] = [];

  register(...tools: AnyToolDefinition[]): void {
    this.tools.push(...tools);
  }

  /**
   * Materialize tools for a specific user context.
   *
   * 1. Filter out tools the user cannot see (tool-level authorization)
   * 2. Compile input/output schemas with permission-based field filtering
   * 3. Resolve dynamic descriptions
   */
  materialize(ctx: McpAuthContext): MaterializedTool[] {
    const result: MaterializedTool[] = [];

    for (const tool of this.tools) {
      // Tool-level gate
      if (tool.authorization && !ctx.can(tool.authorization)) {
        continue;
      }

      const description =
        typeof tool.description === 'function'
          ? tool.description(ctx)
          : tool.description;

      const inputSchema = compileInputSchema(tool.input, ctx);
      const outputSchema = compileOutputSchema(tool.output, ctx);

      result.push({
        name: tool.name,
        description,
        inputSchema,
        outputSchema,
        handler: tool.handler,
      });
    }

    return result;
  }
}
