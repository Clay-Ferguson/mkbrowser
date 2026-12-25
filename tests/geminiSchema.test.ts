/**
 * Gemini rejects a whole request if a tool's parameters use a JSON Schema keyword outside its own
 * subset, so `GeminiChatModel` rewrites them. The schemas here are the ones zod and deepagents
 * generate today; the last test runs a real zod schema through the real LangChain model class.
 */
import { describe, it, expect } from 'vitest';
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { GeminiChatModel, toGeminiSchema } from '../src/main/ai/geminiSchema';

describe('toGeminiSchema', () => {
  it('turns a type list into one type, nullable when null is allowed', () => {
    expect(toGeminiSchema({ type: ['string', 'null'], description: 'd', default: null }))
      .toEqual({ type: 'string', nullable: true, description: 'd', default: null });
    expect(toGeminiSchema({ type: ['string', 'number'] })).toEqual({ anyOf: [{ type: 'string' }, { type: 'number' }] });
  });

  it('turns exclusive bounds into inclusive ones, without overriding an existing bound', () => {
    expect(toGeminiSchema({ type: 'integer', exclusiveMinimum: 0, exclusiveMaximum: 10 })).toEqual({ type: 'integer', minimum: 1, maximum: 9 });
    expect(toGeminiSchema({ type: 'number', exclusiveMinimum: 0 })).toEqual({ type: 'number', minimum: 0 });
    expect(toGeminiSchema({ type: 'integer', exclusiveMinimum: 0, minimum: 5 })).toEqual({ type: 'integer', minimum: 5 });
  });

  it('drops unsupported keywords at every level, but never a parameter that shares their name', () => {
    expect(toGeminiSchema({
      type: 'object',
      additionalProperties: false,
      properties: {
        const: { type: 'string', const: 'x' },
        list: { type: 'array', items: { type: ['integer', 'null'], multipleOf: 2 } },
        either: { anyOf: [{ type: 'integer', exclusiveMinimum: 0 }, { type: 'null' }] },
      },
      required: ['const'],
    })).toEqual({
      type: 'object',
      properties: {
        const: { type: 'string' },
        list: { type: 'array', items: { type: 'integer', nullable: true } },
        either: { anyOf: [{ type: 'integer', minimum: 1 }, { type: 'null' }] },
      },
      required: ['const'],
    });
  });

  it('leaves a schema Gemini already accepts as it is', () => {
    const schema = { type: 'object', properties: { path: { type: 'string', description: 'd', default: '/' }, mode: { type: 'string', enum: ['a', 'b'] } }, required: ['path'] };
    expect(toGeminiSchema(schema)).toEqual(schema);
  });
});

describe('GeminiChatModel', () => {
  it('sends tool parameters in the form Gemini accepts', () => {
    const search = tool(() => '', {
      name: 'search',
      description: 'd',
      schema: z.object({ glob: z.string().nullable(), max: z.number().int().positive().nullable() }),
    });
    const model = new GeminiChatModel({ model: 'gemini-3-pro', apiKey: 'test-key' });
    const sent = JSON.stringify(model.invocationParams({ tools: [search] } as never).tools);
    expect(sent).toContain('"name":"search"');
    expect(sent).toContain('"glob"');
    expect(sent).not.toMatch(/"type":\[|exclusiveMinimum|additionalProperties|\$schema/);
  });
});
