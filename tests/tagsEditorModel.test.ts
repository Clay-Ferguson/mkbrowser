import { describe, it, expect } from 'vitest';
import {
  fromLoaded,
  toTagCategories,
  dropBlankTags,
  sortTags,
  validate,
  newEditorCategory,
  newEditorTag,
  tagIssues,
  tagPathProblem,
  TAG_NAME_COLUMN,
  type EditorCategory,
} from '../src/components/views/tagsEditorModel';
import { cellKey } from '../src/components/table/editableTableModel';
import type { TagCategory } from '../src/shared/tagUtil';

function makeCategory(name: string, tags: [string, string][] = []): EditorCategory {
  return {
    ...newEditorCategory(),
    name,
    tags: tags.map(([n, d]) => ({ ...newEditorTag(), name: n, description: d })),
  };
}

describe('fromLoaded / toTagCategories', () => {
  const loaded: TagCategory[] = [
    { name: 'priority', tags: [{ tag: 'p1', description: 'High' }, { tag: 'p2', description: 'Medium' }] },
    { name: 'all', tags: [] },
  ];

  it('round-trips, preserving order', () => {
    expect(toTagCategories(fromLoaded(loaded))).toEqual(loaded);
  });

  it('assigns unique row ids', () => {
    const editor = fromLoaded(loaded);
    const ids = [...editor.map((c) => c.id), ...editor.flatMap((c) => c.tags.map((t) => t.id))];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('flattens multi-line descriptions', () => {
    const editor = fromLoaded([{ name: 'c', tags: [{ tag: 't', description: 'a\nb\n' }] }]);
    expect(editor[0]!.tags[0]!.description).toBe('a b');
  });

  it('trims tag names on the way out', () => {
    expect(toTagCategories([makeCategory('c', [['  t  ', 'd']])])).toEqual([
      { name: 'c', tags: [{ tag: 't', description: 'd' }] },
    ]);
  });
});

describe('dropBlankTags', () => {
  it('drops rows with neither a name nor a description', () => {
    const out = dropBlankTags([makeCategory('c', [['a', ''], ['  ', '  '], ['', 'desc only']])]);
    expect(out[0]!.tags.map((t) => [t.name, t.description])).toEqual([['a', ''], ['', 'desc only']]);
  });
});

describe('sortTags', () => {
  it("sorts each category's tags by trimmed name, keeping row ids", () => {
    const cat = makeCategory('c', [['pear', ''], ['  apple', ''], ['mango', 'm']]);
    const out = sortTags([cat]);
    expect(out[0]!.tags.map((t) => t.name)).toEqual(['  apple', 'mango', 'pear']);
    expect(new Set(out[0]!.tags.map((t) => t.id))).toEqual(new Set(cat.tags.map((t) => t.id)));
  });

  it('does not mutate its input', () => {
    const cat = makeCategory('c', [['b', ''], ['a', '']]);
    sortTags([cat]);
    expect(cat.tags.map((t) => t.name)).toEqual(['b', 'a']);
  });
});

describe('validate', () => {
  it('accepts a valid model', () => {
    expect(validate([makeCategory('a', [['x', '']]), makeCategory('b', [['x', '']])])).toBeNull();
  });

  it('rejects an empty category name', () => {
    expect(validate([makeCategory('  ')])).toBe('Category names cannot be empty.');
  });

  it('rejects duplicate category names', () => {
    expect(validate([makeCategory('a'), makeCategory(' a ')])).toBe('Category names must be unique.');
  });

  it('rejects a nameless tag that has a description', () => {
    expect(validate([makeCategory('c', [['', 'desc']])])).toBe('Tags in "c" that have a description need a name.');
  });

  it('rejects duplicate tag names within a category', () => {
    expect(validate([makeCategory('c', [['x', ''], [' x ', '']])])).toBe('Duplicate tag names in category "c".');
  });
});

describe('tagIssues', () => {
  const nameKey = (id: string) => cellKey({ rowId: id, columnId: TAG_NAME_COLUMN });

  it('reports nothing for valid tags', () => {
    expect(tagIssues(makeCategory('c', [['a', ''], ['b', 'desc']]).tags, 'c').size).toBe(0);
  });

  it('flags a nameless tag that has a description', () => {
    const tags = makeCategory('c', [['', 'desc'], ['a', '']]).tags;
    const issues = tagIssues(tags, 'c');
    expect([...issues.keys()]).toEqual([nameKey(tags[0]!.id)]);
    expect(issues.get(nameKey(tags[0]!.id))).toBe('A tag with a description needs a name.');
  });

  it('ignores fully blank rows (dropped on Save)', () => {
    expect(tagIssues(makeCategory('c', [['  ', '  '], ['a', '']]).tags, 'c').size).toBe(0);
  });

  it('flags every row of a duplicate name, ignoring surrounding whitespace', () => {
    const tags = makeCategory('c', [['x', ''], ['y', ''], [' x ', '']]).tags;
    const issues = tagIssues(tags, 'c');
    expect([...issues.keys()].sort()).toEqual([nameKey(tags[0]!.id), nameKey(tags[2]!.id)].sort());
    expect(issues.get(nameKey(tags[2]!.id))).toBe('Duplicate tag name "x".');
  });
});

describe('hierarchical (dotted) tag names', () => {
  const nameKey = (id: string) => cellKey({ rowId: id, columnId: TAG_NAME_COLUMN });

  it('allows valid dotted names in the ALL category (any case, any depth)', () => {
    expect(tagPathProblem('medical.vaccine', true)).toBeNull();
    expect(tagPathProblem('a.b-c.d_e1', true)).toBeNull();
    expect(validate([makeCategory('All', [['medical.vaccine', ''], ['medical.appointment', 'x']])])).toBeNull();
  });

  it('rejects dotted names outside the ALL category', () => {
    expect(tagPathProblem('a.b', false)).toMatch(/only allowed in the ALL category/);
    expect(validate([makeCategory('priority', [['a.b', '']])])).toMatch(/only allowed in the ALL category/);
  });

  it('rejects empty or invalid segments', () => {
    for (const bad of ['a..b', '.a', 'a.', 'a.1b', 'a.b c', 'a.#b']) {
      expect(tagPathProblem(bad, true)).toMatch(/each part/);
    }
  });

  it('leaves plain names unchecked', () => {
    expect(tagPathProblem('1weird name', true)).toBeNull();
    expect(tagPathProblem('1weird name', false)).toBeNull();
  });

  it('flags the offending cell in tagIssues', () => {
    const tags = makeCategory('c', [['ok', ''], ['x.y', '']]).tags;
    const issues = tagIssues(tags, 'c');
    expect([...issues.keys()]).toEqual([nameKey(tags[1]!.id)]);
    expect(tagIssues(tags, ' ALL ').size).toBe(0);
  });
});
