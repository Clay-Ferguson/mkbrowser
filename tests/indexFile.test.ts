// Tests for the index file's on-disk encoding (src/main/indexFile.ts). See: (document_mode.md#the-indexyaml-file)
//
// These pin the encoding itself; the ordering/reconcile behaviour built on top of
// it is covered by indexUtil.test.ts.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  CURRENT_INDEX_VERSION,
  indexPathFor,
  parseIndexContent,
  readIndexYamlChecked,
  serializeIndex,
  writeIndex,
  type IndexYaml,
} from '../src/main/indexFile';
import { reconcileIndexedFiles } from '../src/main/indexUtil';

/** Covers every entry shape (id, fingerprint, name-only) plus awkward names. */
const SAMPLE: IndexYaml = {
  version: CURRENT_INDEX_VERSION,
  files: [
    { name: 'Intro.md', id: 'A1B2C3D4E' },
    { name: 'all digits id.md', id: '926986244' },
    { name: 'cover.png', create_time: 1717000000000, size: 0 },
    { name: 'Chapter 1' },
    { name: '2024' },
    { name: 'true' },
    { name: '# not: a "comment".txt' },
    { name: ' leading and trailing ' },
    { name: 'ünïcödé 日本.md' },
    { name: 'line\nbreak.txt' },
    { name: `${'long '.repeat(40)}name.md` },
  ],
  options: { nested: { list: [1, 'two', null] } },
};

describe('serializeIndex / parseIndexContent', () => {
  it('writes the documented layout', () => {
    expect(serializeIndex({ ...SAMPLE, files: SAMPLE.files.slice(0, 4), options: {} })).toBe(
      `version: 1
files:
  - name: Intro.md
    id: A1B2C3D4E
  - name: all digits id.md
    id: '926986244'
  - name: cover.png
    create_time: 1717000000000
    size: 0
  - name: Chapter 1
options: {}
`,
    );
  });

  it('round-trips every entry shape and awkward name without loss', () => {
    expect(parseIndexContent(serializeIndex(SAMPLE))).toEqual({ status: 'ok', data: SAMPLE });
  });

  it('round-trips an empty index', () => {
    const empty: IndexYaml = { version: CURRENT_INDEX_VERSION, files: [], options: {} };
    expect(parseIndexContent(serializeIndex(empty))).toEqual({ status: 'ok', data: empty });
  });

  it.each([
    ['malformed', 'files: [unclosed'],
    ['empty', ''],
    ['scalar', 'just text'],
    ['list', '- a\n- b\n'],
  ])('reports an error, without throwing, for %s content', (_label, content) => {
    expect(parseIndexContent(content).status).toBe('error');
  });

  it('does not itself reject a newer version', () => {
    const data = { ...SAMPLE, version: CURRENT_INDEX_VERSION + 1 };
    expect(parseIndexContent(serializeIndex(data))).toEqual({ status: 'ok', data });
  });
});

describe('index file on disk', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'indexFile-test-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('reads back what writeIndex wrote, along with the verbatim content', async () => {
    await writeIndex(dir, SAMPLE);
    expect(await readIndexYamlChecked(dir)).toEqual({
      status: 'ok',
      data: SAMPLE,
      content: fs.readFileSync(indexPathFor(dir), 'utf8'),
    });
  });

  it('writeIndex skips the write only when the content is unchanged', async () => {
    await writeIndex(dir, SAMPLE, serializeIndex(SAMPLE));
    expect(fs.existsSync(indexPathFor(dir))).toBe(false);
    await writeIndex(dir, SAMPLE, 'something else');
    expect(fs.existsSync(indexPathFor(dir))).toBe(true);
  });

  it('reconcile refuses a corrupt index before touching any file in the folder', async () => {
    // Two files sharing an id would normally get the newer one re-keyed.
    const doc = '---\nid: A1B2C3D4E\n---\nbody\n';
    fs.writeFileSync(path.join(dir, 'a.md'), doc, 'utf8');
    fs.writeFileSync(path.join(dir, 'b.md'), doc, 'utf8');
    fs.writeFileSync(indexPathFor(dir), 'files: [unclosed', 'utf8');

    expect(await reconcileIndexedFiles(dir)).toMatchObject({ success: false, corruptIndex: true });
    expect(fs.readFileSync(path.join(dir, 'a.md'), 'utf8')).toBe(doc);
    expect(fs.readFileSync(path.join(dir, 'b.md'), 'utf8')).toBe(doc);
    expect(fs.readFileSync(indexPathFor(dir), 'utf8')).toBe('files: [unclosed');
  });
});
