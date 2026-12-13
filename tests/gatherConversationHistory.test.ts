import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() } }));

import { gatherConversationHistory, gatherThreadEntries } from '../src/main/ai/aiUtil';

let root: string;

/** Writes a turn file into `root/<folder>`, creating the folder, and returns the folder's path. */
function writeTurn(folder: string, fileName: 'HUMAN.md' | 'AI.md', content: string): string {
  const dir = path.join(root, folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, fileName), content);
  return dir;
}

async function historyOf(folder: string): Promise<[string, unknown][]> {
  const history = await gatherConversationHistory(folder);
  return history.map((m) => [m.type, m.content]);
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'gather-history-test-'));
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('gatherConversationHistory', () => {
  it('returns prior turns oldest first, excluding the current prompt', async () => {
    writeTurn('chat', 'HUMAN.md', 'q1');
    writeTurn('chat/A', 'AI.md', 'a1');
    writeTurn('chat/A/H', 'HUMAN.md', 'q2');
    writeTurn('chat/A/H/A', 'AI.md', 'a2');
    const current = writeTurn('chat/A/H/A/H', 'HUMAN.md', 'q3');

    expect(await historyOf(current)).toEqual([
      ['human', 'q1'],
      ['ai', 'a1'],
      ['human', 'q2'],
      ['ai', 'a2'],
    ]);
  });

  it('ignores an unrelated HUMAN.md above the chat on the first prompt', async () => {
    writeTurn('.', 'HUMAN.md', '');
    const current = writeTurn('chat', 'HUMAN.md', 'q1');

    expect(await historyOf(current)).toEqual([]);
  });

  it('ignores an unrelated HUMAN.md above the chat on a follow-up, matching the thread view', async () => {
    writeTurn('.', 'HUMAN.md', 'some other chat');
    writeTurn('chat', 'HUMAN.md', 'q1');
    writeTurn('chat/A', 'AI.md', 'a1');
    const current = writeTurn('chat/A/H', 'HUMAN.md', 'q2');

    expect(await historyOf(current)).toEqual([
      ['human', 'q1'],
      ['ai', 'a1'],
    ]);

    const thread = await gatherThreadEntries(current);
    expect(thread.entries.map((e) => path.relative(root, e.filePath))).toEqual([
      'chat/HUMAN.md',
      'chat/A/AI.md',
      'chat/A/H/HUMAN.md',
    ]);
  });
});
