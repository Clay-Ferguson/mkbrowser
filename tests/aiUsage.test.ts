/**
 * Verifies that all four AI invocation paths report token usage summed over
 * every model call a request makes, not just the last one. Runs the real
 * LangGraph / Deep Agents graphs against a fake chat model that plays back a
 * fixed list of replies, so no LLM is involved.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { AIMessage, type BaseMessage } from '@langchain/core/messages';
import type { ChatResult } from '@langchain/core/outputs';

const { state } = vi.hoisted(() => ({ state: { agenticMode: true, replies: [] as unknown[] } }));

/** Chat model that returns the next queued reply on each call. */
class FakeModel extends BaseChatModel {
  _llmType() { return 'fake'; }
  bindTools() { return this; }
  _generate(_messages: BaseMessage[]): Promise<ChatResult> {
    const message = state.replies.shift() as AIMessage | undefined;
    if (!message) return Promise.reject(new Error('FakeModel ran out of replies'));
    return Promise.resolve({ generations: [{ text: message.text, message }] });
  }
}

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' } }));
vi.mock('../src/shared/logUtil', () => ({
  logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock('../src/main/configMgr', () => ({ getConfig: () => ({ agenticMode: state.agenticMode }) }));
vi.mock('../src/main/ai/aiModel', () => ({
  createChatModel: () => new FakeModel({}),
  getActiveModelConfig: () => ({ provider: 'OPENAI', model: 'fake' }),
}));
vi.mock('../src/main/ai/tools', async () => {
  const { tool } = await import('@langchain/core/tools');
  const { z } = await import('zod');
  return { aiTools: [tool(() => 'ok', { name: 'noop', description: 'Does nothing', schema: z.object({}) })] };
});

import { invokeAI, streamAI } from '../src/main/ai/langGraph';
import { invokeDeepAgent, streamDeepAgent } from '../src/main/ai/deepAgent';

function reply(content: string, input: number, output: number, toolCall?: { name: string; args: Record<string, unknown> }) {
  return new AIMessage({
    content,
    tool_calls: toolCall ? [{ ...toolCall, id: `call-${input}`, type: 'tool_call' }] : [],
    usage_metadata: { input_tokens: input, output_tokens: output, total_tokens: input + output },
  });
}

const prompt = { text: 'question', images: [] };
const callbacks = { onChunk: () => {}, onThinkingChunk: () => {}, onToolCall: () => {} };

const paths = [
  { name: 'invokeAI', run: () => invokeAI(prompt) },
  { name: 'streamAI', run: () => streamAI(prompt, [], callbacks) },
  { name: 'invokeDeepAgent', run: () => invokeDeepAgent(prompt) },
  { name: 'streamDeepAgent', run: () => streamDeepAgent(prompt, [], callbacks) },
];

beforeEach(() => {
  state.agenticMode = true;
  state.replies = [];
});

describe.each(paths)('token usage — $name', ({ run }) => {
  it('sums usage across a tool loop', async () => {
    state.replies = [
      reply('', 100, 10, { name: 'noop', args: {} }),
      reply('', 200, 20, { name: 'noop', args: {} }),
      reply('done', 300, 30),
    ];
    const result = await run();
    expect(state.replies).toHaveLength(0);
    expect(result.usage).toEqual({ input_tokens: 600, output_tokens: 60, total_tokens: 660 });
  });

  it('reports a single call unchanged', async () => {
    state.agenticMode = false;
    state.replies = [reply('done', 100, 10)];
    expect((await run()).usage).toEqual({ input_tokens: 100, output_tokens: 10, total_tokens: 110 });
  });
});

describe.each(paths.slice(2))('token usage with a sub-agent — $name', ({ run }) => {
  it('includes the calls the sub-agent makes', async () => {
    state.replies = [
      reply('', 100, 10, { name: 'task', args: { description: 'look', subagent_type: 'general-purpose' } }),
      reply('sub-agent result', 1000, 100),
      reply('done', 300, 30),
    ];
    const result = await run();
    expect(state.replies).toHaveLength(0);
    expect(result.usage).toEqual({ input_tokens: 1400, output_tokens: 140, total_tokens: 1540 });
  });
});
