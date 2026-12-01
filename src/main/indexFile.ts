// On-disk format of Document Mode's .INDEX.yaml: schema, parse, serialize, read, write.
// See: (document_mode.md#the-indexyaml-file)

import fs from 'node:fs';
import path from 'node:path';
import { dump } from 'js-yaml';
import { z } from 'zod';
import { loadYaml } from '../shared/yamlUtil';
import { INDEX_FILENAME } from '../shared/specialFiles';
import { writeFileAtomic } from './atomicWrite';
import { logger } from '../shared/logUtil';

/**
 * The ONLY module that knows how the index file is encoded on disk.
 *
 * The encoding itself lives in exactly two functions: {@link parseIndexContent}
 * (text → IndexYaml) and {@link serializeIndex} (IndexYaml → text). Everything
 * else reads through {@link readIndexYaml} / {@link readIndexYamlChecked}, writes
 * through {@link writeIndex}, and only ever sees the in-memory `IndexYaml`.
 * The ordering and reconcile logic is in indexUtil.ts.
 *
 * Locking is not done here: a read-modify-write must hold `withIndexLock`
 * (indexUtil.ts) around both its read and its write.
 */

/**
 * The .INDEX.yaml schema version this build writes and understands.
 *
 * The format carried no version field before this was introduced, so an index
 * without one is by definition the original layout — which is still version 1.
 * That is why a missing `version` *defaults* to 1 rather than being an error:
 * every pre-existing file on disk is a valid version 1 file, and the field is
 * added to it the next time anything rewrites it.
 *
 * The field earns its keep in one direction: a *newer* build that changes the
 * layout bumps this constant, and every build (including this one) refuses to
 * mutate an index declaring a version above its own — see
 * {@link unsupportedVersionError}. Without that guard, an older build would
 * happily rewrite a future file in the old layout and silently destroy whatever
 * the new layout added. Readers are deliberately *not* guarded (see
 * {@link readIndexYaml}): displaying a future file's ordering as best we can is
 * harmless, writing to it is not.
 *
 * See: (document_mode.md#schema-version)
 */
export const CURRENT_INDEX_VERSION = 1;

/**
 * Runtime schema for .INDEX.yaml. The file is plain text on the user's disk that
 * can be hand-edited, synced, merged, or corrupted by external tools, so its
 * parsed contents are untrusted (`js-yaml`'s `load()` returns `unknown`).
 *
 * This schema is the single source of truth: the `IndexEntry` / `IndexOptions` /
 * `IndexYaml` types below are derived from it via `z.infer`, so the runtime
 * validation and the compile-time types can never drift out of sync.
 *
 * Tolerance rules — a corrupt index should degrade cleanly, never throw:
 *  - a missing / non-numeric `version` → CURRENT_INDEX_VERSION (see above)
 *  - a `files` value that isn't an array → empty list
 *  - individual entries that aren't `{ name: string }` → dropped (good ones kept)
 *  - a missing / non-object `options` → empty options
 *
 * See: (document_mode.md#the-indexyaml-file)
 */
const IndexEntrySchema = z.object({
  name: z.string(),
  id: z.string().optional(),
  create_time: z.number().optional(),
  size: z.number().optional(),
});

const IndexYamlSchema = z.object({
  version: z
    .number()
    .int()
    .positive()
    .catch(CURRENT_INDEX_VERSION)
    .default(CURRENT_INDEX_VERSION),
  files: z
    .array(z.unknown())
    .transform((arr) =>
      arr.flatMap((e) => {
        const parsed = IndexEntrySchema.safeParse(e);
        return parsed.success ? [parsed.data] : [];
      }),
    )
    .catch([]),
  options: z.record(z.string(), z.unknown()).catch({}),
});

/**
 * The in-memory representation everything else in the app works with. These are
 * independent of how the file is encoded on disk.
 */
export type IndexEntry = z.infer<typeof IndexEntrySchema>;
export type IndexOptions = z.infer<typeof IndexYamlSchema>['options'];
export type IndexYaml = z.infer<typeof IndexYamlSchema>;

/** Absolute path to the index file for a given directory. */
export function indexPathFor(dirPath: string): string {
  return path.join(dirPath, INDEX_FILENAME);
}

/** Error text of a caught value. */
function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Decodes the text of an index file: the read half of the on-disk encoding.
 * Never throws. Text that can't be parsed, or whose top-level value isn't an
 * object (empty file, a bare scalar, a list), is an `error`; malformed structure
 * below that is normalized away per the schema's tolerance rules. Does not check
 * `version` (see {@link readIndexYamlChecked}).
 */
export function parseIndexContent(
  content: string,
): { status: 'ok'; data: IndexYaml } | { status: 'error'; error: string } {
  let loaded: unknown;
  try {
    loaded = loadYaml(content);
  } catch (err) {
    return { status: 'error', error: errorText(err) };
  }
  const result = IndexYamlSchema.safeParse(loaded);
  return result.success
    ? { status: 'ok', data: result.data }
    : { status: 'error', error: 'top-level YAML value is not an object (empty, scalar, or list document)' };
}

/**
 * Encodes an index as file text: the write half of the on-disk encoding.
 *
 * `lineWidth: -1` disables js-yaml's default 80-column line folding so long
 * filenames are never wrapped, and `noRefs: true` avoids emitting YAML
 * anchors/aliases for duplicate references.
 */
export function serializeIndex(data: IndexYaml): string {
  return dump(data, { indent: 2, lineWidth: -1, noRefs: true });
}

/**
 * Result of {@link readIndexYamlChecked}: distinguishes the ordinary "no index
 * file" case (`absent`) from an index that *exists* but cannot be loaded
 * (`error` — unreadable, malformed YAML, or a top-level value that isn't an
 * object). Mutators need this distinction: creating a fresh index is only safe
 * when the file is certainly absent; on `error` they must refuse to write, since
 * overwriting would destroy user data (ordering) that a hand edit could recover.
 *
 * `content` is the verbatim file text, for {@link writeIndex}'s unchanged check.
 */
export type IndexReadResult =
  | { status: 'ok'; data: IndexYaml; content: string }
  | { status: 'absent' }
  | { status: 'error'; error: string };

/**
 * The refusal message for an index that declares a schema version this build
 * doesn't understand. Phrased as a load failure because that is how every
 * mutator already treats it (corruptIndexFailure → blocking dialog), and the
 * user's remedy is the same: update the app, or fix the file by hand.
 *
 * See: (document_mode.md#schema-version)
 */
function unsupportedVersionError(version: number): string {
  return `declares version ${version}, but this build understands at most version ${CURRENT_INDEX_VERSION}`;
}

/**
 * Reads and parses .INDEX.yaml from dirPath *without* the version check, so both
 * the tolerant reader and the guarded one share exactly one read/parse path.
 * ENOENT is the expected "not Document Mode" case and stays silent; any other
 * failure is logged at warn level.
 */
async function readIndexYamlRaw(dirPath: string): Promise<IndexReadResult> {
  const indexFilePath = indexPathFor(dirPath);
  let content: string;
  try {
    content = await fs.promises.readFile(indexFilePath, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return { status: 'absent' };
    logger.warn(`readIndexYaml: cannot read "${indexFilePath}": ${err}`);
    return { status: 'error', error: errorText(err) };
  }
  const parsed = parseIndexContent(content);
  if (parsed.status === 'error') {
    logger.warn(`readIndexYaml: cannot load "${indexFilePath}": ${parsed.error}`);
    return parsed;
  }
  return { ...parsed, content };
}

/**
 * Reads and parses .INDEX.yaml from dirPath, reporting *why* it couldn't be
 * loaded rather than collapsing every failure to null (see IndexReadResult).
 *
 * This is the reader **every mutator must use**, because it additionally refuses
 * an index whose declared `version` is newer than this build understands
 * (see CURRENT_INDEX_VERSION). Rewriting such a file in the older layout would
 * silently discard whatever the newer layout added, which is the same
 * unrecoverable data loss the corrupt-index refusal exists to prevent.
 *
 * See: (document_mode.md#atomic-serialized-index-updates)
 */
export async function readIndexYamlChecked(dirPath: string): Promise<IndexReadResult> {
  const result = await readIndexYamlRaw(dirPath);
  if (result.status === 'ok' && result.data.version > CURRENT_INDEX_VERSION) {
    const error = unsupportedVersionError(result.data.version);
    logger.warn(`readIndexYamlChecked: "${indexPathFor(dirPath)}" ${error}`);
    return { status: 'error', error };
  }
  return result;
}

/**
 * Reads and parses .INDEX.yaml from dirPath. Returns the validated object, or
 * null if the file doesn't exist or can't be parsed. For read-only callers where
 * "no usable index" is all that matters; mutators must use readIndexYamlChecked
 * instead so an existing-but-unloadable index is never mistaken for a missing one.
 *
 * Deliberately **not** version-guarded: a future-version index still has a
 * `files` list, and ordering the view by it is strictly better than silently
 * falling back to alphabetical. Only *writing* such a file is dangerous, and
 * that path goes through readIndexYamlChecked.
 *
 * See: (document_mode.md#schema-version)
 */
export async function readIndexYaml(dirPath: string): Promise<IndexYaml | null> {
  const result = await readIndexYamlRaw(dirPath);
  return result.status === 'ok' ? result.data : null;
}

/**
 * Writes `data` as dirPath's index file, atomically. Throws on failure. The caller
 * must hold the directory's index lock and have read through
 * {@link readIndexYamlChecked} first.
 *
 * Pass the `content` that read returned as `currentContent` to skip the disk write
 * when the encoded result is identical to it.
 */
export async function writeIndex(
  dirPath: string,
  data: IndexYaml,
  currentContent?: string,
): Promise<void> {
  const newContent = serializeIndex(data);
  if (newContent === currentContent) return;
  await writeFileAtomic(indexPathFor(dirPath), newContent);
}
