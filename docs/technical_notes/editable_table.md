# Editable Table (`EditableTable`)

A reusable, editable grid built on **TanStack Table v9** (`@tanstack/react-table`, a renderer-only `devDependency`). It is used today by the right pane of the **Tags editor** (`TagsEditorView.tsx`, one row per tag) and is designed for the **Types editor** to adopt next (one row per property).

Files, all in `src/components/table/`:

| File | Role |
|------|------|
| `EditableTable.tsx` | The generic `EditableTable<TRow>` component: TanStack wiring, edit state, keyboard model, layout |
| `EditableTextCell.tsx` | One text cell: a display button, which becomes an input while editing |
| `editableTableModel.ts` | Pure types and helpers: `EditableColumn`, `CellEditor`, `CellAddress`, `cellKey`, `nextCellAddress` (unit-tested in `tests/editableTableModel.test.ts`) |

Styles live with all the others in `src/renderer/styles.ts` (the "Editable tables" section).

## Data ownership

The table **owns no data**. The view passes `rows` and gets edits back through callbacks:

- `onCellCommit(rowId, columnId, value)` is called only when an edit commits a **changed** value, after the column's `normalize`.
- `onDeleteRow(rowId)` is called by the per-row ✕ button. Leave it out and there is no actions column.
- Adding rows is the owner's job (e.g. the Tags editor's ＋ in its pane header). Pass the new row's id as `autoEditRowId` to open its first cell for editing, and clear it in `onAutoEditDone`.
- `cellIssues` is a `Map` keyed by `cellKey({rowId, columnId})` that gives a validation message per invalid cell. Those cells get a red frame, `aria-invalid`, and the message as tooltip. The Tags editor builds it with `tagIssues()` in `tagsEditorModel.ts`.

So the owner's model, dirty tracking and Save/Revert are unaffected by the table. In the Tags editor, edits still go to the local draft and are written only by **Save**.

Only transient UI state lives in the table: which cell is being edited and which cell gets focus back. It is local `useState`, not the Zustand store, because nothing else reads it and it never persists. Since views never unmount, it survives tab switches anyway.

## Columns

```ts
interface EditableColumn<TRow> {
  id: string;                    // column id: passed to onCellCommit, part of every testid
  header: string;
  getValue: (row: TRow) => string;
  editor: CellEditor;            // today: { kind: 'text'; placeholder?; normalize? }
  widthClass?: string;           // e.g. 'w-1/3'; unset columns share the rest (table-fixed)
}
```

Define a view's columns as a **module-level constant** (e.g. `TAG_COLUMNS`), so the table's TanStack column defs stay stable across renders.

## Editing and keyboard model

- **Click** a cell, or press **Enter**/**Space**/**F2** on a focused cell, to edit it. The text is selected.
- **Enter** commits and keeps focus on the cell. **Esc** cancels and keeps focus on the cell.
- **Blur** commits, e.g. clicking another cell, Save, or another category.
- **Tab** / **Shift+Tab** commits and opens the next or previous cell, wrapping across rows (`nextCellAddress`). Past the last cell, the browser's normal Tab runs and the blur commits.
- While an IME composition is active, Enter and Esc belong to the composition.
- Esc calls `preventDefault()`, so App's global "Esc closes an unmodified editor" handler ignores it.

The input is a separate component (`CellTextInput`) that mounts fresh per edit, so its draft starts from the current value and nothing reaches the owner before commit. A ref flag in its event handlers (never read during render) stops the blur that may follow Enter, Esc or Tab from committing a second time.

## React Compiler rules

TanStack v9 is the first version that works with the React Compiler, but read its guide: https://tanstack.com/table/latest/docs/framework/react/guide/react-compiler. How this component follows it:

1. **Cells receive plain values, never TanStack objects.** `EditableTextCell` gets `value`, `isEditing`, `issue` and so on. Its props change whenever what it shows changes, so the compiler can never skip it with a stale `cell.getValue()` / `column.getIsSorted()`.
2. **`rows` is a prop of the component that calls `useTable`.** Data changes from outside the table (which TanStack's `Subscribe` cannot see) re-render it.
3. **No `Subscribe` is needed yet.** We register no stateful features, and the `useTable` owner renders everything. Add `Subscribe` (inside the child that reads the state) only if a table-state reader is split into its own child component that gets only stable table objects.
4. Components are module-level, with no `useCallback`, `useMemo` or `memo`. `node compiler-coverage.mjs src/components/table/*.tsx` reports all `OK`. v9's `useTable` passes the `react-hooks/incompatible-library` lint rule.
5. Don't add `@tanstack/react-virtual`: its `useVirtualizer()` is still flagged by `incompatible-library`. Row counts here are small, so the table just scrolls inside its pane under a sticky header.

## Adding sorting or pagination

v9 features are opt-in through the module-level `tableFeatures({...})` call in `EditableTable.tsx`. Today it is `tableFeatures({})` (core only, rows in data order: the Tags editor deliberately doesn't sort, because tag order is saved and the tag picker shows it).

- **Sorting:** `tableFeatures({ rowSortingFeature, sortedRowModel: createSortedRowModel(), sortFns: { alphanumeric: sortFn_alphanumeric } })`. Make the header a button calling `header.column.getToggleSortingHandler()`, and pass the **value** `header.column.getIsSorted()` into it as a prop (`sortDir`) for the indicator. The column option is `sortFn` (not v8's `sortingFn`). Sorting is view-only and doesn't reorder the owner's data. Make it opt-in per table, since it conflicts with hand-ordered rows (Types editor).
- **Pagination:** `rowPaginationFeature` plus `paginatedRowModel: createPaginatedRowModel()`, with `table.nextPage()`, `table.setPageSize()` and `initialState.pagination`. `nextCellAddress` must then use the visible page's row ids.

## Adding a new cell editor

Add a member to the `CellEditor` union in `editableTableModel.ts`, e.g. for the Types editor's property type:

```ts
interface SelectCellEditor { kind: 'select'; options: readonly { value: string; label: string }[] }
export type CellEditor = TextCellEditor | SelectCellEditor;
```

Then add a module-level `EditableSelectCell` beside `EditableTextCell` (same plain-value props, committing on change), and pick between them by `spec.editor.kind` in the body loop of `EditableTable.tsx`. Nothing else changes.

## Types editor adoption (planned)

- **Rows:** the selected type's properties.
- **Columns:** `name` (text), `description` (text, newline-stripping `normalize`), `type` (select over `PROPERTY_TYPES` with `PROPERTY_TYPE_LABELS`).
- **Move up/down:** add an optional `renderRowActions?(rowId, index)` prop rendering extra buttons beside ✕. It is a plain render function, not a component, per the compiler rules.
- The type-level Description input stays above the table.

## Styling

Every class is in `styles.ts`, in the "Editable tables" section:
- `TABLE_SCROLL`, `TABLE_CLASS`, `TABLE_HEAD_CELL` (sticky)
- `TABLE_ROW` (`group`, for hover-revealed actions), `TABLE_CELL`
- `TABLE_CELL_INPUT(_INVALID)`, `TABLE_CELL_PLACEHOLDER`
- buttons: `BUTTON_CLASS_TABLE_CELL(_INVALID)` and `BUTTON_CLASS_TABLE_ROW_DELETE`, which use only `btn-*` theme colors, per the button-color rule

## Testids

With `testIdPrefix="tags-editor-tag"`:

- `${prefix}-table`, `${prefix}-row-${rowId}`
- `${prefix}-${columnId}-cell-${rowId}` (display) / `${prefix}-${columnId}-input-${rowId}` (editing)
- `${prefix}-delete-button-${rowId}`

The e2e test is `tests/e2e/private-tags-editor-table.spec.ts`.
