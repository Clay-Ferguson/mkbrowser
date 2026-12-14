import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ saveThinking: vi.fn(), setAppError: vi.fn(), aiConfig: { saveChainOfThought: true } }));
vi.mock('../src/renderer/api', () => ({
  api: { saveThinking: mocks.saveThinking },
  ipcErrorMessage: (err: unknown) => (err as Error).message,
}));
vi.mock('../src/renderer/directoryLoader', () => ({ refreshDirectory: vi.fn() }));
vi.mock('../src/store', () => ({
  getAiConfig: () => mocks.aiConfig,
  navigateToBrowserPath: vi.fn(),
  setAppError: mocks.setAppError,
  setPendingEditFile: vi.fn(),
}));

import { saveThinkingIfEnabled } from '../src/renderer/aiChatOp';

describe('saveThinkingIfEnabled', () => {
  beforeEach(() => {
    mocks.saveThinking.mockReset().mockResolvedValue(undefined);
    mocks.setAppError.mockReset();
    mocks.aiConfig.saveChainOfThought = true;
  });

  it('saves the reasoning when the setting is on', async () => {
    await saveThinkingIfEnabled('/c/AI-002.md', 'because');
    expect(mocks.saveThinking).toHaveBeenCalledWith('/c/AI-002.md', 'because');
  });

  it('saves nothing when the setting is off, or there is no reasoning', async () => {
    await saveThinkingIfEnabled('/c/AI-002.md', undefined);
    await saveThinkingIfEnabled('/c/AI-002.md', '');
    mocks.aiConfig.saveChainOfThought = false;
    await saveThinkingIfEnabled('/c/AI-002.md', 'because');
    expect(mocks.saveThinking).not.toHaveBeenCalled();
  });

  it('reports a failure instead of rejecting, so the answer is still shown', async () => {
    mocks.saveThinking.mockRejectedValue(new Error('disk full'));
    await saveThinkingIfEnabled('/c/AI-002.md', 'because');
    expect(mocks.setAppError).toHaveBeenCalledWith(expect.stringContaining('disk full'));
  });
});
