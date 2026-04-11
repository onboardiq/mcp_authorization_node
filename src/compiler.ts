import type { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { resolveMcpMetadata } from './extend-zod.js';
import type { McpAuthContext, McpAuthMetadata } from './types.js';

type JsonSchema = Record<string, unknown>;

/**
 * Permission map entry — records what auth metadata exists at each
 * position in the Zod schema tree.
 */
interface PermissionEntry {
  metadata: McpAuthMetadata;
  /** Index in a union's options array, if this entry is for a union variant */
  variantIndex?: number;
}

/**
 * Build a map of JSON Schema paths to their MCP auth metadata
 * by walking the Zod schema tree.
 */
function buildPermissionMap(
  schema: z.ZodTypeAny,
  path: string = '',
): Map<string, PermissionEntry> {
  const map = new Map<string, PermissionEntry>();
  const def = schema._def;

  switch (def.typeName) {
    case 'ZodObject': {
      const shape =
        typeof def.shape === 'function' ? def.shape() : def.shape;
      for (const [key, fieldSchema] of Object.entries(
        shape as Record<string, z.ZodTypeAny>,
      )) {
        const meta = resolveMcpMetadata(fieldSchema);
        const fieldPath = path ? `${path}.${key}` : key;
        if (meta) {
          map.set(fieldPath, { metadata: meta });
        }
        // Recurse into nested objects/unions
        buildPermissionMap(fieldSchema, fieldPath).forEach((v, k) =>
          map.set(k, v),
        );
      }
      break;
    }

    case 'ZodUnion':
    case 'ZodDiscriminatedUnion': {
      const options: z.ZodTypeAny[] = def.options;
      for (let i = 0; i < options.length; i++) {
        const meta = resolveMcpMetadata(options[i]);
        const variantPath = `${path}__variant_${i}`;
        if (meta) {
          map.set(variantPath, { metadata: meta, variantIndex: i });
        }
        // Recurse into variant
        buildPermissionMap(options[i], variantPath).forEach((v, k) =>
          map.set(k, v),
        );
      }
      break;
    }

    case 'ZodArray': {
      buildPermissionMap(def.type, `${path}[]`).forEach((v, k) =>
        map.set(k, v),
      );
      break;
    }

    case 'ZodOptional':
    case 'ZodNullable': {
      const meta = resolveMcpMetadata(schema);
      if (meta && path) {
        map.set(path, { metadata: meta });
      }
      buildPermissionMap(def.innerType, path).forEach((v, k) =>
        map.set(k, v),
      );
      break;
    }

    case 'ZodDefault': {
      buildPermissionMap(def.innerType, path).forEach((v, k) =>
        map.set(k, v),
      );
      break;
    }

    case 'ZodEffects': {
      buildPermissionMap(def.schema, path).forEach((v, k) =>
        map.set(k, v),
      );
      break;
    }
  }

  return map;
}

/**
 * Prune an object schema's properties based on permission checks.
 * Modifies the schema in place for efficiency.
 */
function pruneObjectProperties(
  jsonSchema: JsonSchema,
  permissionMap: Map<string, PermissionEntry>,
  ctx: McpAuthContext,
  path: string,
): void {
  const properties = jsonSchema.properties as
    | Record<string, JsonSchema>
    | undefined;
  if (!properties) return;

  const required = (jsonSchema.required as string[] | undefined) ?? [];
  const removedKeys: string[] = [];
  const dependentRequired: Record<string, string[]> = {};

  for (const key of Object.keys(properties)) {
    const fieldPath = path ? `${path}.${key}` : key;
    const entry = permissionMap.get(fieldPath);

    if (entry?.metadata.requires && !ctx.can(entry.metadata.requires)) {
      removedKeys.push(key);
      continue;
    }

    // Apply dynamic defaults
    if (entry?.metadata.defaultForKey && ctx.defaultFor) {
      const defaultValue = ctx.defaultFor(entry.metadata.defaultForKey);
      if (defaultValue !== undefined) {
        properties[key].default = defaultValue;
      }
    }

    // Collect dependentRequired
    if (entry?.metadata.dependsOn) {
      const dep = entry.metadata.dependsOn;
      if (!removedKeys.includes(dep)) {
        if (!dependentRequired[dep]) dependentRequired[dep] = [];
        dependentRequired[dep].push(key);
      }
    }

    // Recurse into nested objects
    if (properties[key].properties) {
      pruneObjectProperties(properties[key], permissionMap, ctx, fieldPath);
    }

    // Recurse into nested unions
    if (properties[key].oneOf || properties[key].anyOf) {
      pruneUnionVariants(properties[key], permissionMap, ctx, fieldPath);
    }
  }

  // Remove unauthorized fields
  for (const key of removedKeys) {
    delete properties[key];
  }

  // Update required array
  if (removedKeys.length > 0) {
    const filtered = required.filter((r) => !removedKeys.includes(r));
    if (filtered.length > 0) {
      jsonSchema.required = filtered;
    } else {
      delete jsonSchema.required;
    }
  }

  // Remove dependentRequired entries that reference removed fields
  for (const [dep, fields] of Object.entries(dependentRequired)) {
    dependentRequired[dep] = fields.filter(
      (f) => !removedKeys.includes(f),
    );
    if (dependentRequired[dep].length === 0) {
      delete dependentRequired[dep];
    }
  }

  if (Object.keys(dependentRequired).length > 0) {
    jsonSchema.dependentRequired = dependentRequired;
  }
}

/**
 * Prune union variants (oneOf/anyOf) based on permission checks.
 */
function pruneUnionVariants(
  jsonSchema: JsonSchema,
  permissionMap: Map<string, PermissionEntry>,
  ctx: McpAuthContext,
  path: string,
): void {
  const unionKey = jsonSchema.oneOf ? 'oneOf' : 'anyOf';
  const variants = jsonSchema[unionKey] as JsonSchema[] | undefined;
  if (!variants) return;

  // Find which variant indices should be removed
  const indicesToRemove = new Set<number>();
  for (const [entryPath, entry] of permissionMap.entries()) {
    if (
      entryPath.startsWith(`${path}__variant_`) &&
      entry.variantIndex !== undefined &&
      entry.metadata.requires &&
      !ctx.can(entry.metadata.requires)
    ) {
      indicesToRemove.add(entry.variantIndex);
    }
  }

  if (indicesToRemove.size === 0) {
    // Still recurse into variant objects for nested filtering
    for (const variant of variants) {
      if (variant.properties) {
        pruneObjectProperties(variant, permissionMap, ctx, path);
      }
    }
    return;
  }

  const filtered = variants.filter((_, i) => !indicesToRemove.has(i));

  if (filtered.length === 0) {
    // All variants removed — fallback to empty object
    delete jsonSchema[unionKey];
    jsonSchema.type = 'object';
  } else if (filtered.length === 1) {
    // Single variant — unwrap from oneOf
    delete jsonSchema[unionKey];
    delete jsonSchema.discriminator;
    Object.assign(jsonSchema, filtered[0]);
  } else {
    jsonSchema[unionKey] = filtered;
  }
}

/**
 * Compile a Zod schema into a JSON Schema, filtering fields and variants
 * based on the user's permissions.
 *
 * This is the core of schema-level authorization discrimination:
 * different users get different JSON Schemas from the same Zod definition.
 */
export function compileSchema(
  schema: z.ZodTypeAny,
  ctx: McpAuthContext,
): JsonSchema {
  // Phase 1: Build permission map from Zod tree
  const permissionMap = buildPermissionMap(schema);

  // Phase 2: Convert to JSON Schema via zod-to-json-schema
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore — CJS build hits TS2589 (excessive type depth) on this generic
  const jsonSchema: JsonSchema = zodToJsonSchema(schema, {
    target: 'jsonSchema7',
    $refStrategy: 'none',
  });

  // Remove $schema wrapper — MCP expects bare schema
  delete jsonSchema.$schema;

  // Phase 3: Prune based on permissions
  if (jsonSchema.properties) {
    pruneObjectProperties(jsonSchema, permissionMap, ctx, '');
  }

  if (jsonSchema.oneOf || jsonSchema.anyOf) {
    pruneUnionVariants(jsonSchema, permissionMap, ctx, '');
  }

  return jsonSchema;
}

/**
 * Compile input schema — ensures result is an object schema
 * suitable for MCP tool inputSchema.
 */
export function compileInputSchema(
  schema: z.ZodTypeAny,
  ctx: McpAuthContext,
): JsonSchema {
  const result = compileSchema(schema, ctx);
  if (!result.type) {
    result.type = 'object';
  }
  return result;
}

/**
 * Compile output schema, if provided.
 */
export function compileOutputSchema(
  schema: z.ZodTypeAny | undefined,
  ctx: McpAuthContext,
): JsonSchema | undefined {
  if (!schema) return undefined;
  return compileSchema(schema, ctx);
}
