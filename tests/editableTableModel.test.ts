import { describe, it, expect } from 'vitest';
import { cellKey, nextCellAddress } from '../src/components/table/editableTableModel';

describe('nextCellAddress', () => {
  const rows = ['r1', 'r2', 'r3'];
  const cols = ['name', 'description'];

  it('moves right within a row', () => {
    expect(nextCellAddress(rows, cols, { rowId: 'r1', columnId: 'name' }, 1)).toEqual({ rowId: 'r1', columnId: 'description' });
  });

  it('wraps from the last column to the next row', () => {
    expect(nextCellAddress(rows, cols, { rowId: 'r1', columnId: 'description' }, 1)).toEqual({ rowId: 'r2', columnId: 'name' });
  });

  it('wraps backwards from the first column to the previous row', () => {
    expect(nextCellAddress(rows, cols, { rowId: 'r2', columnId: 'name' }, -1)).toEqual({ rowId: 'r1', columnId: 'description' });
  });

  it('returns null past the last cell', () => {
    expect(nextCellAddress(rows, cols, { rowId: 'r3', columnId: 'description' }, 1)).toBeNull();
  });

  it('returns null before the first cell', () => {
    expect(nextCellAddress(rows, cols, { rowId: 'r1', columnId: 'name' }, -1)).toBeNull();
  });

  it('returns null for an address not in the table', () => {
    expect(nextCellAddress(rows, cols, { rowId: 'gone', columnId: 'name' }, 1)).toBeNull();
    expect(nextCellAddress(rows, cols, { rowId: 'r1', columnId: 'nope' }, 1)).toBeNull();
  });

  it('works with a single column', () => {
    expect(nextCellAddress(rows, ['name'], { rowId: 'r2', columnId: 'name' }, 1)).toEqual({ rowId: 'r3', columnId: 'name' });
  });
});

describe('cellKey', () => {
  it('distinguishes row and column even when ids could concatenate alike', () => {
    expect(cellKey({ rowId: 'a', columnId: 'bc' })).not.toBe(cellKey({ rowId: 'ab', columnId: 'c' }));
  });
});
