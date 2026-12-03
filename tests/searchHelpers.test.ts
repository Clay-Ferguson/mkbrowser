/**
 * Tests for the pure search helpers (compareSearchResults, newSearchDefinition,
 * initialSearchDefinition, isSearchDefinitionDirty, validateSearchDefinitionName, the
 * tag category column helpers in
 * src/shared/searchHelpers.ts) and the search store slice (src/store/search.ts).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { compareSearchResults, formatOrderValue, parseTagFilter, matchesTagFilter, parseTypeFilter, matchesTypeFilter, newSearchDefinition, recentFilesSearchDefinition, initialSearchDefinition, isSearchDefinitionDirty, validateSearchDefinitionName, parseTagCategoryCols, unknownTagCategories, tagCategoryLookup, tagCategoryCellValue, priorityHighlight, sortByText, parsePropertyCols, invalidPropertyCols, propertyValue, formatPropertyValue, discoverPropertyNames, ALL_PROPERTIES, contentPreviewLine, isContentPreviewFile, CONTENT_PREVIEW_MAX_CHARS } from '../src/shared/searchHelpers';
import { useAS } from '../src/store/core';
import { setSearchOutcome, removeSearchResult, clearSearchResults, setSearchColumnSort } from '../src/store/search';
import type { SearchDefinition, SortKey } from '../src/shared/shared';

const r = (relativePath: string, modifiedTime?: number, createdTime?: number) =>
  ({ relativePath, modifiedTime, createdTime });

const order = (items: ReturnType<typeof r>[], ...args: Parameters<typeof compareSearchResults>) =>
  [...items].sort(compareSearchResults(...args)).map(i => i.relativePath);

describe('compareSearchResults', () => {
  it('sorts by modification time in both directions', () => {
    const items = [r('b.md', 200), r('a.md', 100), r('c.md', 300)];
    expect(order(items, 'modified-time', 'desc')).toEqual(['c.md', 'b.md', 'a.md']);
    expect(order(items, 'modified-time', 'asc')).toEqual(['a.md', 'b.md', 'c.md']);
  });

  it('sorts by creation time', () => {
    const items = [r('a.md', 0, 300), r('b.md', 0, 100)];
    expect(order(items, 'created-time', 'asc')).toEqual(['b.md', 'a.md']);
  });

  it('treats a missing timestamp as oldest', () => {
    const items = [r('none.md'), r('new.md', 5)];
    expect(order(items, 'modified-time', 'desc')).toEqual(['new.md', 'none.md']);
  });

  it('sorts by base name, ignoring case and folders', () => {
    const items = [r('z/apple.md'), r('a/Cherry.md'), r('m/banana.md')];
    expect(order(items, 'file-name', 'asc')).toEqual(['z/apple.md', 'm/banana.md', 'a/Cherry.md']);
    expect(order(items, 'file-name', 'desc')).toEqual(['a/Cherry.md', 'm/banana.md', 'z/apple.md']);
  });

  it('handles Windows separators in file-name order', () => {
    const items = [r('z\\b.md'), r('a\\c.md'), r('q\\a.md')];
    expect(order(items, 'file-name', 'asc')).toEqual(['q\\a.md', 'z\\b.md', 'a\\c.md']);
  });

  it('breaks ties by relative path, in either direction, so the order is deterministic', () => {
    const items = [r('b/x.md', 1), r('a/x.md', 1)];
    expect(order(items, 'modified-time', 'desc')).toEqual(['a/x.md', 'b/x.md']);
    expect(order(items, 'modified-time', 'asc')).toEqual(['a/x.md', 'b/x.md']);
    expect(order(items, 'file-name', 'asc')).toEqual(['a/x.md', 'b/x.md']);
  });
});

describe('compareSearchResults — custom', () => {
  const k = (relativePath: string, sortKey?: SortKey) => ({ relativePath, sortKey });
  const orderCustom = (items: ReturnType<typeof k>[], direction: 'asc' | 'desc') =>
    [...items].sort(compareSearchResults('custom', direction)).map(i => i.relativePath);

  it('sorts numbers in both directions', () => {
    const items = [k('b', 2), k('a', 1), k('c', 3)];
    expect(orderCustom(items, 'asc')).toEqual(['a', 'b', 'c']);
    expect(orderCustom(items, 'desc')).toEqual(['c', 'b', 'a']);
  });

  it('puts missing values last in both directions', () => {
    const items = [k('none'), k('nul', null), k('one', 1), k('two', 2)];
    expect(orderCustom(items, 'asc')).toEqual(['one', 'two', 'none', 'nul']);
    expect(orderCustom(items, 'desc')).toEqual(['two', 'one', 'none', 'nul']);
  });

  it('compares strings ignoring case, with numeric runs by value', () => {
    const items = [k('x', 'item 10'), k('y', 'Item 2'), k('z', 'apple')];
    expect(orderCustom(items, 'asc')).toEqual(['z', 'y', 'x']);
  });

  it('puts numbers before strings', () => {
    expect(orderCustom([k('s', 'a'), k('n', 99)], 'asc')).toEqual(['n', 's']);
  });

  it('compares arrays element by element, nulls (and missing elements) last at each position', () => {
    const items = [
      k('p2-late', [2, 200]),
      k('p1-nodue', [1, null]),
      k('p1-early', [1, 100]),
      k('p1-late', [1, 200]),
      k('p1-short', [1]),
    ];
    expect(orderCustom(items, 'asc')).toEqual(['p1-early', 'p1-late', 'p1-nodue', 'p1-short', 'p2-late']);
    expect(orderCustom(items, 'desc')).toEqual(['p2-late', 'p1-late', 'p1-early', 'p1-nodue', 'p1-short']);
  });

  it('breaks ties by relative path', () => {
    expect(orderCustom([k('b', 1), k('a', 1)], 'desc')).toEqual(['a', 'b']);
  });
});

describe('search store slice', () => {
  const definition: SearchDefinition = {
    name: 'saved',
    searchText: 'needle',
    searchContents: true,
    searchNames: false,
    matchType: 'literal',
    sortBy: 'file-name',
    sortDirection: 'asc',
  };
  const result = (p: string) => ({ path: p, relativePath: p.slice(1), matchCount: 1 });

  beforeEach(() => {
    clearSearchResults();
  });

  it('setSearchOutcome publishes results, total, and the parameters together', () => {
    setSearchOutcome('/root', definition, { results: [result('/a.md')], totalMatches: 7 });
    const s = useAS.getState();
    expect(s.searchResults).toHaveLength(1);
    expect(s.searchTotalMatches).toBe(7);
    expect(s.searchQuery).toBe('needle');
    expect(s.searchFolder).toBe('/root');
    expect(s.searchName).toBe('saved');
    expect(s.searchSortBy).toBe('file-name');
    expect(s.searchSortDirection).toBe('asc');
    expect(s.lastSearchDefinition).toBe(definition);
  });

  it('removeSearchResult drops the result and decrements the total', () => {
    setSearchOutcome('/root', definition, { results: [result('/a.md'), result('/b.md')], totalMatches: 900 });
    removeSearchResult('/a.md');
    const s = useAS.getState();
    expect(s.searchResults.map(x => x.path)).toEqual(['/b.md']);
    expect(s.searchTotalMatches).toBe(899);
    expect(s.lastSearchDefinition).toBe(definition);
  });

  it('removeSearchResult ignores a path that is not in the results', () => {
    setSearchOutcome('/root', definition, { results: [result('/a.md')], totalMatches: 1 });
    removeSearchResult('/missing.md');
    expect(useAS.getState().searchTotalMatches).toBe(1);
  });

  it('setSearchColumnSort sorts for display only; a new search resets it', () => {
    setSearchOutcome('/root', definition, { results: [result('/b.md'), result('/a.md')], totalMatches: 2 });
    setSearchColumnSort({ column: 'name', direction: 'desc' });
    expect(useAS.getState().searchColumnSort).toEqual({ column: 'name', direction: 'desc' });
    // The results themselves keep the search's order.
    expect(useAS.getState().searchResults.map(x => x.path)).toEqual(['/b.md', '/a.md']);
    setSearchOutcome('/root', definition, { results: [result('/a.md')], totalMatches: 1 });
    expect(useAS.getState().searchColumnSort).toBeNull();
  });

  it('clearSearchResults resets the column sort', () => {
    setSearchColumnSort({ column: 'path', direction: 'asc' });
    clearSearchResults();
    expect(useAS.getState().searchColumnSort).toBeNull();
  });

  it('clearSearchResults resets the total', () => {
    setSearchOutcome('/root', definition, { results: [result('/a.md')], totalMatches: 3 });
    clearSearchResults();
    expect(useAS.getState().searchTotalMatches).toBe(0);
    expect(useAS.getState().lastSearchDefinition).toBeNull();
  });
});

describe('sortByText', () => {
  const text = (r: { t: string }) => r.t;
  const rows = (...ts: string[]) => ts.map((t, i) => ({ t, i }));

  it('sorts ascending and descending, ignoring case', () => {
    const input = rows('banana', 'Apple', 'cherry');
    expect(sortByText(input, text, 'asc').map(r => r.t)).toEqual(['Apple', 'banana', 'cherry']);
    expect(sortByText(input, text, 'desc').map(r => r.t)).toEqual(['cherry', 'banana', 'Apple']);
  });

  it('compares digit runs as numbers', () => {
    expect(sortByText(rows('p10', 'p2', 'p1'), text, 'asc').map(r => r.t)).toEqual(['p1', 'p2', 'p10']);
  });

  it('keeps tied rows in their original order, in both directions', () => {
    const input = rows('b', 'a', 'B', 'a');
    expect(sortByText(input, text, 'asc').map(r => r.i)).toEqual([1, 3, 0, 2]);
    expect(sortByText(input, text, 'desc').map(r => r.i)).toEqual([0, 2, 1, 3]);
  });

  it('compares values that start with a date as dates, whatever the format', () => {
    const input = rows('12/25/2026', '2026-03-01', '11/5/26 dentist', '2026-11-05 09:00 AM');
    expect(sortByText(input, text, 'asc').map(r => r.t))
      .toEqual(['2026-03-01', '11/5/26 dentist', '2026-11-05 09:00 AM', '12/25/2026']);
    expect(sortByText(input, text, 'desc').map(r => r.t))
      .toEqual(['12/25/2026', '2026-11-05 09:00 AM', '11/5/26 dentist', '2026-03-01']);
  });

  it('orders times within the same day, including 12 AM/PM', () => {
    const input = rows('2026-10-15 01:00 PM', '2026-10-15 12:30 AM', '2026-10-15 12:15 PM', '2026-10-15 09:00 AM');
    expect(sortByText(input, text, 'asc').map(r => r.t))
      .toEqual(['2026-10-15 12:30 AM', '2026-10-15 09:00 AM', '2026-10-15 12:15 PM', '2026-10-15 01:00 PM']);
  });

  it('keeps dates above non-date values in both directions', () => {
    const input = rows('—', 'zebra', '2026-01-02', 'apple', '01/01/2026');
    expect(sortByText(input, text, 'asc').map(r => r.t)).toEqual(['01/01/2026', '2026-01-02', '—', 'apple', 'zebra']);
    expect(sortByText(input, text, 'desc').map(r => r.t)).toEqual(['2026-01-02', '01/01/2026', 'zebra', 'apple', '—']);
  });

  it('returns a new array of the same row objects, leaving the input untouched', () => {
    const input = rows('b', 'a');
    const sorted = sortByText(input, text, 'asc');
    expect(sorted).not.toBe(input);
    expect(input.map(r => r.t)).toEqual(['b', 'a']);
    expect(sorted[0]).toBe(input[1]);
  });
});

describe('initialSearchDefinition', () => {
  const saved = (searchText: string): SearchDefinition => ({
    name: 'saved',
    searchText,
    searchContents: false,
    searchNames: true,
    matchType: 'wildcard',
    sortBy: 'file-name',
    sortDirection: 'asc',
    mostRecent: true,
  });

  it('prefills a new search with the highlight text and the default options', () => {
    expect(initialSearchDefinition(undefined, 'highlighted')).toEqual(newSearchDefinition('highlighted'));
    expect(initialSearchDefinition(undefined, null).searchText).toBe('');
  });

  it("keeps a saved search's empty query instead of the highlight", () => {
    // Regression: `searchQuery || highlight` treated '' as missing, so editing a
    // saved Timeline search showed (and on save, stored) the last highlight.
    expect(initialSearchDefinition(saved(''), 'highlighted').searchText).toBe('');
  });

  it("uses a saved search's own options, filling in the missing flags", () => {
    expect(initialSearchDefinition(saved('*.md'), 'highlighted')).toEqual({
      ...saved('*.md'),
      tags: '',
      type: '',
      tagCategoryCols: '',
      propertyCols: '',
      searchImageExif: false,
    });
  });
});

describe('isSearchDefinitionDirty', () => {
  const saved: SearchDefinition = { ...newSearchDefinition('foo'), name: 'saved' };
  // Older saved definitions may predate the optional flags.
  const { searchImageExif: _e, mostRecent: _m, ...legacy } = saved;

  it('is clean for a definition just loaded from the saved one', () => {
    expect(isSearchDefinitionDirty(initialSearchDefinition(legacy, null), legacy)).toBe(false);
  });

  it('treats missing optional flags as false', () => {
    expect(isSearchDefinitionDirty({ ...saved, mostRecent: false }, legacy)).toBe(false);
    expect(isSearchDefinitionDirty({ ...saved, mostRecent: true }, legacy)).toBe(true);
  });

  it('ignores surrounding whitespace in the query, since saves trim it', () => {
    expect(isSearchDefinitionDirty({ ...saved, searchText: '  foo\n' }, saved)).toBe(false);
  });

  it('ignores the name and detects any option change', () => {
    expect(isSearchDefinitionDirty({ ...saved, name: 'other' }, saved)).toBe(false);
    expect(isSearchDefinitionDirty({ ...saved, searchText: 'bar' }, saved)).toBe(true);
    expect(isSearchDefinitionDirty({ ...saved, matchType: 'advanced' }, saved)).toBe(true);
    expect(isSearchDefinitionDirty({ ...saved, sortDirection: 'asc' }, saved)).toBe(true);
  });

  it('compares the sort expression trimmed, with a missing one equal to empty', () => {
    expect(isSearchDefinitionDirty({ ...saved, sortExpression: '' }, saved)).toBe(false);
    expect(isSearchDefinitionDirty({ ...saved, sortExpression: 'ts(p.due)' }, saved)).toBe(true);
    const custom = { ...saved, sortBy: 'custom' as const, sortExpression: 'ts(p.due)' };
    expect(isSearchDefinitionDirty({ ...custom, sortExpression: ' ts(p.due)\n' }, custom)).toBe(false);
  });

  it('compares the sort title trimmed, with a missing one equal to empty', () => {
    expect(isSearchDefinitionDirty({ ...saved, sortTitle: '' }, saved)).toBe(false);
    expect(isSearchDefinitionDirty({ ...saved, sortTitle: 'Due' }, saved)).toBe(true);
    const titled = { ...saved, sortBy: 'custom' as const, sortExpression: 'ts(p.due)', sortTitle: 'Due' };
    expect(isSearchDefinitionDirty({ ...titled, sortTitle: ' Due ' }, titled)).toBe(false);
  });
});

describe('isSearchDefinitionDirty — tag category columns', () => {
  const saved: SearchDefinition = { ...newSearchDefinition('foo'), name: 'saved' };

  it('compares them trimmed, with a missing value equal to empty', () => {
    const { tagCategoryCols: _c, ...legacy } = saved;
    expect(isSearchDefinitionDirty(legacy, saved)).toBe(false);
    expect(isSearchDefinitionDirty({ ...saved, tagCategoryCols: 'priority' }, saved)).toBe(true);
    const withCols = { ...saved, tagCategoryCols: 'priority, all' };
    expect(isSearchDefinitionDirty({ ...withCols, tagCategoryCols: ' priority, all ' }, withCols)).toBe(false);
  });
});

describe('isSearchDefinitionDirty — property columns', () => {
  const saved: SearchDefinition = { ...newSearchDefinition('foo'), name: 'saved' };

  it('compares them trimmed, with a missing value equal to empty', () => {
    const { propertyCols: _p, ...legacy } = saved;
    expect(isSearchDefinitionDirty(legacy, saved)).toBe(false);
    expect(isSearchDefinitionDirty({ ...saved, propertyCols: 'type' }, saved)).toBe(true);
    const withCols = { ...saved, propertyCols: 'type, due' };
    expect(isSearchDefinitionDirty({ ...withCols, propertyCols: ' type, due ' }, withCols)).toBe(false);
  });
});

describe('parsePropertyCols', () => {
  it('splits, trims, drops empties, and de-dupes case-sensitively', () => {
    expect(parsePropertyCols(' type , ,due, type,Type, author.name ')).toEqual(['type', 'due', 'Type', 'author.name']);
  });

  it('returns [] for a missing or blank value', () => {
    expect(parsePropertyCols(undefined)).toEqual([]);
    expect(parsePropertyCols(' , ')).toEqual([]);
  });

  it('returns ALL_PROPERTIES for a lone *', () => {
    expect(parsePropertyCols(' * ')).toBe(ALL_PROPERTIES);
  });
});

describe('invalidPropertyCols', () => {
  it('accepts names, dotted paths, and a lone *', () => {
    expect(invalidPropertyCols('type, due, author.name, my-prop, _x, $y, prio2, café')).toEqual([]);
    expect(invalidPropertyCols(' * ')).toEqual([]);
    expect(invalidPropertyCols(undefined)).toEqual([]);
    expect(invalidPropertyCols(' , ')).toEqual([]);
  });

  it('lists entries with illegal characters or empty path segments', () => {
    expect(invalidPropertyCols('type, due date, a..b, .a, b., x/y, *')).toEqual(['due date', 'a..b', '.a', 'b.', 'x/y', '*']);
  });
});

describe('propertyValue', () => {
  const fm = { type: 'todo', author: { name: 'Ann', tags: ['a'] }, count: 0, nil: null };

  it('reads top-level and dotted paths', () => {
    expect(propertyValue(fm, 'type')).toBe('todo');
    expect(propertyValue(fm, 'author.name')).toBe('Ann');
    expect(propertyValue(fm, 'count')).toBe(0);
    expect(propertyValue(fm, 'nil')).toBeNull();
  });

  it('is undefined for a missing key, a path through a non-object, or no front matter', () => {
    expect(propertyValue(fm, 'due')).toBeUndefined();
    expect(propertyValue(fm, 'type.length')).toBeUndefined();
    expect(propertyValue(fm, 'author.tags.0')).toBeUndefined();
    expect(propertyValue(fm, 'toString')).toBeUndefined();
    expect(propertyValue(undefined, 'type')).toBeUndefined();
  });
});

describe('formatPropertyValue', () => {
  it('shows strings, numbers and booleans as they are', () => {
    expect(formatPropertyValue('todo')).toBe('todo');
    expect(formatPropertyValue('  two\n lines ')).toBe('two lines');
    expect(formatPropertyValue(3)).toBe('3');
    expect(formatPropertyValue(0)).toBe('0');
    expect(formatPropertyValue(false)).toBe('false');
  });

  it('shows a date as YYYY-MM-DD, adding the time when it has one', () => {
    expect(formatPropertyValue(new Date(Date.UTC(2026, 2, 1)))).toBe('2026-03-01');
    expect(formatPropertyValue(new Date(Date.UTC(2026, 2, 1, 9, 5)))).toBe('2026-03-01 09:05');
    expect(formatPropertyValue(new Date(NaN))).toBeNull();
  });

  it('shows lists and mappings as obj.', () => {
    expect(formatPropertyValue(['a', 'b'])).toBe('obj.');
    expect(formatPropertyValue({ a: 1 })).toBe('obj.');
  });

  it('is null for no value', () => {
    expect(formatPropertyValue(undefined)).toBeNull();
    expect(formatPropertyValue(null)).toBeNull();
    expect(formatPropertyValue('  ')).toBeNull();
  });
});

describe('discoverPropertyNames', () => {
  it('collects top-level keys in first-seen order, skipping tags', () => {
    expect(discoverPropertyNames([
      { frontMatter: { type: 'todo', tags: ['p1'], due: '2026-03-01' } },
      {},
      { frontMatter: { status: 'open', type: 'note' } },
    ])).toEqual(['type', 'due', 'status']);
  });
});

describe('parseTagCategoryCols', () => {
  it('splits, trims, drops empties, and de-dupes ignoring case (first spelling wins)', () => {
    expect(parseTagCategoryCols(' priority , ,ALL, Priority,status ')).toEqual(['priority', 'ALL', 'status']);
  });

  it('returns [] for a missing or blank value', () => {
    expect(parseTagCategoryCols(undefined)).toEqual([]);
    expect(parseTagCategoryCols(' , ')).toEqual([]);
  });
});

describe('unknownTagCategories', () => {
  it('lists names that are neither ALL nor a known category, ignoring case', () => {
    expect(unknownTagCategories(['PRIORITY', 'all', 'prioirty', 'Status'], ['priority', 'status', 'all']))
      .toEqual(['prioirty']);
    expect(unknownTagCategories(['All'], [])).toEqual([]);
  });
});

describe('tagCategoryCellValue', () => {
  // As AppState.tagCategoryByTag is built: a tag in both "all" and a specific
  // category maps to the specific one.
  const lookup = tagCategoryLookup({
    none: 'PRIORITY', p1: 'PRIORITY', p2: 'PRIORITY',
    open: 'Status', done: 'Status',
    cooking: 'all', travel: 'all',
  });

  it('shows the file\'s tag in an exclusive category, ignoring case and a leading #', () => {
    expect(tagCategoryCellValue(['cooking', 'P1'], 'priority', lookup)).toEqual(['P1']);
    expect(tagCategoryCellValue(['#p2', 'done'], 'PRIORITY', lookup)).toEqual(['p2']);
    expect(tagCategoryCellValue(['done'], 'status', lookup)).toEqual(['done']);
  });

  it('shows every tag when a file breaks the one-per-category rule', () => {
    expect(tagCategoryCellValue(['p2', 'p1'], 'priority', lookup)).toEqual(['p1', 'p2']);
  });

  it('for ALL, shows every tag except those in another category, including undefined tags', () => {
    expect(tagCategoryCellValue(['travel', 'p1', 'adhoc', 'done', 'cooking'], 'ALL', lookup))
      .toEqual(['adhoc', 'cooking', 'travel']);
  });

  it('is empty with no tags, no tags in the category, or an unknown category', () => {
    expect(tagCategoryCellValue(undefined, 'priority', lookup)).toEqual([]);
    expect(tagCategoryCellValue([], 'all', lookup)).toEqual([]);
    expect(tagCategoryCellValue(['cooking'], 'priority', lookup)).toEqual([]);
    expect(tagCategoryCellValue(['p1'], 'nope', lookup)).toEqual([]);
  });

  it('lists a repeated tag once', () => {
    expect(tagCategoryCellValue(['cooking', 'Cooking'], 'all', lookup)).toEqual(['cooking']);
  });
});

describe('priorityHighlight', () => {
  it('highlights p1 and p2 in a priority column, ignoring case', () => {
    expect(priorityHighlight('PRIORITY', ['p1'])).toBe('p1');
    expect(priorityHighlight('priority', ['P2'])).toBe('p2');
  });

  it('prefers p1 when a cell holds both', () => {
    expect(priorityHighlight('Priority', ['p2', 'p1'])).toBe('p1');
  });

  it('leaves other priorities, empty cells and other columns alone', () => {
    expect(priorityHighlight('priority', ['p3'])).toBeNull();
    expect(priorityHighlight('priority', [])).toBeNull();
    expect(priorityHighlight('status', ['p1'])).toBeNull();
    expect(priorityHighlight('all', ['p1'])).toBeNull();
  });
});

describe('isSearchDefinitionDirty — tags', () => {
  const saved: SearchDefinition = { ...newSearchDefinition('foo'), name: 'saved' };
  const { tags: _t, ...legacy } = saved;

  it('treats missing tags as empty and compares them trimmed', () => {
    expect(isSearchDefinitionDirty({ ...saved, tags: '' }, legacy)).toBe(false);
    expect(isSearchDefinitionDirty({ ...saved, tags: 'p1' }, legacy)).toBe(true);
    expect(isSearchDefinitionDirty({ ...saved, tags: ' p1 ' }, { ...saved, tags: 'p1' })).toBe(false);
    expect(isSearchDefinitionDirty({ ...saved, tags: 'p1, p2' }, { ...saved, tags: 'p1' })).toBe(true);
  });
});

describe('isSearchDefinitionDirty — type', () => {
  const saved: SearchDefinition = { ...newSearchDefinition('foo'), name: 'saved' };
  const { type: _t, ...legacy } = saved;

  it('treats a missing type as empty and compares it trimmed', () => {
    expect(isSearchDefinitionDirty({ ...saved, type: '' }, legacy)).toBe(false);
    expect(isSearchDefinitionDirty({ ...saved, type: 'todo' }, legacy)).toBe(true);
    expect(isSearchDefinitionDirty({ ...saved, type: ' todo ' }, { ...saved, type: 'todo' })).toBe(false);
  });
});

describe('parseTypeFilter', () => {
  it('splits on commas, trims and drops empty entries', () => {
    expect(parseTypeFilter(' todo, Person ,,  ')).toEqual(['todo', 'Person']);
    expect(parseTypeFilter('todo')).toEqual(['todo']);
  });

  it('an empty or comma-only field is no filter', () => {
    expect(parseTypeFilter('')).toEqual([]);
    expect(parseTypeFilter(' , , ')).toEqual([]);
  });
});

describe('matchesTypeFilter', () => {
  it('matches the root type property ignoring case and surrounding whitespace', () => {
    expect(matchesTypeFilter({ type: 'todo' }, ['todo'])).toBe(true);
    expect(matchesTypeFilter({ type: ' ToDo ' }, [' TODO'])).toBe(true);
    expect(matchesTypeFilter({ type: 'todos' }, ['todo'])).toBe(false);
    expect(matchesTypeFilter({ type: 'person' }, ['todo'])).toBe(false);
  });

  it('matches any one of several types (OR)', () => {
    const types = parseTypeFilter('todo, person');
    expect(matchesTypeFilter({ type: 'todo' }, types)).toBe(true);
    expect(matchesTypeFilter({ type: 'Person' }, types)).toBe(true);
    expect(matchesTypeFilter({ type: 'place' }, types)).toBe(false);
  });

  it('never matches a missing, non-string or nested type', () => {
    expect(matchesTypeFilter(null, ['todo'])).toBe(false);
    expect(matchesTypeFilter({}, ['todo'])).toBe(false);
    expect(matchesTypeFilter({ type: ['todo'] }, ['todo'])).toBe(false);
    expect(matchesTypeFilter({ meta: { type: 'todo' } }, ['todo'])).toBe(false);
    expect(matchesTypeFilter(Object.create({ type: 'todo' }) as Record<string, unknown>, ['todo'])).toBe(false);
  });

  it('an empty type list matches every file', () => {
    expect(matchesTypeFilter(null, [])).toBe(true);
  });
});

describe('parseTagFilter', () => {
  it('splits on commas, trims, lowercases and drops a leading #', () => {
    expect(parseTagFilter(' purchased,  #P1 ,##Important')).toEqual({ include: ['purchased', 'p1', 'important'], exclude: [] });
  });

  it('treats a ! prefix as a tag that must be absent', () => {
    expect(parseTagFilter('purchased, !returned, ! #Done')).toEqual({ include: ['purchased'], exclude: ['returned', 'done'] });
  });

  it('returns null when no tag is left', () => {
    expect(parseTagFilter(undefined)).toBeNull();
    expect(parseTagFilter('')).toBeNull();
    expect(parseTagFilter(' , ,# , !')).toBeNull();
  });
});

describe('matchesTagFilter', () => {
  const filter = parseTagFilter('purchased, p1, !returned')!;

  it('needs every included tag and none of the excluded ones', () => {
    expect(matchesTagFilter(['p1', 'purchased', 'other'], filter)).toBe(true);
    expect(matchesTagFilter(['purchased'], filter)).toBe(false);
    expect(matchesTagFilter(['purchased', 'p1', 'returned'], filter)).toBe(false);
    expect(matchesTagFilter([], filter)).toBe(false);
  });

  it('ignores case and a leading # on the file\'s tags, but matches whole names', () => {
    expect(matchesTagFilter(['Purchased', '#P1'], filter)).toBe(true);
    expect(matchesTagFilter(['purchased', 'p10'], filter)).toBe(false);
  });

  it('with only exclusions, matches untagged files', () => {
    expect(matchesTagFilter([], parseTagFilter('!done')!)).toBe(true);
    expect(matchesTagFilter(['done'], parseTagFilter('!done')!)).toBe(false);
  });
});

describe('validateSearchDefinitionName', () => {
  const names = ['Recent Edits', 'Todo'];

  it('requires a non-blank name', () => {
    expect(validateSearchDefinitionName('   ', names)).toMatch(/required/);
  });

  it('rejects a name that clashes, ignoring case and surrounding spaces', () => {
    expect(validateSearchDefinitionName(' recent edits ', names)).toMatch(/already exists/);
  });

  it('accepts a new name', () => {
    expect(validateSearchDefinitionName('Calendar', names)).toBeNull();
  });

  it('lets a definition be renamed to a different case of its own name', () => {
    expect(validateSearchDefinitionName('TODO', names, 'Todo')).toBeNull();
    expect(validateSearchDefinitionName('todo', names, 'Recent Edits')).toMatch(/already exists/);
  });
});

describe('recentFilesSearchDefinition', () => {
  it('is an internal, empty-query, names-only Timeline search, newest first', () => {
    // Names-only so the listing covers every file type, not just the .md/.txt
    // content candidates; excludeFolders keeps folders out of it.
    // See: (USER_GUIDE.md#timeline)
    expect(recentFilesSearchDefinition()).toMatchObject({
      name: 'Timeline',
      searchText: '',
      searchContents: false,
      searchNames: true,
      mostRecent: true,
      excludeFolders: true,
      sortBy: 'modified-time',
      sortDirection: 'desc',
      internal: true,
    });
  });

  it('returns a fresh object each call', () => {
    expect(recentFilesSearchDefinition()).not.toBe(recentFilesSearchDefinition());
  });
});

describe('formatOrderValue', () => {
  const t = new Date(2026, 0, 15, 9, 30).getTime();
  const t2 = new Date(2026, 5, 1, 16, 5).getTime();
  const res = { relativePath: 'notes/2026/todo.md', modifiedTime: t, createdTime: t2 };

  it('shows the base name for a file-name sort', () => {
    expect(formatOrderValue(res, 'file-name')).toBe('todo.md');
    expect(formatOrderValue({ relativePath: 'a\\b\\c.txt' }, 'file-name')).toBe('c.txt');
    expect(formatOrderValue({ relativePath: 'top.md' }, 'file-name')).toBe('top.md');
  });

  it('shows the sorted-by timestamp for time sorts', () => {
    expect(formatOrderValue(res, 'modified-time')).toBe('2026-01-15 09:30 AM');
    expect(formatOrderValue(res, 'created-time')).toBe('2026-06-01 04:05 PM');
  });

  it('shows just the date for time sorts when showTimes is off', () => {
    expect(formatOrderValue(res, 'modified-time', false)).toBe('2026-01-15');
    expect(formatOrderValue(res, 'created-time', false)).toBe('2026-06-01');
    expect(formatOrderValue({ relativePath: 'x.md' }, 'modified-time', false)).toBe('—');
    expect(formatOrderValue({ ...res, sortLabel: '2026-03-01 10:00 AM' }, 'custom', false)).toBe('2026-03-01 10:00 AM');
  });

  it('shows the custom sort label', () => {
    expect(formatOrderValue({ ...res, sortLabel: '1 · 2026-03-01' }, 'custom')).toBe('1 · 2026-03-01');
  });

  it('is never blank: a missing value shows as an em dash', () => {
    expect(formatOrderValue({ relativePath: 'x.md' }, 'modified-time')).toBe('—');
    expect(formatOrderValue({ relativePath: 'x.md', createdTime: 0 }, 'created-time')).toBe('—');
    expect(formatOrderValue({ relativePath: 'x.md' }, 'custom')).toBe('—');
    expect(formatOrderValue({ relativePath: 'x.md', sortLabel: '' }, 'custom')).toBe('—');
  });
});

describe('isContentPreviewFile', () => {
  it('accepts .md and .txt files, ignoring case', () => {
    expect(isContentPreviewFile('/a/notes.md')).toBe(true);
    expect(isContentPreviewFile('/a/README.TXT')).toBe(true);
    expect(isContentPreviewFile('/a/Doc.Md')).toBe(true);
  });

  it('rejects other file types', () => {
    expect(isContentPreviewFile('/a/report.pdf')).toBe(false);
    expect(isContentPreviewFile('/a/image.png')).toBe(false);
    expect(isContentPreviewFile('/a/md')).toBe(false);
  });
});

describe('contentPreviewLine', () => {
  it('strips leading non-alphanumeric characters', () => {
    expect(contentPreviewLine('# My Heading\nbody')).toBe('My Heading');
    expect(contentPreviewLine('> My Heading')).toBe('My Heading');
    expect(contentPreviewLine('  My Heading')).toBe('My Heading');
    expect(contentPreviewLine('- [ ] **task** one')).toBe('task** one');
  });

  it('skips front matter, blank lines and punctuation-only lines', () => {
    expect(contentPreviewLine('---\ntitle: x\ntags: [a]\n---\n\n***\n## First real line\nmore')).toBe('First real line');
    expect(contentPreviewLine('\n\n   \n---\nHello')).toBe('Hello');
  });

  it('handles CRLF line endings and a BOM', () => {
    expect(contentPreviewLine('\uFEFF---\r\nid: 1\r\n---\r\n# Title  \r\nbody')).toBe('Title');
  });

  it('keeps non-ASCII letters and digits', () => {
    expect(contentPreviewLine('## Élan vital')).toBe('Élan vital');
    expect(contentPreviewLine('* 2026 plan')).toBe('2026 plan');
  });

  it('returns empty for a file with no text line', () => {
    expect(contentPreviewLine('')).toBe('');
    expect(contentPreviewLine('   \n\n---\n***')).toBe('');
    expect(contentPreviewLine('---\ntitle: only front matter\n---\n')).toBe('');
  });

  it('leaves a line of exactly the maximum length untouched', () => {
    const line = 'a'.repeat(CONTENT_PREVIEW_MAX_CHARS);
    expect(contentPreviewLine(line)).toBe(line);
  });

  it('cuts a longer line to the maximum length, ending in ...', () => {
    const result = contentPreviewLine('# ' + 'b'.repeat(CONTENT_PREVIEW_MAX_CHARS + 1));
    expect(result).toBe('b'.repeat(CONTENT_PREVIEW_MAX_CHARS - 3) + '...');
    expect(result.length).toBe(CONTENT_PREVIEW_MAX_CHARS);
  });

  it('never splits an emoji when cutting', () => {
    const result = contentPreviewLine('x' + '😀'.repeat(100));
    expect(Array.from(result)).toHaveLength(CONTENT_PREVIEW_MAX_CHARS);
    expect(result.endsWith('😀...')).toBe(true);
  });
});
