import { type TagCategory, compareTagNames, isAllTagCategory, isTagPath, TAG_PATH_SEPARATOR, TAG_SEGMENT_PATTERN } from '../../shared/tagUtil';
import { cellKey } from '../table/editableTableModel';

/**
 * Pure model for the Tags Editor (TagsEditorView): converts the loaded hashtag
 * categories to an id-keyed editor model and back, and validates it before
 * save. Kept free of React so it can be unit tested.
 */

export interface EditorTag {
  id: string;
  name: string;
  description: string;
}

export interface EditorCategory {
  id: string;
  name: string;
  tags: EditorTag[];
}

// Stable per-row keys for the editor's local model; only need to be unique within a session.
function newId() { return crypto.randomUUID(); }

/** A new, empty tag row. */
export function newEditorTag(): EditorTag {
  return { id: newId(), name: '', description: '' };
}

/** A new, empty category row. */
export function newEditorCategory(): EditorCategory {
  return { id: newId(), name: '', tags: [] };
}

/**
 * Convert loaded tag data into the editor model: assign row ids and flatten
 * multi-line descriptions to single lines. Inverse of toTagCategories.
 */
export function fromLoaded(categories: TagCategory[]): EditorCategory[] {
  return categories.map((cat) => ({
    id: newId(),
    name: cat.name,
    tags: cat.tags.map((t) => ({
      id: newId(),
      name: t.tag,
      description: t.description.replace(/\n/g, ' ').trim(),
    })),
  }));
}

/**
 * Convert the editor model back to the persisted shape: trim each tag name and
 * drop the editor-only row ids. Inverse of fromLoaded.
 */
export function toTagCategories(editor: EditorCategory[]): TagCategory[] {
  return editor.map((cat) => ({
    name: cat.name,
    tags: cat.tags.map((t) => ({
      tag: t.name.trim(),
      description: t.description,
    })),
  }));
}

/**
 * Sort each category's tags alphabetically by (trimmed) name. Applied on load and
 * on Save only — never while editing, so rows don't jump around under the user.
 */
export function sortTags(cats: EditorCategory[]): EditorCategory[] {
  return cats.map((cat) => ({
    ...cat,
    tags: [...cat.tags].sort((a, b) => compareTagNames(a.name.trim(), b.name.trim())),
  }));
}

/**
 * Drop tag rows whose name and description are both blank (e.g. a tag the user
 * added but never filled in), so they're silently discarded on Save instead of
 * failing validation. A blank name with a description is kept and rejected by validate.
 */
export function dropBlankTags(cats: EditorCategory[]): EditorCategory[] {
  return cats.map((cat) => ({
    ...cat,
    tags: cat.tags.filter((t) => t.name.trim() !== '' || t.description.trim() !== ''),
  }));
}

/**
 * The problem with a non-empty, trimmed tag name's dotted (hierarchical) form, or null.
 * Dotted names are only allowed in the "all" category, and every segment must be a valid
 * hashtag (no empty segments as in `a..b`, `.a` or `a.`). Plain names are not checked.
 *
 * See: (USER_GUIDE.md#hierarchical-tags)
 */
export function tagPathProblem(name: string, isAll: boolean): string | null {
  if (!isTagPath(name)) return null;
  if (!isAll) return `"${name}": dotted (hierarchical) tag names are only allowed in the ALL category.`;
  const segments = name.split(TAG_PATH_SEPARATOR).map((s) => s.trim());
  if (segments.some((s) => !TAG_SEGMENT_PATTERN.test(s))) {
    return `"${name}": each part of a dotted tag name must start with a letter and contain only letters, digits, "_" or "-".`;
  }
  return null;
}

/**
 * Returns the first validation problem as a user-facing message, or null when the
 * categories are valid: names must be non-empty and unique, both for categories
 * and for the tags within each category, and dotted tag names must pass
 * tagPathProblem. Expects fully blank tags to have been removed already (see dropBlankTags).
 *
 * See: (USER_GUIDE.md#managing-your-hashtag-library-tags-editor)
 */
export function validate(cats: EditorCategory[]): string | null {
  const catNames = cats.map((c) => c.name.trim());
  if (catNames.some((n) => n === '')) return 'Category names cannot be empty.';
  if (new Set(catNames).size !== catNames.length) return 'Category names must be unique.';
  for (const cat of cats) {
    const tagNames = cat.tags.map((t) => t.name.trim());
    if (tagNames.some((n) => n === '')) return `Tags in "${cat.name}" that have a description need a name.`;
    if (new Set(tagNames).size !== tagNames.length) return `Duplicate tag names in category "${cat.name}".`;
    const isAll = isAllTagCategory(cat.name.trim());
    for (const n of tagNames) {
      const problem = tagPathProblem(n, isAll);
      if (problem) return problem;
    }
  }
  return null;
}

/** Column id of the tag-name column in the Tags editor's table (TagsEditorView). */
export const TAG_NAME_COLUMN = 'name';

/**
 * Per-cell validation messages for one category's tags, for the Tags editor's
 * table to draw inline, keyed by `cellKey` of each offending name cell. Applies
 * the same tag rules as `validate`: a tag with a description needs a name,
 * names must be unique within the category, and dotted names must pass
 * tagPathProblem (`categoryName` decides whether the category is ALL). A fully
 * blank row is not flagged, since `dropBlankTags` discards it on Save.
 */
export function tagIssues(tags: EditorTag[], categoryName: string): Map<string, string> {
  const isAll = isAllTagCategory(categoryName.trim());
  const issues = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const t of tags) {
    const name = t.name.trim();
    if (name !== '') counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  for (const t of tags) {
    const name = t.name.trim();
    const key = cellKey({ rowId: t.id, columnId: TAG_NAME_COLUMN });
    if (name === '') {
      if (t.description.trim() !== '') issues.set(key, 'A tag with a description needs a name.');
    } else if ((counts.get(name) ?? 0) > 1) {
      issues.set(key, `Duplicate tag name "${name}".`);
    } else {
      const problem = tagPathProblem(name, isAll);
      if (problem) issues.set(key, problem);
    }
  }
  return issues;
}
