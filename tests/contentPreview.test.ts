/**
 * readContentPreviews — the main-process reader behind the Search Results
 * Content column. See: (USER_GUIDE.md#search-results)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readContentPreviews } from '../src/main/contentPreview';

let dir: string;
const file = (name: string) => path.join(dir, name);

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mkb-content-preview-'));
  fs.writeFileSync(file('note.md'), '---\ntitle: x\n---\n\n# My Note\nbody\n');
  fs.writeFileSync(file('plain.TXT'), '  > quoted first line\nsecond\n');
  fs.writeFileSync(file('empty.md'), '\n\n---\n');
  fs.writeFileSync(file('data.json'), '{"a": "not previewed"}');
  // A large file: only its start is read, and its first line still comes back.
  fs.writeFileSync(file('big.txt'), 'Big first line\n' + 'x'.repeat(1024 * 1024));
});

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('readContentPreviews', () => {
  it('returns the first text line of each .md/.txt file, keyed by path', async () => {
    const previews = await readContentPreviews([
      file('note.md'), file('plain.TXT'), file('empty.md'), file('data.json'), file('big.txt'), file('missing.md'),
    ]);
    expect(previews).toEqual({
      [file('note.md')]: 'My Note',
      [file('plain.TXT')]: 'quoted first line',
      [file('big.txt')]: 'Big first line',
    });
  });

  it('returns an empty map for no paths', async () => {
    expect(await readContentPreviews([])).toEqual({});
  });
});
