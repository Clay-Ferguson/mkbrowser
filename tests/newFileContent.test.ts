import { describe, it, expect } from 'vitest';
import { newFileContent, newFileEditOptions } from '../src/renderer/newFileContent';
import { generateTimestampFileName } from '../src/shared/timeUtil';
import { GO_TO_DOC_END } from '../src/shared/types';

describe('newFileContent', () => {
  it('heads a Markdown file with its name, minus the extension', () => {
    expect(newFileContent('AI Notes.md')).toBe('# AI Notes\n\n');
    expect(newFileContent('README.MD')).toBe('# README\n\n');
  });

  it('strips only the .md extension from a name with other dots', () => {
    expect(newFileContent('v1.2 plan.md')).toBe('# v1.2 plan\n\n');
  });

  it('is blank for the default timestamp name', () => {
    expect(newFileContent('2026-12-22--03-22-02-PM.md')).toBe('');
    expect(newFileContent(generateTimestampFileName())).toBe('');
  });

  it('keeps the heading for a name that merely starts with a date', () => {
    expect(newFileContent('2026-12-22 meeting.md')).toBe('# 2026-12-22 meeting\n\n');
  });

  it('is blank for non-Markdown files and for a name that is only an extension', () => {
    expect(newFileContent('todo.txt')).toBe('');
    expect(newFileContent('script.py')).toBe('');
    expect(newFileContent('.md')).toBe('');
  });
});

describe('newFileEditOptions', () => {
  it('seeds the buffer and puts the cursor at the end', () => {
    expect(newFileEditOptions('# A\n\n')).toEqual({ editContent: '# A\n\n', goToLine: GO_TO_DOC_END });
  });

  it('needs no options for a blank file', () => {
    expect(newFileEditOptions('')).toBeUndefined();
  });
});
