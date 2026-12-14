/**
 * Centralized special filenames and naming conventions used across both the
 * main process and the renderer. Keeping these in one place avoids typo-prone
 * duplication of the conventions (attachment folders, the document index)
 * throughout the codebase. AI conversation file names are in ai/aiPatterns.ts.
 *
 * This module intentionally has no imports so it is safe to use from either
 * the main process or the renderer.
 */

/**
 * Suffix marking a hidden attachment folder (e.g. `foo.md.attach`).
 *
 * See: (file_attachments.md#naming-convention)
 * See: (USER_GUIDE.md#how-attachments-work)
 */
export const ATTACH_SUFFIX = '.attach';

/**
 * Hidden file that marks a folder as a Document Mode "document" and stores entry ordering.
 *
 * See: (document_mode.md#the-indexyaml-file)
 * See: (USER_GUIDE.md#enabling-document-mode)
 */
export const INDEX_FILENAME = '.INDEX.yaml';
