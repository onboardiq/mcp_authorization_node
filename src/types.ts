import type { z } from 'zod';
import type { IncomingMessage } from 'node:http';

/**
 * User-facing context contract. Apps implement this to bridge their
 * auth system into schema-level authorization.
 *
 * For wx-system, the shim is:
 *   { can: (action) => checkRoleAuthorizedAction(jwt.authzRoleUuid, action) }
 */
export interface McpAuthContext {
  /** Check if the current user has a permission / capability */
  can(permission: string): boolean;
  /** Resolve a dynamic default value for a schema field */
  defaultFor?(key: string): unknown;
}

/** Metadata stored in ZodTypeDef.__mcp by the Zod extension methods */
export interface McpAuthMetadata {
  /** Permission required to see this field/variant */
  requires?: string;
  /** Field name this field depends on (generates dependentRequired) */
  dependsOn?: string;
  /** Key for dynamic defaults resolved from McpAuthContext.defaultFor() */
  defaultForKey?: string;
}

/** Tool definition before registration — what developers write */
export interface ToolDefinition<
  TInput extends z.ZodTypeAny = z.ZodTypeAny,
  TOutput extends z.ZodTypeAny = z.ZodTypeAny,
> {
  name: string;
  description: string | ((ctx: McpAuthContext) => string);
  /** Tool-level permission gate — entire tool hidden if user lacks this */
  authorization?: string;
  input: TInput;
  output?: TOutput;
  handler: (
    params: z.infer<TInput>,
    ctx: McpAuthContext,
  ) => unknown | Promise<unknown>;
}

/** Type-erased tool definition for arrays and registries */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyToolDefinition = ToolDefinition<any, any>;

/** Tool after schema compilation for a specific user */
export interface MaterializedTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  handler: (
    params: unknown,
    ctx: McpAuthContext,
  ) => unknown | Promise<unknown>;
}

/** Options for creating an MCP auth server */
export interface McpAuthServerOptions {
  name: string;
  version: string;
  tools: AnyToolDefinition[];
  contextBuilder: (
    req: IncomingMessage,
  ) => McpAuthContext | Promise<McpAuthContext>;
}
