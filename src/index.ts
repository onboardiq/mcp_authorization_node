// Zod extension
export {
  extendZodWithMcpAuth,
  getMcpMetadata,
  resolveMcpMetadata,
  unwrapToInner,
} from './extend-zod.js';

// Schema compiler
export {
  compileSchema,
  compileInputSchema,
  compileOutputSchema,
} from './compiler.js';

// Tool definition and registry
export { defineTool, ToolRegistry } from './tool.js';

// Server factory
export { createRequestHandler } from './server.js';

// Transport helpers
export { handleMcpRequest, mcpAuthMiddleware } from './transport.js';

// Types
export type {
  McpAuthContext,
  McpAuthMetadata,
  ToolDefinition,
  AnyToolDefinition,
  MaterializedTool,
  McpAuthServerOptions,
} from './types.js';
