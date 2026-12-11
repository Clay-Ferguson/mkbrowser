/**
 * Pure (React-free) types and helpers for EditableTable: the column spec a view
 * hands the table, cell addressing, and keyboard navigation between cells. Kept
 * free of React so it can be unit tested.
 *
 * See: (editable_table.md)
 */

/**
 * How a column's cells are edited. A discriminated union so new editor kinds
 * (e.g. a `select` drop-down for the Types editor) can be added as new members
 * without changing the rest of the table.
 *
 * See: (editable_table.md#adding-a-new-cell-editor)
 */
export interface TextCellEditor {
  kind: 'text';
  /** Shown (muted) in the cell when its value is empty, and in the input. */
  placeholder?: string;
  /** Applied to the typed text before it is committed (e.g. strip newlines). */
  normalize?: (raw: string) => string;
}

/** One choice of a select cell: the stored value and its display label. */
export interface SelectOption {
  value: string;
  label: string;
}

/**
 * A drop-down cell. Always shown as a `<select>` (one click opens it); a change
 * commits at once, since there is no draft to confirm or cancel.
 */
export interface SelectCellEditor {
  kind: 'select';
  options: readonly SelectOption[];
}

export type CellEditor = TextCellEditor | SelectCellEditor;

/** One editable column of an EditableTable. */
export interface EditableColumn<TRow> {
  /** Column id; also the key the view's commit handler receives, and part of every testid. */
  id: string;
  /** Header label. */
  header: string;
  /** Reads the cell's current value from a row. */
  getValue: (row: TRow) => string;
  editor: CellEditor;
  /**
   * Optional Tailwind min-width class for the column (e.g. `min-w-48`). Columns are sized to
   * their content and never truncate, so this only keeps a column from getting too narrow
   * while its values are short. See: (editable_table.md#column-widths)
   */
  minWidthClass?: string;
}

/** Identifies one cell: the row's id plus the column's id. */
export interface CellAddress {
  rowId: string;
  columnId: string;
}

/** A string key for a cell, used to key `cellIssues` maps and compare addresses. */
export function cellKey(addr: CellAddress): string {
  return `${addr.rowId}\u0000${addr.columnId}`;
}

/**
 * The cell Tab (dir 1) or Shift+Tab (dir -1) moves to from `from`, reading the
 * cells row by row: past a row's last column it wraps to the next row's first
 * column, and vice versa. Returns null past either end of the table, or when
 * `from` is not a cell of the table, so the caller can let the browser's normal
 * Tab handling take over.
 */
export function nextCellAddress(
  rowIds: readonly string[],
  columnIds: readonly string[],
  from: CellAddress,
  dir: 1 | -1,
): CellAddress | null {
  const r = rowIds.indexOf(from.rowId);
  const c = columnIds.indexOf(from.columnId);
  if (r < 0 || c < 0) return null;
  const flat = r * columnIds.length + c + dir;
  if (flat < 0 || flat >= rowIds.length * columnIds.length) return null;
  return {
    rowId: rowIds[Math.floor(flat / columnIds.length)]!,
    columnId: columnIds[flat % columnIds.length]!,
  };
}
