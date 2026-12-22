import { describe, it, expect } from 'vitest';
import { attachmentsHaveImages, isImageGridActive, listingHasImages } from '../src/components/views/imageGrid';
import type { FileEntry } from '../src/shared/shared';

function file(name: string, extra: Partial<FileEntry> = {}): FileEntry {
  return { name, path: `/root/${name}`, isDirectory: false, isMarkdown: name.endsWith('.md'), modifiedTime: 0, createdTime: 0, ...extra } as FileEntry;
}

describe('isImageGridActive', () => {
  it('is on only with more than one column outside Document Mode', () => {
    expect(isImageGridActive(1, false)).toBe(false);
    expect(isImageGridActive(3, false)).toBe(true);
    expect(isImageGridActive(3, true)).toBe(false);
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

describe('attachmentsHaveImages', () => {
  it('ignores the listing\'s own images and looks only inside attachments', () => {
    expect(attachmentsHaveImages([file('b.png'), file('a.md')])).toBe(false);
    const attach = file('a.md.attach', { isDirectory: true, attachments: [file('pic.webp')] });
    expect(attachmentsHaveImages([file('a.md'), attach])).toBe(true);
  });
});
