# Editable Table (`EditableTable`)

A reusable, editable grid built on **TanStack Table v9** (`@tanstack/react-table`, a renderer-only `devDependency`). It is used by the right panes of the **Tags editor** (`TagsEditorView.tsx`, one row per tag) and the **Types editor** (`TypesEditorView.tsx`, one row per property of the selected type).

Files, all in `src/components/table/`:

| File | Role |
|------|------|
| `EditableTable.tsx` | The generic `EditableTable<TRow>` component: TanStack wiring, edit state, keyboard model, layout |
| `EditableTextCell.tsx` | One text cell: a display button, which becomes an input while editing |
| `EditableSelectCell.tsx` | One drop-down cell: always a `<select>`, committing on change |
| `editableTableModel.ts` | Pure types and helpers: `EditableColumn`, `CellEditor`, `CellAddress`, `cellKey`, `nextCellAddress` (unit-tested in `tests/editableTableModel.test.ts`) |

Styles live with all the others in `src/renderer/styles.ts` (the "Editable tables" section).

## Data ownership

The table **owns no data**. The view passes `rows` and gets edits back through callbacks:

- `onCellCommit(rowId, columnId, value)` is called only when an edit commits a **changed** value, after the column's `normalize`.
- `onDeleteRow(rowId)` is called by the per-row ✕ button.
- `onMoveRow(rowId, delta)` (delta `-1` = up, `+1` = down) is called by the per-row ↑/↓ buttons; the owner swaps the row with its neighbor. The first row's ↑ and the last row's ↓ are disabled (and invisible, so icons stay aligned). It assumes rows show in data order, which is always true while the table doesn't sort.
- Leave both out and there is no actions column.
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
  editor: CellEditor;            // { kind: 'text'; placeholder?; normalize? } | { kind: 'select'; options }
  minWidthClass?: string;        // e.g. 'min-w-48'; a floor only, see "Column widths"
}
```

Define a view's columns as a **module-level constant** (e.g. `TAG_COLUMNS`), so the table's TanStack column defs stay stable across renders.

## Column widths

Columns are **sized to their content and never truncate**. A long name or description makes its column as wide as the text, and the pane scrolls sideways (`TABLE_SCROLL` is `overflow-auto` both ways) once the table is wider than it.

- **The table** (`TABLE_CLASS`) uses auto layout with `w-max min-w-full`. `w-max` makes each column as wide as its widest cell. `min-w-full` stretches the columns to fill the pane while the content is narrower than it.
- **Display cells** are `whitespace-pre`: one line, spaces kept as typed, never wrapped or cut off. There is no value tooltip, since the whole value is always shown.
- **The edit input grows as you type.** An `<input>` doesn't size to its text, so `CellTextInput` puts it in a one-cell grid (`TABLE_CELL_INPUT_WRAP`) over a hidden copy of the draft (`TABLE_CELL_INPUT_SIZER`). The copy has the input's padding, border and font, so it sets the column's width, and the input (`size={1}`, `w-full`) fills it. The column doesn't jump when an edit starts, because the display button has the same padding and border. Chromium scrolls the pane to keep the caret in view while typing.
- **Select cells** are as wide as their longest option.
- **`minWidthClass`** (on the header cell) is only a floor, so a column of short values doesn't get too narrow. Use `min-w-*` classes; a fixed `w-*` would be overridden by the content anyway.
- **The actions column** has a set width (`w-28` with ↑/↓, else `w-12`), so it never takes a share of the spare space.

## Editing and keyboard model

For text cells:

- **Click** a cell, or press **Enter**/**Space**/**F2** on a focused cell, to edit it. The text is selected.
- **Enter** commits and keeps focus on the cell. **Esc** cancels and keeps focus on the cell.
- **Blur** commits, e.g. clicking another cell, Save, or another category.
- **Tab** / **Shift+Tab** commits and opens the next or previous cell, wrapping across rows (`nextCellAddress`). Past the last cell, the browser's normal Tab runs and the blur commits.
- While an IME composition is active, Enter and Esc belong to the composition.
- Esc calls `preventDefault()`, so App's global "Esc closes an unmodified editor" handler ignores it.

### Select cells

A `{ kind: 'select', options: [{ value, label }] }` column (the Types editor's **Type**) renders `EditableSelectCell`. It works differently from a text cell:

- **It is always a `<select>`.** There is no display-then-edit step, so one click opens the list.
- **A pick commits at once**, since there is no draft to confirm or cancel. `onCellCommit` receives the option's `value`. The owner should check it (e.g. `isPropertyType`) before storing it.
- **Tab from a neighboring cell lands on it.** It focuses itself from an effect when it becomes the edited cell, because it stays mounted and can't rely on `autoFocus`. Tab and Shift+Tab move on from it, and losing focus ends its edit.

### Implementation notes

The input is a separate component (`CellTextInput`) that mounts fresh per edit, so its draft starts from the current value and nothing reaches the owner before commit. A ref flag in its event handlers (never read during render) stops the blur that may follow Enter, Esc or Tab from committing a second time.

## React Compiler rules

TanStack v9 is the first version that works with the React Compiler, but read its guide: https://tanstack.com/table/latest/docs/framework/react/guide/react-compiler. How this component follows it:

1. **Cells receive plain values, never TanStack objects.** `EditableTextCell` and `EditableSelectCell` get `value`, `isEditing`, `issue` and so on. Its props change whenever what it shows changes, so the compiler can never skip it with a stale `cell.getValue()` / `column.getIsSorted()`.
2. **`rows` is a prop of the component that calls `useTable`.** Data changes from outside the table (which TanStack's `Subscribe` cannot see) re-render it.
3. **No `Subscribe` is needed yet.** We register no stateful features, and the `useTable` owner renders everything. Add `Subscribe` (inside the child that reads the state) only if a table-state reader is split into its own child component that gets only stable table objects.
4. Components are module-level, with no `useCallback`, `useMemo` or `memo`. `node compiler-coverage.mjs src/components/table/*.tsx` reports all `OK`. v9's `useTable` passes the `react-hooks/incompatible-library` lint rule.
5. Don't add `@tanstack/react-virtual`: its `useVirtualizer()` is still flagged by `incompatible-library`. Row counts here are small, so the table just scrolls inside its pane under a sticky header.

## Adding sorting or pagination

v9 features are opt-in through the module-level `tableFeatures({...})` call in `EditableTable.tsx`. Today it is `tableFeatures({})` (core only, rows in data order). Neither editor sorts: tag order is saved and the tag picker shows it, and property order is set by hand with ↑/↓.

- **Sorting:** `tableFeatures({ rowSortingFeature, sortedRowModel: createSortedRowModel(), sortFns: { alphanumeric: sortFn_alphanumeric } })`. Make the header a button calling `header.column.getToggleSortingHandler()`, and pass the **value** `header.column.getIsSorted()` into it as a prop (`sortDir`) for the indicator. The column option is `sortFn` (not v8's `sortingFn`). Sorting is view-only and doesn't reorder the owner's data. Make it opt-in per table, since it conflicts with hand-ordered rows: `onMoveRow` relies on `row.index` matching the display order, so turn the ↑/↓ buttons off while a sort is active.
- **Pagination:** `rowPaginationFeature` plus `paginatedRowModel: createPaginatedRowModel()`, with `table.nextPage()`, `table.setPageSize()` and `initialState.pagination`. `nextCellAddress` must then use the visible page's row ids.

## Adding a new cell editor

Add a member to the `CellEditor` union in `editableTableModel.ts`. Add a module-level cell component beside `EditableTextCell` / `EditableSelectCell`, with plain-value props only. Then branch on `spec.editor.kind` in the body loop of `EditableTable.tsx`. `EditableSelectCell` is the model to follow for an editor that commits immediately; `EditableTextCell` is the model for one with a draft.

## Types editor

- **Rows:** the selected type's properties, in property order.
- **Columns:** `PROPERTY_COLUMNS` in `TypesEditorView.tsx`: **Name** (text), **Type** (select over `PROPERTY_TYPES`, labeled by `PROPERTY_TYPE_LABELS`), **Description** (text, newline-stripping `normalize`).
- `propertyPatch()` maps a committed column and value to a property update.
- **Rows have ↑/↓/✕.** `onMoveRow` is wired to the view's `moveProperty`.
- **Inline issues** come from `propertyIssues()` in `typesEditorModel.ts`, which applies the same rules as `validate`.
- The type-level Description input stays above the table.

## Styling

Every class is in `styles.ts`, in the "Editable tables" section:
- `TABLE_SCROLL`, `TABLE_CLASS` (content-sized columns), `TABLE_HEAD_CELL` (sticky, `whitespace-nowrap`)
- `TABLE_ROW` (`group`, for hover-revealed actions), `TABLE_CELL`
- `TABLE_CELL_INPUT(_INVALID)`, `TABLE_CELL_INPUT_WRAP` + `TABLE_CELL_INPUT_SIZER` (the input grows with its text), `TABLE_CELL_PLACEHOLDER`
- `TABLE_CELL_SELECT` + `TABLE_CELL_SELECT_CHEVRON`: the drop-down is `appearance-none` with a heroicons chevron, because Chromium's native drop-down paints its own darker box that ignores the row's hover tint
- buttons: `BUTTON_CLASS_TABLE_CELL(_INVALID)`, `BUTTON_CLASS_TABLE_ROW_ACTION` (↑/↓) and `BUTTON_CLASS_TABLE_ROW_DELETE`, built from the `btn-*` button constants, per the button-color rule

## Testids

With `testIdPrefix` set (`tags-editor-tag`, `types-editor-property`):

- `${prefix}-table`, `${prefix}-row-${rowId}`
- `${prefix}-${columnId}-cell-${rowId}` (display) / `${prefix}-${columnId}-input-${rowId}` (editing) / `${prefix}-${columnId}-select-${rowId}` (drop-down)
- `${prefix}-up-button-${rowId}`, `${prefix}-down-button-${rowId}`, `${prefix}-delete-button-${rowId}`

The e2e tests are `tests/e2e/private-tags-editor-table.spec.ts` and `tests/e2e/private-types-editor-table.spec.ts`; `custom-data-types-demo.spec.ts` also fills a properties table.
