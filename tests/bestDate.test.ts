/**
 * Best date: the timestamp Tools → Timeline orders files by — a date in the
 * file name, else the front matter's due/date (timed by start), else the
 * modified time. See: (USER_GUIDE.md#best-date)
 */
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { fileNameTimestamp, frontMatterTimestamp } from '../src/shared/bestDateUtil';
import { compareSearchResults, formatOrderValue, recentFilesSearchDefinition } from '../src/shared/searchHelpers';
import { searchFolder, MOST_RECENT_LIMIT } from '../src/main/search';

/** Local-time timestamp (month 1-based). */
const local = (y: number, mo: number, d: number, h = 0, mi = 0, s = 0) => new Date(y, mo - 1, d, h, mi, s).getTime();

describe('fileNameTimestamp', () => {
  it('reads a date-and-time name, with a hyphen or a space before AM/PM', () => {
    expect(fileNameTimestamp('2026-12-11--03-45-10-PM.md')).toBe(local(2026, 12, 11, 15, 45, 10));
    expect(fileNameTimestamp('2026-12-11--03-45-10 PM notes.md')).toBe(local(2026, 12, 11, 15, 45, 10));
    expect(fileNameTimestamp('2026-12-11--12-05-00-AM.md')).toBe(local(2026, 12, 11, 0, 5, 0));
    expect(fileNameTimestamp('2026-12-11--12-05-00-pm.md')).toBe(local(2026, 12, 11, 12, 5, 0));
  });

  it('places a date-only name at noon', () => {
    expect(fileNameTimestamp('2026-12-11.md')).toBe(local(2026, 12, 11, 12));
    expect(fileNameTimestamp('2026-12-11--Journal.md')).toBe(local(2026, 12, 11, 12));
    expect(fileNameTimestamp('2026-12-11 meeting.pdf')).toBe(local(2026, 12, 11, 12));
  });

  it('falls back to noon when the time is out of range', () => {
    expect(fileNameTimestamp('2026-12-11--13-00-00-PM.md')).toBe(local(2026, 12, 11, 12));
  });

  it('rejects names that do not start with a real date', () => {
    expect(fileNameTimestamp('notes 2026-12-11.md')).toBeNaN();
    expect(fileNameTimestamp('2026-02-30.md')).toBeNaN();
    expect(fileNameTimestamp('2026-12-110.md')).toBeNaN();
    expect(fileNameTimestamp('readme.md')).toBeNaN();
  });
});

describe('frontMatterTimestamp', () => {
  it('uses due timed by start (seconds zero)', () => {
    expect(frontMatterTimestamp({ due: '12/11/26', start: '03:45 PM' })).toBe(local(2026, 12, 11, 15, 45));
    expect(frontMatterTimestamp({ due: '12/11/2026', start: '9:05 AM' })).toBe(local(2026, 12, 11, 9, 5));
  });

  it('puts a date without start at noon', () => {
    expect(frontMatterTimestamp({ due: '1/2/2026' })).toBe(local(2026, 1, 2, 12));
    expect(frontMatterTimestamp({ date: '01/02/26' })).toBe(local(2026, 1, 2, 12));
  });

  it('prefers due over date, and falls back to date when due is not a date', () => {
    expect(frontMatterTimestamp({ due: '3/4/2026', date: '1/2/2026' })).toBe(local(2026, 3, 4, 12));
    expect(frontMatterTimestamp({ due: 'someday', date: '1/2/2026' })).toBe(local(2026, 1, 2, 12));
  });

  it('uses a time written in the date value when there is no start', () => {
    expect(frontMatterTimestamp({ date: '12/11/26 03:45 PM' })).toBe(local(2026, 12, 11, 15, 45));
    expect(frontMatterTimestamp({ date: '12/11/26 03:45 PM', start: '08:00 AM' })).toBe(local(2026, 12, 11, 8, 0));
  });

  it('ignores an unreadable start', () => {
    expect(frontMatterTimestamp({ due: '12/11/26', start: 'after lunch' })).toBe(local(2026, 12, 11, 12));
  });

  it('accepts an ISO date', () => {
    expect(frontMatterTimestamp({ date: '2026-12-11' })).toBe(local(2026, 12, 11, 12));
  });

  it('has no date without due or date, or without a mapping', () => {
    expect(frontMatterTimestamp({ start: '03:45 PM' })).toBeNaN();
    expect(frontMatterTimestamp(null)).toBeNaN();
    expect(frontMatterTimestamp(['due'])).toBeNaN();
  });
});

describe('best-date ordering and display', () => {
  it('compares bestTime', () => {
    const a = { relativePath: 'a', bestTime: 2, modifiedTime: 1 };
    const b = { relativePath: 'b', bestTime: 1, modifiedTime: 2 };
    expect([b, a].sort(compareSearchResults('best-date', 'desc'))).toEqual([a, b]);
    expect([a, b].sort(compareSearchResults('best-date', 'asc'))).toEqual([b, a]);
  });

  it('shows bestTime in the sort-value column', () => {
    expect(formatOrderValue({ relativePath: 'x', bestTime: local(2026, 12, 11, 15, 45) }, 'best-date', false)).toBe('2026-12-11');
    expect(formatOrderValue({ relativePath: 'x' }, 'best-date')).toBe('—');
  });

  it('the Timeline search sorts by best date, newest first', () => {
    expect(recentFilesSearchDefinition()).toMatchObject({ sortBy: 'best-date', sortDirection: 'desc', mostRecent: true });
  });
});

describe('best-date search', () => {
  let dir: string;
  const touch = (rel: string, content: string, mtime: number) => {
    const file = path.join(dir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf-8');
    fs.utimesSync(file, mtime / 1000, mtime / 1000);
  };

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mkb-bestdate-'));
    // Every file modified "now-ish" except plain.md, so only the name and the
    // front matter can put the others in their order.
    const recent = local(2026, 12, 1);
    touch('2020-05-05--Journal.md', 'no front matter\n', recent);
    touch('sub/event.md', '---\ndue: 6/1/21\nstart: "02:30 PM"\n---\nBody\n', recent);
    touch('dated.md', '---\ndate: 01/15/2019\n---\n', recent);
    touch('plain.md', 'just text\n', local(2018, 3, 3));
    touch('2022-07-07--08-00-00-AM.txt', 'text', recent);
  });

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('orders a Timeline search by name date, then front matter, then modified time', async () => {
    const results = await searchFolder(dir, '', recentFilesSearchDefinition());
    expect(results.map(r => r.relativePath)).toEqual([
      '2022-07-07--08-00-00-AM.txt',
      path.join('sub', 'event.md'),
      '2020-05-05--Journal.md',
      'dated.md',
      'plain.md',
    ]);
    const byName = Object.fromEntries(results.map(r => [r.relativePath, r.bestTime]));
    expect(byName['2022-07-07--08-00-00-AM.txt']).toBe(local(2022, 7, 7, 8));
    expect(byName[path.join('sub', 'event.md')]).toBe(local(2021, 6, 1, 14, 30));
    expect(byName['2020-05-05--Journal.md']).toBe(local(2020, 5, 5, 12));
    expect(byName['dated.md']).toBe(local(2019, 1, 15, 12));
    expect(byName['plain.md']).toBe(local(2018, 3, 3));
  });

  it('gives bestTime in a best-date sort without a mostRecent window too', async () => {
    const results = await searchFolder(dir, 'Journal', { searchContents: false, searchNames: true, sortBy: 'best-date', sortDirection: 'asc' });
    expect(results.map(r => r.bestTime)).toEqual([local(2020, 5, 5, 12)]);
  });

  it('orders a contents search with a query by best date (the Search dialog\'s Best Date)', async () => {
    const results = await searchFolder(dir, 'text', { matchType: 'literal', searchContents: true, searchNames: false, sortBy: 'best-date', sortDirection: 'desc' });
    expect(results.map(r => r.relativePath)).toEqual(['2022-07-07--08-00-00-AM.txt', 'plain.md']);
  });

  it('windows a contents search by best date when mostRecent is on', async () => {
    const results = await searchFolder(dir, '', { searchContents: true, searchNames: false, mostRecent: true, sortBy: 'best-date', sortDirection: 'asc' });
    expect(results.map(r => r.relativePath)).toEqual([
      'plain.md',
      'dated.md',
      '2020-05-05--Journal.md',
      path.join('sub', 'event.md'),
      '2022-07-07--08-00-00-AM.txt',
    ]);
  });

  it('leaves bestTime unset for other sorts', async () => {
    const results = await searchFolder(dir, '', { searchContents: false, searchNames: true, mostRecent: true, excludeFolders: true });
    expect(results.every(r => r.bestTime === undefined)).toBe(true);
  });
});

describe('best-date mostRecent window', () => {
  let dir: string;

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mkb-bestdate-window-'));
    // MOST_RECENT_LIMIT files modified recently but dated long ago by name, plus
    // one old-modified file whose front matter dates it newest of all: it must
    // make the window, though by modified time it would be left out.
    const recent = local(2026, 12, 1) / 1000;
    for (let i = 0; i < MOST_RECENT_LIMIT; i++) {
      const file = path.join(dir, `2001-01-01--note-${i}.md`);
      fs.writeFileSync(file, 'x', 'utf-8');
      fs.utimesSync(file, recent, recent);
    }
    const old = path.join(dir, 'upcoming.md');
    fs.writeFileSync(old, '---\ndue: 1/1/2030\n---\n', 'utf-8');
    fs.utimesSync(old, local(2000, 1, 1) / 1000, local(2000, 1, 1) / 1000);
  });

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('keeps the newest best dates, not the newest modified times', async () => {
    const results = await searchFolder(dir, '', recentFilesSearchDefinition());
    expect(results).toHaveLength(MOST_RECENT_LIMIT);
    expect(results[0]?.relativePath).toBe('upcoming.md');
  });
});
