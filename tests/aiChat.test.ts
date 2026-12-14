import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() } }));

const ai = vi.hoisted(() => ({ invokeAI: vi.fn(), streamAI: vi.fn() }));
vi.mock('../src/main/ai/langGraph', () => ({
  ...ai,
  resolveActivePersona: () => undefined,
  hasScriptedAnswer: () => false,
}));
vi.mock('../src/main/ai/deepAgent', () => ({ ALLOW_DEEP_AGENTS: false, invokeDeepAgent: vi.fn(), streamDeepAgent: vi.fn() }));
vi.mock('../src/main/ai/usageTracker', () => ({ recordUsage: vi.fn() }));

import type { BaseMessage } from '@langchain/core/messages';
import { gatherConversationHistory, handleAskAI, saveThinking, startChatTurn } from '../src/main/ai/aiUtil';
import type { PreprocessResult } from '../src/main/ai/promptPreprocess';
import { createItemData } from '../src/shared/types';
import { readIndexYaml } from '../src/main/indexFile';
import {
  chatFileName, isLastPrompt, isThinkFile, lastChatTurn, listChatTurns, nextChatOrdinal, parseChatFileName,
} from '../src/shared/ai/aiPatterns';

let root: string;

function write(name: string, content = ''): string {
  const filePath = path.join(root, name);
  fs.writeFileSync(filePath, content);
  return filePath;
}

const read = (name: string) => fs.readFileSync(path.join(root, name), 'utf8');
const visibleFiles = () => fs.readdirSync(root).filter((n) => !n.startsWith('.')).sort();
const indexOrder = async () => (await readIndexYaml(root))?.files.map((f) => f.name);

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-chat-test-'));
  ai.invokeAI.mockReset().mockResolvedValue({ content: 'answer' });
  ai.streamAI.mockReset();
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('chat file names', () => {
  it('round-trips each role, zero-padded to three digits', () => {
    expect(chatFileName('human', 1)).toBe('HUMAN-001.md');
    expect(chatFileName('ai', 42)).toBe('AI-042.md');
    expect(chatFileName('think', 1000)).toBe('THINK-1000.md');
    expect(parseChatFileName('THINK-1000.md')).toEqual({ role: 'think', ordinal: 1000 });
  });

  it.each(['HUMAN.md', 'AI.md', 'HUMAN-1.md', 'HUMAN-001.txt', 'human-001.md', 'MY-AI-001.md', 'AI-001.md.attach', 'HUMAN-001 (copy).md'])(
    'does not recognize %s',
    (name) => expect(parseChatFileName(name)).toBeNull(),
  );

  it('numbers across all three roles and ignores other files and gaps', () => {
    expect(nextChatOrdinal([])).toBe(1);
    expect(nextChatOrdinal(['notes-900.md', 'HUMAN-001.md', 'AI-002.md', 'THINK-003.md'])).toBe(4);
    expect(nextChatOrdinal(['HUMAN-001.md', 'AI-007.md'])).toBe(8);
  });

  it('orders turns by number, not by name or input order, and leaves out THINK files', () => {
    const names = ['AI-1000.md', 'HUMAN-999.md', 'THINK-003.md', 'AI-002.md', 'photo.png', 'HUMAN-001.md'];
    expect(listChatTurns(names).map((t) => t.name)).toEqual(['HUMAN-001.md', 'AI-002.md', 'HUMAN-999.md', 'AI-1000.md']);
    expect(lastChatTurn(names)?.name).toBe('AI-1000.md');
    expect(lastChatTurn(['photo.png'])).toBeNull();
  });

  it('only the final, unanswered prompt is the last prompt', () => {
    const names = ['HUMAN-001.md', 'AI-002.md', 'HUMAN-003.md'];
    expect(isLastPrompt(names, 'HUMAN-003.md')).toBe(true);
    expect(isLastPrompt(names, 'HUMAN-001.md')).toBe(false);
    expect(isLastPrompt(names, 'AI-002.md')).toBe(false);
    expect(isLastPrompt(['HUMAN-001.md', 'AI-002.md'], 'HUMAN-001.md')).toBe(false);
    // Deleting only the answer leaves its THINK file, which must not block a retry.
    expect(isLastPrompt(['HUMAN-001.md', 'THINK-003.md'], 'HUMAN-001.md')).toBe(true);
  });

  it('recognizes THINK files, which start collapsed unlike other Markdown', () => {
    expect(createItemData('/c/THINK-003.md', 'THINK-003.md', false, 0).isExpanded).toBe(false);
    expect(createItemData('/c/AI-002.md', 'AI-002.md', false, 0).isExpanded).toBe(true);
    expect(isThinkFile('THINK-003.md')).toBe(true);
    expect(isThinkFile('AI-003.md')).toBe(false);
  });
});

describe('gatherConversationHistory', () => {
  const historyOf = async (filePath: string) =>
    (await gatherConversationHistory(filePath)).map((m) => [m.type, m.content]);

  it('returns prior turns oldest first, without the prompt, THINK files or later turns', async () => {
    write('HUMAN-001.md', 'q1');
    write('AI-002.md', 'a1');
    write('THINK-003.md', 'hmm');
    const current = write('HUMAN-004.md', 'q2');
    write('AI-005.md', 'a2');
    write('notes.md', 'unrelated');

    expect(await historyOf(current)).toEqual([['human', 'q1'], ['ai', 'a1']]);
  });

  it('follows the numbers even when .INDEX.yaml lists the files in another order', async () => {
    write('HUMAN-001.md', 'q1');
    write('AI-002.md', 'a1');
    const current = write('HUMAN-003.md', 'q2');
    write('.INDEX.yaml', 'files:\n  - name: AI-002.md\n  - name: HUMAN-003.md\n  - name: HUMAN-001.md\n');

    expect(await historyOf(current)).toEqual([['human', 'q1'], ['ai', 'a1']]);
  });

  it('is empty for the first prompt and skips blank turns', async () => {
    const first = write('HUMAN-001.md', '  \n');
    expect(await historyOf(first)).toEqual([]);
    expect(await historyOf(write('HUMAN-002.md', 'q'))).toEqual([]);
  });
});

describe('startChatTurn', () => {
  it('turns a plain folder into a document with the prompt last', async () => {
    write('zebra.png', 'x');
    const result = await startChatTurn(root, 'new');
    expect(result).toEqual({ filePath: path.join(root, 'HUMAN-001.md') });
    expect(read('HUMAN-001.md')).toBe('');
    expect(await indexOrder()).toEqual(['zebra.png', 'HUMAN-001.md']);
  });

  it('keeps the order of a folder that is already a document', async () => {
    write('b.md', 'b');
    write('a.md', 'a');
    write('.INDEX.yaml', 'files:\n  - name: b.md\n  - name: a.md\n');
    await startChatTurn(root, 'new');
    expect(await indexOrder()).toEqual(['b.md', 'a.md', 'HUMAN-001.md']);
  });

  it.each(['HUMAN-001.md', 'AI-002.md'])('refuses a new chat when %s exists, changing nothing', async (name) => {
    write(name, 'x');
    const result = await startChatTurn(root, 'new');
    expect('error' in result && result.error).toContain(name);
    expect(fs.readdirSync(root)).toEqual([name]);
  });

  it('continues with the next number after the answer and its reasoning', async () => {
    write('HUMAN-001.md', 'q');
    write('AI-002.md', 'a');
    write('THINK-003.md', 't');
    expect(await startChatTurn(root, 'continue')).toEqual({ filePath: path.join(root, 'HUMAN-004.md') });
    expect((await indexOrder())?.at(-1)).toBe('HUMAN-004.md');
  });

  it('continues in the last prompt when it has not been answered', async () => {
    write('HUMAN-001.md', 'draft');
    expect(await startChatTurn(root, 'continue')).toEqual({ filePath: path.join(root, 'HUMAN-001.md') });
    expect(visibleFiles()).toEqual(['HUMAN-001.md']);
    expect(read('HUMAN-001.md')).toBe('draft');
  });

  it('refuses a folder whose index is corrupt, creating nothing', async () => {
    write('.INDEX.yaml', 'files: [unclosed');
    const result = await startChatTurn(root, 'new');
    expect('error' in result && result.index?.corruptIndex).toBe(true);
    expect(visibleFiles()).toEqual([]);
    expect(read('.INDEX.yaml')).toBe('files: [unclosed');
  });
});

describe('handleAskAI', () => {
  const noStream = null;
  const callbacks = { onChunk: vi.fn(), onThinkingChunk: vi.fn(), onToolCall: vi.fn() };

  it('appends the answer to the end of the document, and returns its reasoning unsaved', async () => {
    const prompt = write('HUMAN-001.md', 'q');
    write('later.png', 'x');
    write('.INDEX.yaml', 'files:\n  - name: HUMAN-001.md\n  - name: later.png\n');
    ai.invokeAI.mockResolvedValue({ content: 'the answer', thinking: 'because' });

    const result = await handleAskAI('q', prompt, noStream);
    expect(result).toMatchObject({ outputPath: path.join(root, 'AI-002.md'), thinking: 'because' });
    expect(read('AI-002.md')).toBe('the answer');
    expect(visibleFiles()).toEqual(['AI-002.md', 'HUMAN-001.md', 'later.png']);
    expect(await indexOrder()).toEqual(['HUMAN-001.md', 'later.png', 'AI-002.md']);
  });

  it('saves the reasoning after the answer when asked to', async () => {
    const prompt = write('HUMAN-001.md', 'q');
    await handleAskAI('q', prompt, noStream);
    expect(await saveThinking(path.join(root, 'AI-002.md'), 'because')).toMatchObject({ success: true });
    expect(read('THINK-003.md')).toBe('because');
    expect(await indexOrder()).toEqual(['HUMAN-001.md', 'AI-002.md', 'THINK-003.md']);
  });

  it('makes a hand-made chat folder a document, in conversation order', async () => {
    const prompt = write('HUMAN-001.md', 'q');
    await handleAskAI('q', prompt, noStream);
    expect(await indexOrder()).toEqual(['HUMAN-001.md', 'AI-002.md']);
  });

  it('refuses a prompt that already has a later turn', async () => {
    const prompt = write('HUMAN-001.md', 'q');
    write('AI-002.md', 'a');
    expect(await handleAskAI('q', prompt, noStream)).toHaveProperty('error');
    expect(ai.invokeAI).not.toHaveBeenCalled();
    expect(visibleFiles()).toEqual(['AI-002.md', 'HUMAN-001.md']);
  });

  it('takes the next free number when a file appears while the AI is answering', async () => {
    const prompt = write('HUMAN-001.md', 'q');
    ai.invokeAI.mockImplementation(async () => {
      write('AI-002.md', 'written by a tool');
      return { content: 'the answer' };
    });
    const result = await handleAskAI('q', prompt, noStream);
    expect('outputPath' in result && path.basename(result.outputPath)).toBe('AI-003.md');
    expect(read('AI-002.md')).toBe('written by a tool');
  });

  it('leaves the folder untouched when the request fails or is cancelled before any text', async () => {
    const prompt = write('HUMAN-001.md', 'q');
    ai.streamAI.mockRejectedValueOnce(new Error('boom'));
    await expect(handleAskAI('q', prompt, callbacks)).rejects.toThrow('boom');

    const controller = new AbortController();
    ai.streamAI.mockImplementationOnce(async () => {
      controller.abort();
      return { content: '' };
    });
    expect(await handleAskAI('q', prompt, callbacks, controller.signal)).toHaveProperty('error');
    expect(fs.readdirSync(root)).toEqual(['HUMAN-001.md']);
  });

  it('keeps a partial answer when cancelled midway, marked as interrupted', async () => {
    const prompt = write('HUMAN-001.md', 'q');
    const controller = new AbortController();
    ai.streamAI.mockImplementationOnce(async () => {
      controller.abort();
      return { content: 'half an ans' };
    });
    await handleAskAI('q', prompt, callbacks, controller.signal);
    expect(read('AI-002.md')).toMatch(/^half an ans[\s\S]*interrupted by user/);
  });

  it('re-attaches the folder image but no chat files for #file:* on a later prompt', async () => {
    write('HUMAN-001.md', 'first\n#file:*');
    write('AI-002.md', 'a1');
    write('pic.png', 'binary');
    write('data.txt', 'some data');
    const prompt = write('HUMAN-003.md', 'again\n#file:*');
    write('.INDEX.yaml', 'files: []\n');

    await handleAskAI('again\n#file:*', prompt, noStream);
    const [sent, history] = ai.invokeAI.mock.calls[0] as [PreprocessResult, BaseMessage[]];
    expect(sent.images.map((i) => i.fileName)).toEqual(['pic.png']);
    expect(sent.text.match(/<file path="[^"]+"/g)).toEqual(['<file path="data.txt"']);
    expect(history.map((m) => m.type)).toEqual(['human', 'ai']);
    expect(history[0]!.content).not.toContain('a1');
  });
});
