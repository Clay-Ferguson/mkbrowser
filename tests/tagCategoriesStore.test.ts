import { describe, it, expect } from 'vitest';
import { useAS } from '../src/store/core';
import { setTagCategories } from '../src/store/view';

describe('setTagCategories', () => {
  it('maps each segment of a hierarchical ALL tag, not the dotted name', () => {
    setTagCategories([
      { name: 'all', tags: [{ tag: 'medical.vaccine', description: '' }] },
      { name: 'type', tags: [{ tag: 'a.b', description: '' }, { tag: 'medical', description: '' }] },
    ]);
    const map = useAS.getState().tagCategoryByTag;
    // A specific category still beats "all" for a shared segment.
    expect(map).toEqual({ medical: 'type', vaccine: 'all', 'a.b': 'type' });
    expect(useAS.getState().tagCategories.map((c) => c.name)).toEqual(['all', 'type']);
  });
});
