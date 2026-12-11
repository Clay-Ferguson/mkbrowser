import { useState, type ReactNode } from 'react';
import { clsx } from 'clsx';
import { ArrowUpIcon, ArrowDownIcon } from '@heroicons/react/24/outline';
import { createColumnHelper, tableFeatures, useTable, type ColumnDef } from '@tanstack/react-table';
import {
  BUTTON_CLASS_TABLE_ROW_ACTION,
  BUTTON_CLASS_TABLE_ROW_DELETE,
  TABLE_CELL,
  TABLE_CLASS,
  TABLE_HEAD_CELL,
  TABLE_ROW,
  TABLE_SCROLL,
} from '../../renderer/styles';
import EditableTextCell, { type CommitHow } from './EditableTextCell';
import EditableSelectCell from './EditableSelectCell';
import { cellKey, nextCellAddress, type CellAddress, type EditableColumn } from './editableTableModel';

// Core features only: rows show in data order. Sorting and pagination are added
// here (rowSortingFeature / rowPaginationFeature plus their row models) when needed.
// See: (editable_table.md#adding-sorting-or-pagination)
const features = tableFeatures({});
type Features = typeof features;

/** Id of the trailing display column that holds each row's move and delete buttons. */
const ACTIONS_COLUMN_ID = '__actions';

// Our column specs → TanStack column defs (plus the actions column when rows can be moved or deleted).
// The table renders cells itself (see the body below), so the defs carry only id, header
// and accessor.
function toColumnDefs<TRow extends object>(
  columns: readonly EditableColumn<TRow>[],
  withActions: boolean,
): ColumnDef<Features, TRow, unknown>[] {
  const helper = createColumnHelper<Features, TRow>();
  const defs: ColumnDef<Features, TRow, unknown>[] = columns.map((c) =>
    helper.accessor((row: TRow) => c.getValue(row), { id: c.id, header: c.header }) as ColumnDef<Features, TRow, unknown>,
  );
  if (withActions) defs.push(helper.display({ id: ACTIONS_COLUMN_ID, header: '' }) as ColumnDef<Features, TRow, unknown>);
  return defs;
}

export interface EditableTableProps<TRow extends object> {
  rows: TRow[];
  columns: readonly EditableColumn<TRow>[];
  getRowId: (row: TRow) => string;
  /** Called when an edit commits a changed value (after the column's `normalize`). */
  onCellCommit: (rowId: string, columnId: string, value: string) => void;
  /** When given, each row gets a ✕ delete button. */
  onDeleteRow?: (rowId: string) => void;
  /** When given, each row gets ↑/↓ buttons that move it one place (delta -1 = up, +1 = down)
   *  in the owner's data. Only meaningful while rows show in data order (no sorting). */
  onMoveRow?: (rowId: string, delta: -1 | 1) => void;
  /** Validation messages keyed by `cellKey`; those cells are drawn invalid, with the message as tooltip. */
  cellIssues?: ReadonlyMap<string, string>;
  /** A just-added row whose first cell should open for editing. */
  autoEditRowId?: string | null;
  /** Called once that auto-edit is over (or another edit took its place), so the owner can clear `autoEditRowId`. */
  onAutoEditDone?: () => void;
  /** Shown in place of the rows when there are none. */
  emptyMessage: ReactNode;
  /** Prefix of every testid: `${prefix}-${columnId}-cell-${rowId}` / `…-input-…` / `…-select-…`,
   *  `${prefix}-up-button-${rowId}`, `…-down-button-…`, `…-delete-button-…`. */
  testIdPrefix: string;
  ariaLabel: string;
}

/**
 * Generic editable table on TanStack Table v9. Click a cell (or press Enter/F2 on
 * it) to edit; Enter or blur commits, Esc cancels, Tab/Shift+Tab commits and
 * moves to the next/previous cell. The owner keeps the data: edits arrive through
 * `onCellCommit` / `onDeleteRow`, and new rows are added by the owner (optionally
 * opened for editing via `autoEditRowId`). Columns are as wide as their content
 * (never truncated), and the table scrolls both ways inside its pane under a
 * sticky header.
 *
 * See: (editable_table.md)
 */
export default function EditableTable<TRow extends object>({
  rows,
  columns,
  getRowId,
  onCellCommit,
  onDeleteRow,
  onMoveRow,
  cellIssues,
  autoEditRowId,
  onAutoEditDone,
  emptyMessage,
  testIdPrefix,
  ariaLabel,
}: EditableTableProps<TRow>) {
  const hasActions = !!onDeleteRow || !!onMoveRow;
  // The cell being edited. Transient UI state, so local rather than in the store.
  const [editing, setEditing] = useState<CellAddress | null>(null);
  // Key of the cell whose display button should take focus when it mounts: set when
  // Enter/Esc ends an edit, so keyboard users stay on the cell they were editing.
  const [returnFocusKey, setReturnFocusKey] = useState<string | null>(null);

  const table = useTable({
    features,
    columns: toColumnDefs(columns, hasActions),
    data: rows,
    getRowId: (row) => getRowId(row),
  });

  const specById = new Map(columns.map((c) => [c.id, c]));
  const rowIds = rows.map(getRowId);
  const columnIds = columns.map((c) => c.id);
  const firstColumnId = columnIds[0];

  // The edit in effect: an explicit one, else a pending auto-edit of a just-added row.
  // One whose row has gone (e.g. the owner switched to another set of rows) is dropped.
  const requested: CellAddress | null = editing
    ?? (autoEditRowId && firstColumnId ? { rowId: autoEditRowId, columnId: firstColumnId } : null);
  const active = requested && rowIds.includes(requested.rowId) ? requested : null;
  const activeKey = active ? cellKey(active) : null;

  // Every change of the edited cell retires a pending auto-edit, so it can't reopen later.
  const changeEditing = (next: CellAddress | null) => {
    setEditing(next);
    if (autoEditRowId) onAutoEditDone?.();
  };

  const commitValue = (addr: CellAddress, draft: string) => {
    const spec = specById.get(addr.columnId);
    const row = rows.find((r) => getRowId(r) === addr.rowId);
    if (!spec || !row) return;
    const value = spec.editor.kind === 'text' && spec.editor.normalize ? spec.editor.normalize(draft) : draft;
    if (value !== spec.getValue(row)) onCellCommit(addr.rowId, addr.columnId, value);
  };

  const startEdit = (addr: CellAddress) => {
    setReturnFocusKey(null);
    changeEditing(addr);
  };

  const commit = (addr: CellAddress, draft: string, how: CommitHow) => {
    commitValue(addr, draft);
    const key = cellKey(addr);
    // Only end the edit if it is still this cell's: a late blur must not close an edit
    // that has meanwhile moved to another cell.
    setEditing((prev) => (prev === null || cellKey(prev) === key ? null : prev));
    if (autoEditRowId) onAutoEditDone?.();
    setReturnFocusKey(how === 'enter' ? key : null);
  };

  // A select cell lost focus: its edit (if it had one) is over. Its value was already
  // committed on change, so there is nothing to commit here.
  const endSelectEdit = (addr: CellAddress) => {
    const key = cellKey(addr);
    setEditing((prev) => (prev !== null && cellKey(prev) === key ? null : prev));
  };

  const cancel = (addr: CellAddress) => {
    changeEditing(null);
    setReturnFocusKey(cellKey(addr));
  };

  const tab = (addr: CellAddress, draft: string, dir: 1 | -1): boolean => {
    const next = nextCellAddress(rowIds, columnIds, addr, dir);
    if (!next) return false;
    commitValue(addr, draft);
    startEdit(next);
    return true;
  };

  const colCount = columnIds.length + (hasActions ? 1 : 0);
  // Fits the ↑ ↓ ✕ cluster, or just the ✕. A set width, so the column never takes a share of
  // the spare space when the table stretches to fill its pane.
  const actionsWidthClass = onMoveRow ? 'w-28' : 'w-12';
  const lastIndex = rows.length - 1;

  return (
    <div className={TABLE_SCROLL}>
      <table className={TABLE_CLASS} aria-label={ariaLabel} data-testid={`${testIdPrefix}-table`}>
        <thead>
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                const spec = specById.get(header.column.id);
                return (
                  <th
                    key={header.id}
                    colSpan={header.colSpan}
                    scope="col"
                    className={clsx(TABLE_HEAD_CELL, spec ? spec.minWidthClass : actionsWidthClass)}
                  >
                    {header.isPlaceholder || !spec ? null : spec.header}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id} className={TABLE_ROW} data-testid={`${testIdPrefix}-row-${row.id}`}>
              {row.getAllCells().map((cell) => {
                const columnId = cell.column.id;
                if (columnId === ACTIONS_COLUMN_ID) {
                  // Grouped without a gap so the icons sit close together.
                  return (
                    <td key={cell.id} className={TABLE_CELL}>
                      <div className="flex items-center justify-end">
                        {onMoveRow && (
                          <>
                            <button
                              type="button"
                              title="Move up"
                              aria-label="Move row up"
                              onClick={() => onMoveRow(row.id, -1)}
                              disabled={row.index === 0}
                              className={BUTTON_CLASS_TABLE_ROW_ACTION}
                              data-testid={`${testIdPrefix}-up-button-${row.id}`}
                            >
                              <ArrowUpIcon className="w-5 h-5" />
                            </button>
                            <button
                              type="button"
                              title="Move down"
                              aria-label="Move row down"
                              onClick={() => onMoveRow(row.id, 1)}
                              disabled={row.index === lastIndex}
                              className={BUTTON_CLASS_TABLE_ROW_ACTION}
                              data-testid={`${testIdPrefix}-down-button-${row.id}`}
                            >
                              <ArrowDownIcon className="w-5 h-5" />
                            </button>
                          </>
                        )}
                        {onDeleteRow && (
                          <button
                            type="button"
                            title="Delete row"
                            aria-label="Delete row"
                            onClick={() => onDeleteRow(row.id)}
                            className={BUTTON_CLASS_TABLE_ROW_DELETE}
                            data-testid={`${testIdPrefix}-delete-button-${row.id}`}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </td>
                  );
                }
                const spec = specById.get(columnId);
                if (!spec) return <td key={cell.id} className={TABLE_CELL} />;
                const addr = { rowId: row.id, columnId };
                const key = cellKey(addr);
                const rawValue = cell.getValue();
                const value = typeof rawValue === 'string' ? rawValue : '';
                const editor = spec.editor;
                if (editor.kind === 'select') {
                  return (
                    <td key={cell.id} className={TABLE_CELL}>
                      <EditableSelectCell
                        value={value}
                        label={spec.header}
                        options={editor.options}
                        isEditing={key === activeKey}
                        testIdBase={`${testIdPrefix}-${columnId}`}
                        rowId={row.id}
                        onChange={(v) => commitValue(addr, v)}
                        onBlur={() => endSelectEdit(addr)}
                        onTab={(dir) => tab(addr, value, dir)}
                      />
                    </td>
                  );
                }
                return (
                  <td key={cell.id} className={TABLE_CELL}>
                    <EditableTextCell
                      value={value}
                      label={spec.header}
                      placeholder={editor.placeholder}
                      isEditing={key === activeKey}
                      issue={cellIssues?.get(key)}
                      focusOnMount={key === returnFocusKey}
                      testIdBase={`${testIdPrefix}-${columnId}`}
                      rowId={row.id}
                      onStartEdit={() => startEdit(addr)}
                      onCommit={(draft, how) => commit(addr, draft, how)}
                      onCancel={() => cancel(addr)}
                      onTab={(draft, dir) => tab(addr, draft, dir)}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={colCount} className="px-2 py-3 text-slate-500 text-sm">
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
