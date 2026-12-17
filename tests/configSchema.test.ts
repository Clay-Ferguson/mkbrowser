import { describe, it, expect } from 'vitest';
import { parseConfigYaml, defaultSettings, cloneDefaultSettings, coerceNonNegativeNumber } from '../src/main/configSchema';
import { loadYaml } from '../src/shared/yamlUtil';

// ---------------------------------------------------------------------------
// coerceNonNegativeNumber — shared coercion used by schema preprocess + configMgr
// ---------------------------------------------------------------------------

describe('coerceNonNegativeNumber', () => {
  it('passes through a finite non-negative number unchanged', () => {
    expect(coerceNonNegativeNumber(0)).toBe(0);
    expect(coerceNonNegativeNumber(3.5)).toBe(3.5);
    expect(coerceNonNegativeNumber(1000)).toBe(1000);
  });

  it('parses a numeric string to a number', () => {
    expect(coerceNonNegativeNumber('3.50')).toBe(3.5);
    expect(coerceNonNegativeNumber('0')).toBe(0);
    expect(coerceNonNegativeNumber('  10  ')).toBe(10);
  });

  it('returns undefined for negative numbers', () => {
    expect(coerceNonNegativeNumber(-1)).toBeUndefined();
    expect(coerceNonNegativeNumber('-5')).toBeUndefined();
  });

  it('returns undefined for non-finite numbers', () => {
    expect(coerceNonNegativeNumber(Infinity)).toBeUndefined();
    expect(coerceNonNegativeNumber(NaN)).toBeUndefined();
  });

  it('returns undefined for non-numeric strings', () => {
    expect(coerceNonNegativeNumber('bad')).toBeUndefined();
    expect(coerceNonNegativeNumber('')).toBeUndefined();
    expect(coerceNonNegativeNumber('  ')).toBeUndefined();
  });

  it('returns undefined for null, undefined, object, and boolean', () => {
    expect(coerceNonNegativeNumber(null)).toBeUndefined();
    expect(coerceNonNegativeNumber(undefined)).toBeUndefined();
    expect(coerceNonNegativeNumber({})).toBeUndefined();
    expect(coerceNonNegativeNumber(true)).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// parseConfigYaml — the untrusted-config equivalent of parseIndexContent.
// These exercise the per-field tolerance rules documented in configSchema.ts.
// ---------------------------------------------------------------------------

describe('parseConfigYaml — top-level shape', () => {
  it('returns null for non-object top-level values', () => {
    // A bare scalar, a list, or null can't be a config object.
    expect(parseConfigYaml('nope')).toBeNull();
    expect(parseConfigYaml(42)).toBeNull();
    expect(parseConfigYaml(['a', 'b'])).toBeNull();
    expect(parseConfigYaml(null)).toBeNull();
    expect(parseConfigYaml(undefined)).toBeNull();
  });

  it('accepts an empty object and supplies a default browseFolder', () => {
    const cfg = parseConfigYaml({});
    expect(cfg).not.toBeNull();
    expect(cfg?.browseFolder).toBe('');
  });

  it('round-trips a fully valid config unchanged', () => {
    const valid = {
      browseFolder: '/home/me/notes',
      curSubFolder: '/home/me/notes/sub',
      aiEnabled: true,
      aiModel: 'Claude Haiku',
      recentFolders: ['/a', '/b'],
      imageSize: 'large',
      settings: {
        fontSize: 'large',
        sortOrder: 'modified-chron',
        foldersOnTop: false,
        showToc: true,
        ignoredPaths: 'node_modules',
        searchDefinitions: [],
        contentWidth: 'wide',
        bookmarks: [{ path: '/a', name: 'A' }],
        calendarItemsFolder: '',
        journalFolder: '/home/me/journal',
      },
    };
    const cfg = parseConfigYaml(valid);
    expect(cfg).toMatchObject(valid);
  });

  it('preserves unknown / forward-compat keys (loose object)', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', someFutureKey: 123 });
    expect((cfg as Record<string, unknown> | null)?.someFutureKey).toBe(123);
  });
});

describe('parseConfigYaml — settings tolerance', () => {
  it('reverts a malformed enum field to its default', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { fontSize: 5, sortOrder: 'bogus' } });
    expect(cfg?.settings?.fontSize).toBe(defaultSettings.fontSize);
    expect(cfg?.settings?.sortOrder).toBe(defaultSettings.sortOrder);
  });

  it('reverts a non-array searchDefinitions to an empty list', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: 'oops' } });
    expect(cfg?.settings?.searchDefinitions).toEqual([]);
  });

  it('keeps a custom sort and its expression', () => {
    const def = {
      name: 'todos',
      searchText: "p.type == 'todo'",
      searchContents: true,
      searchNames: false,
      matchType: 'advanced',
      sortBy: 'custom',
      sortDirection: 'asc',
      sortExpression: '[p.priority, ts(p.due)]',
      sortTitle: 'Priority',
    };
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [def] } });
    expect(cfg?.settings?.searchDefinitions).toEqual([def]);
  });

  it('drops a non-string sortExpression without dropping the search', () => {
    const def = {
      name: 'todos', searchText: 'x', searchContents: true, searchNames: false,
      matchType: 'literal', sortBy: 'custom', sortDirection: 'asc', sortExpression: 42,
    };
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [def] } });
    expect(cfg?.settings?.searchDefinitions?.[0]).toMatchObject({ name: 'todos', sortBy: 'custom' });
    expect(cfg?.settings?.searchDefinitions?.[0]?.sortExpression).toBeUndefined();
  });

  it('drops a non-string sortTitle without dropping the search', () => {
    const def = {
      name: 'todos', searchText: 'x', searchContents: true, searchNames: false,
      matchType: 'literal', sortBy: 'custom', sortDirection: 'asc', sortExpression: 'ts(p.due)', sortTitle: 7,
    };
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [def] } });
    expect(cfg?.settings?.searchDefinitions?.[0]).toMatchObject({ name: 'todos', sortExpression: 'ts(p.due)' });
    expect(cfg?.settings?.searchDefinitions?.[0]?.sortTitle).toBeUndefined();
  });

  it('keeps a search sorted by best date', () => {
    const def = {
      name: 'timeline', searchText: '', searchContents: true, searchNames: false,
      matchType: 'literal', sortBy: 'best-date', sortDirection: 'desc', mostRecent: true,
    };
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [def] } });
    expect(cfg?.settings?.searchDefinitions?.[0]).toMatchObject({ name: 'timeline', sortBy: 'best-date' });
  });

  it('keeps a search\'s tags, and drops non-string tags without dropping the search', () => {
    const base = {
      name: 'bought', searchText: '', searchContents: true, searchNames: false,
      matchType: 'literal', sortBy: 'modified-time', sortDirection: 'desc',
    };
    const good = { ...base, tags: 'purchased, !returned' };
    expect(parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [good] } })?.settings?.searchDefinitions)
      .toEqual([good]);
    const bad = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [{ ...base, tags: ['purchased'] }] } });
    expect(bad?.settings?.searchDefinitions?.[0]).toMatchObject({ name: 'bought' });
    expect(bad?.settings?.searchDefinitions?.[0]?.tags).toBeUndefined();
  });

  it('keeps a search\'s tag category columns, and drops a non-string value without dropping the search', () => {
    const base = {
      name: 'todos', searchText: '', searchContents: true, searchNames: false,
      matchType: 'literal', sortBy: 'modified-time', sortDirection: 'desc',
    };
    const good = { ...base, tagCategoryCols: 'priority, all' };
    expect(parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [good] } })?.settings?.searchDefinitions)
      .toEqual([good]);
    const bad = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [{ ...base, tagCategoryCols: ['priority'] }] } });
    expect(bad?.settings?.searchDefinitions?.[0]).toMatchObject({ name: 'todos' });
    expect(bad?.settings?.searchDefinitions?.[0]?.tagCategoryCols).toBeUndefined();
  });

  it('keeps a search\'s property columns, and drops a non-string value without dropping the search', () => {
    const base = {
      name: 'todos', searchText: '', searchContents: true, searchNames: false,
      matchType: 'literal', sortBy: 'modified-time', sortDirection: 'desc',
    };
    const good = { ...base, propertyCols: 'type, due' };
    expect(parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [good] } })?.settings?.searchDefinitions)
      .toEqual([good]);
    const bad = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [{ ...base, propertyCols: ['type'] }] } });
    expect(bad?.settings?.searchDefinitions?.[0]).toMatchObject({ name: 'todos' });
    expect(bad?.settings?.searchDefinitions?.[0]?.propertyCols).toBeUndefined();
  });

  it('keeps a search\'s type, and drops a non-string type without dropping the search', () => {
    const base = {
      name: 'todos', searchText: '', searchContents: true, searchNames: false,
      matchType: 'literal', sortBy: 'modified-time', sortDirection: 'desc',
    };
    const good = { ...base, type: 'todo' };
    expect(parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [good] } })?.settings?.searchDefinitions)
      .toEqual([good]);
    const bad = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [{ ...base, type: 7 }] } });
    expect(bad?.settings?.searchDefinitions?.[0]).toMatchObject({ name: 'todos' });
    expect(bad?.settings?.searchDefinitions?.[0]?.type).toBeUndefined();
  });

  it('drops a corrupt searchDefinition element but keeps the good ones', () => {
    const good = {
      name: 'recent',
      searchText: 'foo',
      searchContents: true,
      searchNames: false,
      matchType: 'literal',
      sortBy: 'modified-time',
      sortDirection: 'desc',
    };
    const cfg = parseConfigYaml({
      browseFolder: '/x',
      settings: { searchDefinitions: [good, { name: 'broken' /* missing fields */ }, { not: 'a def' }] },
    });
    expect(cfg?.settings?.searchDefinitions).toEqual([good]);
  });

  it('keeps a searchDefinition with a legacy/obsolete sortBy, coercing it to a default', () => {
    // Regression: a saved search with an obsolete `sortBy: line-time` (no longer
    // a valid SearchSortBy) must NOT be dropped — the bad enum field degrades to
    // its default instead of failing the whole element.
    const legacy = {
      name: 'TODOs - Today',
      searchText: "p.tags?.includes('todo')",
      searchContents: true,
      searchNames: false,
      matchType: 'advanced',
      sortBy: 'line-time',
      sortDirection: 'desc',
      searchImageExif: false,
      mostRecent: false,
    };
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [legacy] } });
    const defs = cfg?.settings?.searchDefinitions;
    expect(defs).toHaveLength(1);
    expect(defs?.[0]).toMatchObject({ name: 'TODOs - Today', sortBy: 'modified-time' });
  });

  it('preserves unknown keys inside settings', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { futureSetting: true } });
    expect((cfg?.settings as Record<string, unknown> | undefined)?.futureSetting).toBe(true);
  });

  it('decodes legacy {{nl}} tokens in a saved searchText into real newlines', () => {
    const legacy = {
      name: 'multi',
      searchText: "$('a') &&{{nl}}$('b'){{nl}}{{nl}}|| $('c')",
      searchContents: true,
      searchNames: false,
      matchType: 'advanced',
      sortBy: 'modified-time',
      sortDirection: 'desc',
    };
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [legacy] } });
    expect(cfg?.settings?.searchDefinitions?.[0]?.searchText).toBe("$('a') &&\n$('b')\n\n|| $('c')");
  });

  it('keeps real newlines in a saved searchText unchanged', () => {
    const def = {
      name: 'multi',
      searchText: 'line one\nline two',
      searchContents: true,
      searchNames: false,
      matchType: 'literal',
      sortBy: 'modified-time',
      sortDirection: 'desc',
    };
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [def] } });
    expect(cfg?.settings?.searchDefinitions?.[0]).toEqual(def);
  });

  it('migrates the legacy searchMode key to matchType and drops the old target keys', () => {
    const legacy = {
      name: 'names',
      searchText: '*.md',
      searchTarget: 'filenames',
      searchMode: 'wildcard',
      sortBy: 'file-name',
      sortDirection: 'asc',
    };
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [legacy] } });
    // The old keys are gone (not carried forward by the loose schema), and the
    // old target is not converted: the definition reads back as a File Contents search.
    expect(cfg?.settings?.searchDefinitions).toEqual([{
      name: 'names',
      searchText: '*.md',
      searchContents: true,
      searchNames: false,
      matchType: 'wildcard',
      sortBy: 'file-name',
      sortDirection: 'asc',
    }]);
  });

  it('drops the old target enum and defaults to a File Contents search', () => {
    const def = {
      name: 'old',
      searchText: 'foo',
      target: 'filenames',
      matchType: 'literal',
      sortBy: 'modified-time',
      sortDirection: 'desc',
    };
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [def] } });
    const saved = cfg?.settings?.searchDefinitions?.[0] as unknown as Record<string, unknown>;
    expect(saved).toMatchObject({ searchContents: true, searchNames: false });
    expect(saved).not.toHaveProperty('target');
  });

  it('round-trips the searchContents/searchNames flags', () => {
    const def = {
      name: 'names',
      searchText: 'readme',
      searchContents: false,
      searchNames: true,
      matchType: 'literal',
      sortBy: 'modified-time',
      sortDirection: 'desc',
    };
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [def] } });
    expect(cfg?.settings?.searchDefinitions?.[0]).toEqual(def);
  });

  it('prefers matchType over the legacy searchMode key when both are present', () => {
    const def = {
      name: 'both',
      searchText: 'foo',
      searchContents: true,
      searchNames: true,
      matchType: 'advanced',
      searchMode: 'wildcard',
      sortBy: 'modified-time',
      sortDirection: 'desc',
    };
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [def] } });
    const saved = cfg?.settings?.searchDefinitions?.[0] as unknown as Record<string, unknown>;
    expect(saved).toMatchObject({ matchType: 'advanced' });
    expect(saved).not.toHaveProperty('searchMode');
  });

  it('preserves unknown forward-compat keys on a searchDefinition (loose element schema)', () => {
    const def = {
      name: 'X',
      searchText: 'foo',
      searchContents: true,
      searchNames: false,
      matchType: 'literal',
      sortBy: 'modified-time',
      sortDirection: 'desc',
      futureField: 'keep-me',
    };
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { searchDefinitions: [def] } });
    expect((cfg?.settings?.searchDefinitions?.[0] as unknown as Record<string, unknown>).futureField).toBe('keep-me');
  });

  it('preserves unknown forward-compat keys on a bookmark (loose element schema)', () => {
    const cfg = parseConfigYaml({
      browseFolder: '/x',
      settings: { bookmarks: [{ path: '/p', name: 'B', futureField: 'keep-me' }] },
    });
    expect((cfg?.settings?.bookmarks?.[0] as unknown as Record<string, unknown>).futureField).toBe('keep-me');
  });
});

describe('parseConfigYaml — aiModels tolerance', () => {
  it('keeps a model with an unsupported provider, coercing it to a default', () => {
    // Regression: an unsupported `provider` must NOT drop the whole model (its
    // name/model id/pricing) — same data-loss class as the legacy `sortBy` bug.
    // The bad enum degrades to AI_PROVIDERS[0] instead.
    const valid = { name: 'M', provider: 'OPENAI', model: 'gpt-x', inputPer1M: 1, outputPer1M: 2, vision: true };
    const cfg = parseConfigYaml({
      browseFolder: '/x',
      aiModels: [valid, { name: 'Bad', provider: 'NOPE', model: 'y', inputPer1M: 1, outputPer1M: 2, vision: false }],
    });
    expect(cfg?.aiModels).toHaveLength(2);
    expect(cfg?.aiModels?.[0]).toEqual(valid);
    expect(cfg?.aiModels?.[1]).toMatchObject({ name: 'Bad', model: 'y', provider: 'ANTHROPIC' });
  });

  it('still drops a model that is missing required string fields', () => {
    const valid = { name: 'M', provider: 'OPENAI', model: 'gpt-x', inputPer1M: 1, outputPer1M: 2, vision: true };
    const cfg = parseConfigYaml({
      browseFolder: '/x',
      aiModels: [valid, { provider: 'OPENAI' /* no name/model */ }, { not: 'a model' }],
    });
    expect(cfg?.aiModels).toEqual([valid]);
  });

  it('preserves unknown forward-compat keys on a model (loose element schema)', () => {
    const cfg = parseConfigYaml({
      browseFolder: '/x',
      aiModels: [{ name: 'M', provider: 'OPENAI', model: 'm', inputPer1M: 1, outputPer1M: 2, vision: false, futureField: 'keep-me' }],
    });
    expect((cfg?.aiModels?.[0] as unknown as Record<string, unknown>).futureField).toBe('keep-me');
  });

  it('coerces numeric-string prices and defaults bad prices to 0', () => {
    const cfg = parseConfigYaml({
      browseFolder: '/x',
      aiModels: [{ name: 'M', provider: 'OPENAI', model: 'm', inputPer1M: '3.50', outputPer1M: 'bad', vision: false }],
    });
    expect(cfg?.aiModels?.[0].inputPer1M).toBe(3.5);
    expect(cfg?.aiModels?.[0].outputPer1M).toBe(0);
  });

  it('keeps an optional baseUrl and drops a non-string one', () => {
    const cfg = parseConfigYaml({
      browseFolder: '/x',
      aiModels: [
        { name: 'Local', provider: 'OPENAI', model: 'local', baseUrl: 'http://localhost:8080/v1', inputPer1M: 0, outputPer1M: 0, vision: false },
        { name: 'Bad URL', provider: 'OPENAI', model: 'm', baseUrl: 42, inputPer1M: 0, outputPer1M: 0, vision: false },
      ],
    });
    expect(cfg?.aiModels?.[0]?.baseUrl).toBe('http://localhost:8080/v1');
    expect(cfg?.aiModels?.[1]?.baseUrl).toBeUndefined();
  });

  it('coerces the removed LLAMACPP provider to the default provider', () => {
    const cfg = parseConfigYaml({
      browseFolder: '/x',
      aiModels: [{ name: 'Old', provider: 'LLAMACPP', model: 'local', inputPer1M: 0, outputPer1M: 0, vision: false }],
    });
    expect(cfg?.aiModels?.[0]?.provider).toBe('ANTHROPIC');
  });

  it('falls back to an empty list when aiModels is not an array', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', aiModels: {} });
    expect(cfg?.aiModels).toEqual([]);
  });
});

describe('cloneDefaultSettings — immutability', () => {
  it('returns a new object each call', () => {
    const a = cloneDefaultSettings();
    const b = cloneDefaultSettings();
    expect(a).not.toBe(b);
  });

  it('returns distinct searchDefinitions and bookmarks arrays each call', () => {
    const a = cloneDefaultSettings();
    const b = cloneDefaultSettings();
    expect(a.searchDefinitions).not.toBe(b.searchDefinitions);
    expect(a.bookmarks).not.toBe(b.bookmarks);
  });

  it('mutating cloned arrays does not corrupt defaultSettings', () => {
    const clone = cloneDefaultSettings();
    (clone.bookmarks as Array<{ path: string; name: string }>).push({ path: '/x', name: 'X' });
    (clone.searchDefinitions as Array<unknown>).push({ name: 'test' });
    expect(defaultSettings.bookmarks).toHaveLength(0);
    expect(defaultSettings.searchDefinitions).toHaveLength(0);
  });

  it('two failing array parses produce independent empty arrays', () => {
    const cfg1 = parseConfigYaml({ browseFolder: '/a', settings: { bookmarks: 'not-an-array' } });
    const cfg2 = parseConfigYaml({ browseFolder: '/b', settings: { bookmarks: 'not-an-array' } });
    expect(cfg1?.settings?.bookmarks).not.toBe(cfg2?.settings?.bookmarks);
  });
});

describe('parseConfigYaml — top-level field tolerance', () => {
  it('drops non-string elements from recentFolders', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', recentFolders: ['/a', 42, '/b', null] });
    expect(cfg?.recentFolders).toEqual(['/a', '/b']);
  });

  it('drops a malformed optional scalar rather than failing the whole config', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', aiEnabled: 'yes', calendarViewType: 'nope' });
    expect(cfg).not.toBeNull();
    expect(cfg?.aiEnabled).toBeUndefined();
    expect(cfg?.calendarViewType).toBeUndefined();
  });
});

describe('parseConfigYaml — showPropsInEditor default', () => {
  it('falls back to the canonical default when showPropsInEditor is absent', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: {} });
    expect(cfg?.settings?.showPropsInEditor).toBe(defaultSettings.showPropsInEditor);
  });

  it('preserves an explicit false value for showPropsInEditor', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { showPropsInEditor: false } });
    expect(cfg?.settings?.showPropsInEditor).toBe(false);
  });

  it('falls back to default when showPropsInEditor is a non-boolean', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { showPropsInEditor: 'yes' } });
    expect(cfg?.settings?.showPropsInEditor).toBe(defaultSettings.showPropsInEditor);
  });
});

describe('parseConfigYaml — showSearchContent', () => {
  it('defaults to off when absent', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: {} });
    expect(defaultSettings.showSearchContent).toBe(false);
    expect(cfg?.settings?.showSearchContent).toBe(false);
  });

  it('preserves an explicit true value', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { showSearchContent: true } });
    expect(cfg?.settings?.showSearchContent).toBe(true);
  });

  it('falls back to default when it is a non-boolean', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { showSearchContent: 'yes' } });
    expect(cfg?.settings?.showSearchContent).toBe(false);
  });
});

describe('parseConfigYaml — showFileTimesInSearch', () => {
  it('defaults to off when absent', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: {} });
    expect(defaultSettings.showFileTimesInSearch).toBe(false);
    expect(cfg?.settings?.showFileTimesInSearch).toBe(false);
  });

  it('preserves an explicit true value', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { showFileTimesInSearch: true } });
    expect(cfg?.settings?.showFileTimesInSearch).toBe(true);
  });

  it('falls back to default when it is a non-boolean', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { showFileTimesInSearch: 'yes' } });
    expect(cfg?.settings?.showFileTimesInSearch).toBe(false);
  });
});

describe('parseConfigYaml — imageCols', () => {
  it('defaults to 1 when imageCols is absent', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: {} });
    expect(cfg?.settings?.imageCols).toBe(1);
  });

  it('falls back to 1 for an out-of-range, non-integer, or non-numeric imageCols', () => {
    for (const bad of [0, 5, 2.5, '3', null, true]) {
      const cfg = parseConfigYaml({ browseFolder: '/x', settings: { imageCols: bad } });
      expect(cfg?.settings?.imageCols).toBe(1);
    }
  });

  it('preserves a valid imageCols', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: { imageCols: 3 } });
    expect(cfg?.settings?.imageCols).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// types — user-defined object types (Types Editor)
// ---------------------------------------------------------------------------

describe('parseConfigYaml — types', () => {
  it('round-trips a well-formed types map, keeping key order', () => {
    const cfg = parseConfigYaml(loadYaml([
      'browseFolder: /x',
      'types:',
      '  person:',
      '    description: A contact',
      '    properties:',
      '      name:',
      '        description: Full name',
      '      cell_phone:',
      '        description: Mobile number',
      '        type: url',
    ].join('\n')));
    expect(cfg?.types).toEqual({
      person: {
        description: 'A contact',
        properties: {
          name: { description: 'Full name', type: 'text' },
          cell_phone: { description: 'Mobile number', type: 'url' },
        },
      },
    });
    expect(Object.keys(cfg?.types?.person?.properties ?? {})).toEqual(['name', 'cell_phone']);
  });

  it('accepts a bare property (YAML null) as an empty description', () => {
    const cfg = parseConfigYaml(loadYaml('browseFolder: /x\ntypes:\n  person:\n    properties:\n      name:\n'));
    expect(cfg?.types?.person?.properties).toEqual({ name: { description: '', type: 'text' } });
  });

  it('gives a bare type (YAML null) or one without properties an empty properties map', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', types: { a: null, b: { description: 'B' } } });
    expect(cfg?.types).toEqual({ a: { properties: {} }, b: { description: 'B', properties: {} } });
  });

  it('drops malformed entries and keeps the good ones', () => {
    const cfg = parseConfigYaml({
      browseFolder: '/x',
      types: {
        good: { properties: { ok: { description: 'fine' }, bad: 'not an object', num: { description: 5 } } },
        broken: 'not an object',
      },
    });
    expect(cfg?.types).toEqual({
      good: { properties: { ok: { description: 'fine', type: 'text' }, num: { description: '', type: 'text' } } },
    });
  });

  it('falls back to an empty map when types is not an object', () => {
    expect(parseConfigYaml({ browseFolder: '/x', types: 'nope' })?.types).toEqual({});
    expect(parseConfigYaml({ browseFolder: '/x', types: ['a'] })?.types).toEqual({});
  });

  it('leaves types undefined when absent', () => {
    expect(parseConfigYaml({ browseFolder: '/x' })?.types).toBeUndefined();
  });

  it('preserves unknown keys at the type and property level', () => {
    const cfg = parseConfigYaml({
      browseFolder: '/x',
      types: { t: { label: 'T', properties: { p: { description: 'd', domain: 'string' } } } },
    });
    expect(cfg?.types?.t).toEqual({ label: 'T', properties: { p: { description: 'd', type: 'text', domain: 'string' } } });
  });

  it('keeps a valid property type and defaults a missing or unrecognized one to text', () => {
    const cfg = parseConfigYaml({
      browseFolder: '/x',
      types: { t: { properties: {
        a: { description: '', type: 'email' },
        b: { description: '', type: 'address' },
        c: { description: '' },
        d: { description: '', type: 'fax' },
        f: { description: '', type: 'phone' },
        g: { description: '', type: 'date' },
        e: { description: '', type: 42 },
      } } },
    });
    const props = cfg?.types?.t?.properties ?? {};
    expect(Object.fromEntries(Object.entries(props).map(([k, v]) => [k, v.type]))).toEqual({
      a: 'email', b: 'address', c: 'text', d: 'text', e: 'text', f: 'phone', g: 'date',
    });
  });
});

describe('parseConfigYaml — slideshowTimeout', () => {
  it('defaults when absent', () => {
    const cfg = parseConfigYaml({ browseFolder: '/x', settings: {} });
    expect(cfg?.settings?.slideshowTimeout).toBe(defaultSettings.slideshowTimeout);
  });

  it('preserves a valid number and accepts a numeric string', () => {
    expect(parseConfigYaml({ browseFolder: '/x', settings: { slideshowTimeout: 12 } })?.settings?.slideshowTimeout).toBe(12);
    expect(parseConfigYaml({ browseFolder: '/x', settings: { slideshowTimeout: '2.5' } })?.settings?.slideshowTimeout).toBe(2.5);
  });

  it('falls back to default when below the minimum or non-numeric', () => {
    for (const bad of [0, 0.1, -3, 'abc', true]) {
      const cfg = parseConfigYaml({ browseFolder: '/x', settings: { slideshowTimeout: bad } });
      expect(cfg?.settings?.slideshowTimeout).toBe(defaultSettings.slideshowTimeout);
    }
  });
});
