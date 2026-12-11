import { loadYaml, dumpYaml } from './yamlUtil';
import { splitFrontMatter, assembleFrontMatter } from './frontMatterUtil';

/** A single hashtag definition. `tag` is the bare tag name as stored in front matter (e.g. `"cooking"`). */
export interface HashtagDefinition {
  tag: string;
  description: string;
}

/**
 * A named group of hashtags as defined in `tags.yaml`.
 *
 * See: (USER_GUIDE.md#category-behavior)
 */
export interface TagCategory {
  name: string;
  tags: HashtagDefinition[];
}

/**
 * True for the special "all" category (case-insensitive): its tags allow multiple
 * selections in TagsPicker and their pills are shown without a category label.
 *
 * See: (USER_GUIDE.md#category-behavior)
 */
export function isAllTagCategory(name: string): boolean {
  return name.toLowerCase() === 'all';
}

/**
 * Separator for hierarchical tag names in the "all" category: a definition named
 * `medical.vaccine` defines two real tags, `medical` and `vaccine`, where the picker
 * only shows `vaccine` once `medical` is selected. Dotted names exist only in
 * `tags.yaml` — front matter only ever receives the individual segments. A `.` can
 * never appear in a real hashtag (see `HASHTAG_REGEX`), so it can't collide with one.
 *
 * See: (USER_GUIDE.md#hierarchical-tags)
 */
export const TAG_PATH_SEPARATOR = '.';

/** Pattern one segment of a dotted (hierarchical) tag name must match: the body of `HASHTAG_REGEX`. */
export const TAG_SEGMENT_PATTERN = /^[a-zA-Z][a-zA-Z0-9_-]*$/;

/** True when a tag definition name is a dotted (hierarchical) path such as `medical.vaccine`. */
export function isTagPath(name: string): boolean {
  return name.includes(TAG_PATH_SEPARATOR);
}

/**
 * Splits a tag definition name into its trimmed, non-empty segments:
 * `medical.vaccine` → `['medical', 'vaccine']`; a plain name → `[name]`.
 *
 * See: (USER_GUIDE.md#hierarchical-tags)
 */
export function splitTagPath(name: string): string[] {
  return name.split(TAG_PATH_SEPARATOR).map(s => s.trim()).filter(s => s !== '');
}

/**
 * The real tag names one definition contributes for a category: every segment of a
 * dotted name in the "all" category, otherwise just the name itself (dotted names
 * are only hierarchical in "all").
 */
export function expandTagSegments(categoryName: string, tagName: string): string[] {
  return isAllTagCategory(categoryName) ? splitTagPath(tagName) : [tagName];
}

/** A tag pill the picker shows: `depth` > 0 means it was revealed by a selected parent. */
export interface TagPill {
  tag: string;
  description: string;
  depth: number;
}

interface TagNode {
  tag: string;
  children: TagNode[];
}

/** Order for tag names wherever tag definitions are listed or persisted: alphabetical, case-insensitive. */
export function compareTagNames(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: 'base' });
}

// Builds the trie of dotted definitions: shared prefixes merge into one node
// (`medical.vaccine` + `medical.appointment` → one `medical` with two children).
function buildTagTree(defs: readonly HashtagDefinition[]): TagNode[] {
  const roots: TagNode[] = [];
  for (const def of defs) {
    let level = roots;
    for (const seg of splitTagPath(def.tag)) {
      let node = level.find(n => n.tag === seg);
      if (!node) {
        node = { tag: seg, children: [] };
        level.push(node);
      }
      level = node.children;
    }
  }
  sortTagTree(roots);
  return roots;
}

function sortTagTree(nodes: TagNode[]): void {
  nodes.sort((a, b) => compareTagNames(a.tag, b.tag));
  for (const n of nodes) sortTagTree(n.children);
}

// Depth-first walk emitting each node, and descending into its children only when
// the node's tag is active. A tag reachable from several parents is emitted once.
function collectVisible(nodes: TagNode[], depth: number, active: ReadonlySet<string>, emitted: Map<string, number>): void {
  for (const node of nodes) {
    if (emitted.has(node.tag)) continue;
    emitted.set(node.tag, depth);
    if (active.has(node.tag)) collectVisible(node.children, depth + 1, active, emitted);
  }
}

// Every tag in the tree with the depth it is first found at, in depth-first order.
function collectAll(nodes: TagNode[], depth: number, out: Map<string, number>): void {
  for (const node of nodes) {
    if (!out.has(node.tag)) out.set(node.tag, depth);
    collectAll(node.children, depth + 1, out);
  }
}

/**
 * The pills the TagsPicker shows for the "all" category, in display order. Root
 * tags are always shown; a child tag is shown right after its parent once the parent
 * is in `activeTags`, to any depth. An active tag whose parent is not selected is
 * still shown (at the end, keeping its sub-tag depth) so it can be unchecked. Each tag's description
 * is the first non-empty one among the definitions whose last segment is that tag.
 *
 * See: (USER_GUIDE.md#hierarchical-tags)
 */
export function visibleTagPills(defs: readonly HashtagDefinition[], activeTags: readonly string[]): TagPill[] {
  const descByTag = new Map<string, string>();
  for (const def of defs) {
    const leaf = splitTagPath(def.tag).at(-1);
    if (leaf !== undefined && def.description && !descByTag.get(leaf)) descByTag.set(leaf, def.description);
  }

  const tree = buildTagTree(defs);
  const active = new Set(activeTags);
  const emitted = new Map<string, number>();
  collectVisible(tree, 0, active, emitted);

  const all = new Map<string, number>();
  collectAll(tree, 0, all);
  for (const [tag, depth] of all) {
    if (active.has(tag) && !emitted.has(tag)) emitted.set(tag, depth);
  }

  return [...emitted].map(([tag, depth]) => ({ tag, description: descByTag.get(tag) ?? '', depth }));
}

/** Tag categories in the order TagsPicker shows them: by name. */
export function sortTagCategories(categories: readonly TagCategory[]): TagCategory[] {
  return [...categories].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The pills TagsPicker shows for one category: the "all" category's hierarchy is
 * resolved against the file's active tags (see visibleTagPills); other categories
 * show every tag flat.
 *
 * See: (USER_GUIDE.md#hierarchical-tags)
 */
export function categoryTagPills(category: TagCategory, activeTags: readonly string[]): TagPill[] {
  if (isAllTagCategory(category.name)) return visibleTagPills(category.tags, activeTags);
  return category.tags.map((def) => ({ tag: def.tag, description: def.description, depth: 0 }));
}

/**
 * A file's tags in the same order TagsPicker shows them, with the same sub-tag depth,
 * for the read-only pills above rendered markdown (PropsDisplay): category by category
 * (sorted by name), each in picker order, so a sub-tag follows its parent. A tag in
 * several categories is listed once, at its first. Tags not defined in tags.yaml come
 * last, sorted.
 *
 * See: (USER_GUIDE.md#hierarchical-tags)
 */
export function orderFileTags(categories: readonly TagCategory[], fileTags: readonly string[]): TagPill[] {
  const fileSet = new Set(fileTags);
  const ordered = new Map<string, TagPill>();
  for (const cat of sortTagCategories(categories)) {
    for (const pill of categoryTagPills(cat, fileTags)) {
      if (fileSet.has(pill.tag) && !ordered.has(pill.tag)) ordered.set(pill.tag, pill);
    }
  }
  const undefinedTags = [...fileSet].filter((t) => !ordered.has(t)).sort((a, b) => a.localeCompare(b));
  return [...ordered.values(), ...undefinedTags.map((tag) => ({ tag, description: '', depth: 0 }))];
}

/** Result of an async tag-loading operation */
export type TagsLoadState =
  | { status: 'loading' }
  | { status: 'loaded'; categories: TagCategory[] };

/**
 * Reports whether a raw YAML string can be parsed by js-yaml. Empty/whitespace
 * front matter counts as parseable (see {@link loadYaml}). Callers use this to
 * refuse a tag edit (and warn the user) rather than silently discarding front
 * matter js-yaml rejects — js-yaml throws on more than malformed syntax (e.g.
 * duplicated mapping keys).
 */
export function isYamlParseable(yamlStr: string): boolean {
  try {
    loadYaml(yamlStr);
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns the tag names in already-parsed front matter's `tags` list, or `[]` when
 * there is no front matter or no `tags` array.
 *
 * See: (USER_GUIDE.md#tag-picker)
 */
export function getTagsFromFrontMatter(parsed: Record<string, unknown> | null): string[] {
  if (!parsed || !Array.isArray(parsed.tags)) return [];
  // Coerce scalar entries (numbers/booleans a user typed unquoted, e.g. `- 2024`)
  // to strings so a tag toggle doesn't silently drop them from the rewritten list.
  // Non-scalar entries (maps/sequences/null) are not meaningful tags and are skipped.
  return parsed.tags
    .filter(t => typeof t === 'string' || typeof t === 'number' || typeof t === 'boolean')
    .map(t => String(t));
}

/** Parses the `tags` array from a raw YAML string, returning the tag names. Returns `[]` on parse error or missing tags. */
export function getTagsFromYaml(yamlStr: string): string[] {
  try {
    return getTagsFromFrontMatter(loadYaml(yamlStr) as Record<string, unknown> | null);
  } catch {
    return [];
  }
}

/**
 * Serialize `tags` back into a YAML string, replacing any existing `tags` key.
 * Tags are stored sorted alphabetically. If `tags` is empty the key is omitted.
 * Returns an empty string when the resulting document would be empty.
 *
 * See: (USER_GUIDE.md#tag-picker)
 */
export function setTagsInYaml(yamlStr: string, tags: string[]): string {
  let parsed: Record<string, unknown>;
  try {
    parsed = (loadYaml(yamlStr) as Record<string, unknown> | null) ?? {};
  } catch {
    // Refuse to edit: return the original string untouched rather than
    // proceeding with `{}`, which would wipe every existing front-matter
    // property. Callers should guard with isYamlParseable() to warn the user.
    return yamlStr;
  }
  if (tags.length > 0) {
    parsed.tags = [...tags].sort((a, b) => a.localeCompare(b));
  } else {
    delete parsed.tags;
  }
  return Object.keys(parsed).length > 0 ? dumpYaml(parsed) : '';
}

/** Removes a tag from a markdown document's front matter, leaving the rest unchanged. */
export function removeTagFromText(text: string, tag: string): string {
  const parts = splitFrontMatter(text);
  if (!parts) return text;
  const updated = getTagsFromYaml(parts.yamlStr).filter(t => t !== tag);
  return assembleFrontMatter(setTagsInYaml(parts.yamlStr, updated), parts.body);
}

/**
 * Inserts a tag into a markdown document's front matter. If the tag is already
 * present the document is returned unchanged. If there is no front matter block
 * one is created containing only the tags list.
 */
export function insertTagIntoText(text: string, tag: string): string {
  const parts = splitFrontMatter(text);
  if (parts) {
    const current = getTagsFromYaml(parts.yamlStr);
    if (current.includes(tag)) return text;
    return assembleFrontMatter(setTagsInYaml(parts.yamlStr, [...current, tag]), parts.body);
  }
  return assembleFrontMatter(`tags:\n  - ${tag}`, text);
}

/**
 * Converts a TagCategory[] back to the canonical tags.yaml YAML string. Categories
 * and the tags within each are written alphabetically by name, whatever their input order.
 *
 * See: (USER_GUIDE.md#managing-your-hashtag-library-tags-editor)
 */
export function serializeTagsToYaml(categories: TagCategory[]): string {
  const hashtags: Record<string, Record<string, { description: string }>> = {};
  for (const cat of sortTagCategories(categories)) {
    const catMap: Record<string, { description: string }> = {};
    hashtags[cat.name] = catMap;
    const sortedTags = [...cat.tags].sort((a, b) => compareTagNames(a.tag, b.tag));
    for (const tag of sortedTags) {
      const desc = tag.description.trim();
      catMap[tag.tag] = { description: desc ? desc + '\n' : '\n' };
    }
  }
  return dumpYaml({ hashtags });
}
