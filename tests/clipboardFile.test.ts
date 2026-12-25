import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';

const clipboard = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('electron', () => ({ clipboard }));
vi.mock('../src/renderer/api', () => ({ api: {}, getApi: () => undefined }));

import { parseFileUriList, readClipboardFilePaths } from '../src/main/clipboardFiles';
import { clipboardFileExt, defaultPastedFileName, normalizePastedFileName } from '../src/renderer/clipboardFile';
import { imageExtForMime } from '../src/renderer/clipboard';

describe('parseFileUriList', () => {
  it('reads the paths of a text/uri-list', () => {
    expect(parseFileUriList('file:///home/me/report.pdf\r\nfile:///home/me/b.png\r\n')).toEqual([
      '/home/me/report.pdf',
      '/home/me/b.png',
    ]);
  });

  it('skips the gnome-copied-files header line', () => {
    expect(parseFileUriList('copy\nfile:///tmp/a.txt')).toEqual(['/tmp/a.txt']);
    expect(parseFileUriList('cut\nfile:///tmp/a.txt')).toEqual(['/tmp/a.txt']);
  });

  it('decodes percent-encoded characters', () => {
    expect(parseFileUriList('file:///home/me/My%20Report.pdf')).toEqual(['/home/me/My Report.pdf']);
  });

  it('skips comments, blanks, non-file URIs and trailing NULs', () => {
    expect(parseFileUriList('# comment\n\nhttps://example.com/x.png\nfile:///tmp/a.png\0')).toEqual(['/tmp/a.png']);
  });

  it('returns nothing for plain text', () => {
    expect(parseFileUriList('just some text')).toEqual([]);
  });
});

describe('readClipboardFilePaths', () => {
  const GNOME = 'electron application/osclipboard;format="x-special/gnome-copied-files"';
  let dir: string;
  let file: string;
  const uri = (p: string) => pathToFileURL(p).href;
  /** Puts one clipboard item offering `formats` (MIME type → text) on the mock clipboard. */
  const offer = (formats: Record<string, string>) => clipboard.read.mockResolvedValue([{
    types: Object.keys(formats),
    getType: (type: string) => type in formats
      ? Promise.resolve(new Blob([formats[type]!]))
      : Promise.reject(new Error(`no ${type}`)),
  }]);

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mkb-clipboard-'));
    file = path.join(dir, 'My é File.txt');
    fs.writeFileSync(file, 'x');
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('reads text/uri-list, leaving out folders and missing files', async () => {
    offer({ 'text/uri-list': [dir, file, path.join(dir, 'gone.txt')].map(uri).join('\r\n') });
    expect(await readClipboardFilePaths()).toEqual([file]);
  });

  it('falls back to the GNOME format', async () => {
    offer({ 'text/plain': file, [GNOME]: `copy\n${uri(file)}` });
    expect(await readClipboardFilePaths()).toEqual([file]);
  });

  it('is empty for an empty clipboard and one without files', async () => {
    clipboard.read.mockResolvedValue([]);
    expect(await readClipboardFilePaths()).toEqual([]);
    offer({ 'text/plain': uri(file) });
    expect(await readClipboardFilePaths()).toEqual([]);
  });

  it('is empty when the clipboard cannot be read', async () => {
    clipboard.read.mockRejectedValue(new Error('denied'));
    expect(await readClipboardFilePaths()).toEqual([]);
  });
});

describe('imageExtForMime', () => {
  it('maps known image types and defaults to .png', () => {
    expect(imageExtForMime('image/jpeg')).toBe('.jpg');
    expect(imageExtForMime('image/gif')).toBe('.gif');
    expect(imageExtForMime('image/webp')).toBe('.webp');
    expect(imageExtForMime('image/png')).toBe('.png');
    expect(imageExtForMime('image/x-unknown')).toBe('.png');
  });
});

describe('defaultPastedFileName / clipboardFileExt', () => {
  const blob = new Blob([]);

  it('suggests just the extension for image bytes', () => {
    const file = { kind: 'image' as const, blob, ext: '.png' };
    expect(defaultPastedFileName(file)).toBe('.png');
    expect(clipboardFileExt(file)).toBe('.png');
  });

  it("suggests a copied file's own name, minus any id it carries", () => {
    const file = { kind: 'path' as const, sourcePath: '/docs/report--3D6B20DDF.pdf' };
    expect(defaultPastedFileName(file)).toBe('report.pdf');
    expect(clipboardFileExt(file)).toBe('.pdf');
  });

  it('gives no extension for a name without one', () => {
    expect(clipboardFileExt({ kind: 'path', sourcePath: '/docs/Makefile' })).toBe('');
    expect(clipboardFileExt({ kind: 'path', sourcePath: '/docs/.bashrc' })).toBe('');
  });
});

describe('normalizePastedFileName', () => {
  const TIMESTAMP_PNG = /^\d{4}-\d{2}-\d{2}--\d{2}-\d{2}-\d{2}-\d{3}\.png$/;

  it('keeps a typed name, trimmed', () => {
    expect(normalizePastedFileName('  diagram.png ', '.png')).toBe('diagram.png');
  });

  it('keeps a name typed without the suggested extension', () => {
    expect(normalizePastedFileName('diagram', '.png')).toBe('diagram');
  });

  it('falls back to a timestamp name when blank or just the extension', () => {
    expect(normalizePastedFileName('   ', '.png')).toMatch(TIMESTAMP_PNG);
    expect(normalizePastedFileName('.png', '.png')).toMatch(TIMESTAMP_PNG);
  });
});
