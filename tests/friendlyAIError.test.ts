/**
 * Unit tests for friendlyAIError in src/main/ai/aiUtil.ts: an authentication
 * failure must name the active model and the API-key variable it uses.
 */
import os from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AIModelConfig } from '../src/shared/shared';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() } }));

const mockGetConfig = vi.fn<() => unknown>();
vi.mock('../src/main/configMgr', () => ({
  getConfig: () => mockGetConfig(),
}));

import { friendlyAIError } from '../src/main/ai/aiUtil';

function model(name: string, provider: AIModelConfig['provider']): AIModelConfig {
  return { name, provider, model: `${name}-id`, inputPer1M: 0, outputPer1M: 0, vision: true };
}

const MODELS = [model('Claude Haiku', 'ANTHROPIC'), model('GPT-5', 'OPENAI'), model('Gemini Flash Lite', 'GOOGLE')];

beforeEach(() => {
  mockGetConfig.mockReturnValue({ aiModel: 'Gemini Flash Lite', aiModels: MODELS });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('friendlyAIError authentication failures', () => {
  it.each([
    ['Claude Haiku', 'ANTHROPIC_API_KEY'],
    ['GPT-5', 'OPENAI_API_KEY'],
    ['Gemini Flash Lite', 'GOOGLE_API_KEY'],
  ])('names %s and says %s is not set', (aiModel, keyVar) => {
    mockGetConfig.mockReturnValue({ aiModel, aiModels: MODELS });
    vi.stubEnv(keyVar, '');
    const message = friendlyAIError(new Error('401 Unauthorized'));
    expect(message).toContain(`"${aiModel}"`);
    expect(message).toContain(`${keyVar} environment variable is not set`);
  });

  it('says the key was rejected when one is set, without revealing it', () => {
    vi.stubEnv('GOOGLE_API_KEY', 'test-value');
    const message = friendlyAIError(new Error('API key not valid'));
    expect(message).toContain('"Gemini Flash Lite"');
    expect(message).toContain('the API key in GOOGLE_API_KEY was rejected');
    expect(message).not.toContain('test-value');
  });

  it('still returns a message when no model is active', () => {
    mockGetConfig.mockReturnValue({});
    expect(friendlyAIError(new Error('401'))).toMatch(/^AI authentication failed/);
  });

  it('leaves other errors unchanged', () => {
    expect(friendlyAIError(new Error('connect ECONNREFUSED'))).toBe(
      'Could not reach the AI service — check your network connection.',
    );
  });
});

describe('friendlyAIError server errors', () => {
  const llamaMessage = 'image input is not supported - hint: if this is unexpected, you may need to provide the mmproj';

  it('shows the explanation from an OpenAI-style response body', () => {
    const error = Object.assign(new Error(`500 ${llamaMessage}`), { status: 500, error: { code: 500, message: llamaMessage } });
    expect(friendlyAIError(error)).toBe(`The AI service reported an error: ${llamaMessage}`);
  });

  it('shows the explanation from an Anthropic-style response body', () => {
    const body = { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } };
    const error = Object.assign(new Error(`529 ${JSON.stringify(body)}`), { status: 529, error: body });
    expect(friendlyAIError(error)).toBe('The AI service reported an error: Overloaded');
  });

  it('falls back to the message when there is no response body', () => {
    expect(friendlyAIError(new Error('503 Service Unavailable'))).toBe('The AI service reported an error: 503 Service Unavailable');
  });
});

describe('friendlyAIError connection failures', () => {
  it('names the address of a model with its own Base URL', () => {
    const local = { ...model('Local', 'OPENAI'), baseUrl: 'http://127.0.0.1:8080/v1' };
    mockGetConfig.mockReturnValue({ aiModel: 'Local', aiModels: [local] });
    expect(friendlyAIError(new Error('Connection error.'))).toBe(
      'Could not reach the AI service at http://127.0.0.1:8080/v1 — check that the server is running.',
    );
  });
});
