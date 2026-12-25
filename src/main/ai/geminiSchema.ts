import { ChatGoogleGenerativeAI } from '@langchain/google-genai';

/**
 * Makes tool parameter schemas acceptable to Gemini.
 *
 * Gemini takes a tool's parameters as its own `Schema` type, a subset of JSON Schema, and
 * answers 400 to the whole request if any tool holds a keyword it doesn't know. LangChain
 * passes on whatever JSON Schema zod generates, and deepagents' built-in `grep` tool uses two
 * things outside the subset: `type: ["string", "null"]` and `exclusiveMinimum`. Without this,
 * every Gemini request in Agentic Mode fails.
 *
 * The supported fields are those of `Schema` in Google's API description:
 * https://generativelanguage.googleapis.com/$discovery/rest?version=v1beta
 */

type JsonSchema = Record<string, unknown>;

/** Every field of Gemini's `Schema` type; anything else makes it reject the request. */
const GEMINI_SCHEMA_FIELDS = new Set([
  'type', 'format', 'title', 'description', 'nullable', 'enum', 'default', 'example',
  'items', 'minItems', 'maxItems',
  'properties', 'required', 'propertyOrdering', 'minProperties', 'maxProperties',
  'minimum', 'maximum', 'minLength', 'maxLength', 'pattern', 'anyOf',
]);

function isSchema(value: unknown): value is JsonSchema {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Rewrites a JSON Schema using only the fields Gemini knows: a list of types becomes one type
 * (plus `nullable`) or an `anyOf`, exclusive bounds become inclusive ones, and any other
 * unsupported keyword is dropped. Those only narrow what the model may send, and each tool
 * validates its own input anyway.
 */
export function toGeminiSchema(schema: JsonSchema): JsonSchema {
  const out: JsonSchema = {};
  for (const [key, value] of Object.entries(schema)) {
    if (!GEMINI_SCHEMA_FIELDS.has(key)) continue;
    if (key === 'properties' && isSchema(value)) {
      // The keys in here are parameter names, not schema keywords.
      out[key] = Object.fromEntries(Object.entries(value).map(([name, sub]) => [name, isSchema(sub) ? toGeminiSchema(sub) : sub]));
    } else if (key === 'items' && isSchema(value)) {
      out[key] = toGeminiSchema(value);
    } else if (key === 'anyOf' && Array.isArray(value)) {
      out[key] = value.map((sub: unknown) => (isSchema(sub) ? toGeminiSchema(sub) : sub));
    } else {
      out[key] = value;
    }
  }

  if (Array.isArray(schema.type)) {
    const types = schema.type.filter((type) => type !== 'null');
    if (types.length < schema.type.length) out.nullable = true;
    if (types.length === 1) {
      out.type = types[0];
    } else {
      delete out.type;
      out.anyOf = types.map((type: unknown) => ({ type }));
    }
  }

  // The smallest integer above an exclusive bound is one more; for other numbers the bound
  // itself is the closest an inclusive one can get.
  const step = schema.type === 'integer' ? 1 : 0;
  if (typeof schema.exclusiveMinimum === 'number') out.minimum ??= schema.exclusiveMinimum + step;
  if (typeof schema.exclusiveMaximum === 'number') out.maximum ??= schema.exclusiveMaximum - step;
  return out;
}

/** `ChatGoogleGenerativeAI`, sending tool parameters in the form Gemini accepts. */
export class GeminiChatModel extends ChatGoogleGenerativeAI {
  override invocationParams(options?: this['ParsedCallOptions']): ReturnType<ChatGoogleGenerativeAI['invocationParams']> {
    const params = super.invocationParams(options);
    for (const tool of params.tools ?? []) {
      if (!('functionDeclarations' in tool)) continue;
      tool.functionDeclarations = tool.functionDeclarations?.map((declaration) => (declaration.parameters
        ? { ...declaration, parameters: toGeminiSchema({ ...declaration.parameters }) as unknown as typeof declaration.parameters }
        : declaration));
    }
    return params;
  }
}
