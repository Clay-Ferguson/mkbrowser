import { describe, it, expect, beforeEach } from 'vitest';
import { formatTime12 } from '../src/shared/timeUtil';
import { appendJournalEntry, journalFileName, journalFrontMatter } from '../src/shared/journalUtil';
import { GO_TO_DOC_END } from '../src/shared/types';
import { useAS } from '../src/store/core';
import { getItem, setItemContent, setItemEditContent, setItemEditing, syncDirectoryItems } from '../src/store/items';
import { clearPendingEditFile, setPendingEditFile, startPendingEdit } from '../src/store/view';

// Local-time Date values, so these hold in any test-runner timezone.
const at = (h: number, m: number) => new Date(2026, 11, 10, h, m, 42).getTime();

describe('formatTime12', () => {
  it('formats midnight as 12 AM', () => {
    expect(formatTime12(at(0, 5))).toBe('12:05 AM');
  });

  it('formats noon as 12 PM', () => {
    expect(formatTime12(at(12, 0))).toBe('12:00 PM');
  });

  it('zero-pads hours and minutes and drops seconds', () => {
    expect(formatTime12(at(9, 7))).toBe('09:07 AM');
    expect(formatTime12(at(15, 30))).toBe('03:30 PM');
    expect(formatTime12(at(23, 59))).toBe('11:59 PM');
  });
});

describe('journalFileName', () => {
  it('uses the local date in YYYY-MM-DD--Journal.md form', () => {
    expect(journalFileName(new Date(2026, 0, 3, 23, 59).getTime())).toBe('2026-01-03--Journal.md');
    expect(journalFileName(new Date(2026, 11, 10, 0, 0).getTime())).toBe('2026-12-10--Journal.md');
  });
});

describe('journalFrontMatter', () => {
  it('writes type: journal and an unpadded M/D/YYYY date', () => {
    expect(journalFrontMatter(new Date(2026, 11, 8, 23, 59).getTime()))
      .toBe('---\ntype: journal\ndate: 12/8/2026\n---\n');
    expect(journalFrontMatter(new Date(2026, 0, 3, 0, 0).getTime()))
      .toBe('---\ntype: journal\ndate: 1/3/2026\n---\n');
  });
});

describe('appendJournalEntry', () => {
  const FM = '---\ntype: journal\ndate: 12/8/2026\n---\n';

  it('puts the first entry right below front matter, with no separator', () => {
    expect(appendJournalEntry(FM, '09:15 AM')).toBe(`${FM}09:15 AM: `);
  });

  it('treats front matter followed only by blank lines as no entries yet', () => {
    expect(appendJournalEntry(`${FM}\n\n`, '09:15 AM')).toBe(`${FM}09:15 AM: `);
  });

  it('adds a newline after a closing fence at end of file', () => {
    expect(appendJournalEntry('---\ntype: journal\n---', '09:15 AM')).toBe('---\ntype: journal\n---\n09:15 AM: ');
  });

  it('separates a new entry from earlier ones below front matter', () => {
    expect(appendJournalEntry(`${FM}09:15 AM: Started.\n`, '01:40 PM'))
      .toBe(`${FM}09:15 AM: Started.\n\n---\n01:40 PM: `);
  });

  it('writes just the time line into an empty file', () => {
    expect(appendJournalEntry('', '09:15 AM')).toBe('09:15 AM: ');
  });

  it('treats a whitespace-only file as empty', () => {
    expect(appendJournalEntry('  \n\n \n', '09:15 AM')).toBe('09:15 AM: ');
  });

  it('separates a new entry from existing content with a horizontal rule', () => {
    expect(appendJournalEntry('09:15 AM: Started.', '01:40 PM'))
      .toBe('09:15 AM: Started.\n\n---\n01:40 PM: ');
  });

  it('collapses trailing blank lines before the separator', () => {
    expect(appendJournalEntry('09:15 AM: Started.\n\n\n', '01:40 PM'))
      .toBe('09:15 AM: Started.\n\n---\n01:40 PM: ');
  });

  it('keeps a blank line above the rule so the previous line is not turned into a heading', () => {
    const result = appendJournalEntry('Some text', '01:40 PM');
    expect(result).not.toMatch(/Some text\n---/);
  });
});

describe('startPendingEdit', () => {
  const DIR = '/journal';
  const FILE = '/journal/2026-12-10--Journal.md';

  beforeEach(() => {
    useAS.setState({ items: new Map(), pendingEditFile: null, pendingEditView: null, pendingEditOptions: null });
    syncDirectoryItems(DIR, [{ path: FILE, name: '2026-12-10--Journal.md', isDirectory: false, modifiedTime: 1000, createdTime: 1000 }]);
    setItemContent(FILE, 'saved', 1000);
  });

  it('seeds the edit buffer and goToLine from the pending options', () => {
    setPendingEditFile(FILE, 'browser', { editContent: 'saved\n\n---\n01:40 PM: ', goToLine: GO_TO_DOC_END });
    startPendingEdit(FILE);
    const item = getItem(FILE);
    expect(item?.editing).toBe(true);
    expect(item?.editContent).toBe('saved\n\n---\n01:40 PM: ');
    expect(item?.goToLine).toBe(GO_TO_DOC_END);
  });

  it('never replaces the buffer of a file already being edited', () => {
    setItemEditing(FILE, true);
    setItemEditContent(FILE, 'unsaved typing');
    setPendingEditFile(FILE, 'browser', { editContent: 'seed', goToLine: GO_TO_DOC_END });
    startPendingEdit(FILE);
    expect(getItem(FILE)?.editContent).toBe('unsaved typing');
    expect(getItem(FILE)?.goToLine).toBe(GO_TO_DOC_END);
  });

  it('is a plain edit without options, and clearing drops the options', () => {
    setPendingEditFile(FILE, 'browser', { editContent: 'seed' });
    clearPendingEditFile();
    expect(useAS.getState().pendingEditOptions).toBeNull();
    setPendingEditFile(FILE);
    startPendingEdit(FILE);
    expect(getItem(FILE)?.editing).toBe(true);
    expect(getItem(FILE)?.editContent).toBeUndefined();
    expect(getItem(FILE)?.goToLine).toBeUndefined();
  });
});
