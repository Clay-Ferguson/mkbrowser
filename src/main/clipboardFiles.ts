import { clipboard, type ClipboardItem } from 'electron';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { logger } from '../shared/logUtil';

/**
 * Reads the paths of files copied in the OS file manager (Nautilus, Dolphin, Explorer,
 * Finder…), for the editor's "Create & Paste File". Chromium's `navigator.clipboard` only
 * exposes text and image bytes to the renderer, so this has to go through Electron's
 * main-process clipboard.
 *
 * See: (USER_GUIDE.md#inserting-links-to-other-files)
 */

/**
 * The local paths named by a `text/uri-list` (or GNOME's `x-special/gnome-copied-files`,
 * which is the same list after a `copy`/`cut` header line). Comment lines (`#…`), the
 * header, blank lines and non-`file:` URIs are skipped. Pure, for testability.
 */
export function parseFileUriList(text: string): string[] {
  const paths: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\0/g, '').trim();
    if (!line.startsWith('file://')) continue;
    try {
      paths.push(fileURLToPath(line));
    } catch {
      // Not a local file URL (e.g. file://host/...) — skip it.
    }
  }
  return paths;
}

/** The copied-files format on every platform: Electron maps it to the native one on Windows and macOS. */
const URI_LIST = 'text/uri-list';
/** GNOME's own copied-files format, for programs that offer only this one. */
const GNOME_COPIED_FILES = 'electron application/osclipboard;format="x-special/gnome-copied-files"';

/** The clipboard's content in `format` as text, or '' when it isn't offered. */
async function readClipboardFormat(items: ClipboardItem[], format: typeof URI_LIST | typeof GNOME_COPIED_FILES): Promise<string> {
  const item = items.find(({ types }) => types.includes(format));
  return item ? (await item.getType(format)).text() : '';
}

/** The raw copied-file paths on the clipboard. */
async function readRawClipboardPaths(): Promise<string[]> {
  const items = await clipboard.read();
  const uriList = parseFileUriList(await readClipboardFormat(items, URI_LIST));
  if (uriList.length > 0) return uriList;
  return parseFileUriList(await readClipboardFormat(items, GNOME_COPIED_FILES));
}

/**
 * Resolves to the paths of the regular files copied to the clipboard in the OS file
 * manager, in clipboard order — empty when there are none (folders are left out). Never
 * rejects.
 */
export async function readClipboardFilePaths(): Promise<string[]> {
  let candidates: string[];
  try {
    candidates = await readRawClipboardPaths();
  } catch (err) {
    logger.warn('Failed to read copied files from the clipboard:', err);
    return [];
  }
  const files: string[] = [];
  for (const candidate of candidates) {
    const stat = await fs.promises.stat(candidate).catch(() => null);
    if (stat?.isFile()) files.push(candidate);
  }
  return files;
}
