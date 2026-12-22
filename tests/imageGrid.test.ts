import { describe, it, expect } from 'vitest';
import { isImageGridActive, listingHasImages } from '../src/components/views/imageGrid';
import type { FileEntry } from '../src/shared/shared';

function file(name: string, extra: Partial<FileEntry> = {}): FileEntry {
  return { name, path: `/root/${name}`, isDirectory: false, isMarkdown: name.endsWith('.md'), modifiedTime: 0, createdTime: 0, ...extra } as FileEntry;
}

describe('isImageGridActive', () => {
  it('is on whenever more than one column is set', () => {
    expect(isImageGridActive(1)).toBe(false);
    expect(isImageGridActive(2)).toBe(true);
    expect(isImageGridActive(4)).toBe(true);
  });
});

describe('listingHasImages', () => {
  it('finds images in the listing itself', () => {
    expect(listingHasImages([file('a.md'), file('b.png')])).toBe(true);
    expect(listingHasImages([file('a.md'), file('notes.txt')])).toBe(false);
  });

  it('finds images only present in pre-loaded attachments, at any depth', () => {
    const nested = file('x.md.attach', { isDirectory: true, attachments: [file('deep.jpg')] });
    const attach = file('a.md.attach', { isDirectory: true, attachments: [file('x.md'), nested] });
    expect(listingHasImages([file('a.md'), attach])).toBe(true);
    expect(listingHasImages([file('a.md'), file('a.md.attach', { isDirectory: true, attachments: [file('x.md')] })])).toBe(false);
  });

  it('ignores folders and broken links whose names look like images', () => {
    expect(listingHasImages([file('pics.png', { isDirectory: true }), file('gone.png', { isBrokenLink: true })])).toBe(false);
  });
});
