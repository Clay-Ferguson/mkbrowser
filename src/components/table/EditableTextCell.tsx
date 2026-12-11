import { useRef, useState } from 'react';
import {
  BUTTON_CLASS_TABLE_CELL,
  BUTTON_CLASS_TABLE_CELL_INVALID,
  TABLE_CELL_INPUT,
  TABLE_CELL_INPUT_INVALID,
  TABLE_CELL_INPUT_SIZER,
  TABLE_CELL_INPUT_WRAP,
  TABLE_CELL_PLACEHOLDER,
} from '../../renderer/styles';

/** How a cell edit ended with a commit: Enter returns focus to the cell, blur leaves focus where it went. */
export type CommitHow = 'enter' | 'blur';

interface EditableTextCellProps {
  value: string;
  /** Column header, used as the input's accessible name. */
  label: string;
  placeholder?: string;
  isEditing: boolean;
  /** Validation message for this cell, or undefined when it's valid. */
  issue?: string;
  /** Focus the display button when it mounts (after an Enter/Esc ends an edit). */
  focusOnMount: boolean;
  /** `${testIdPrefix}-${columnId}`; the row id is appended. */
  testIdBase: string;
  rowId: string;
  onStartEdit: () => void;
  onCommit: (draft: string, how: CommitHow) => void;
  onCancel: () => void;
  /** Tab (dir 1) / Shift+Tab (dir -1): commit and move. Returns false when there's no cell to
   *  move to, so the browser's normal Tab runs (and the blur that follows commits). */
  onTab: (draft: string, dir: 1 | -1) => boolean;
}

/**
 * One text cell of an EditableTable: a full-width button showing the value, which
 * becomes an input while the cell is being edited. Receives plain values only —
 * never TanStack row/cell objects — so the React Compiler can't serve it stale
 * state. See: (editable_table.md#react-compiler-rules)
 */
export default function EditableTextCell(props: EditableTextCellProps) {
  const { value, placeholder, isEditing, issue, focusOnMount, testIdBase, rowId, onStartEdit } = props;
  if (isEditing) return <CellTextInput {...props} />;
  return (
    <button
      type="button"
      onClick={onStartEdit}
      onKeyDown={(e) => {
        if (e.key === 'F2') { e.preventDefault(); onStartEdit(); }
      }}
      autoFocus={focusOnMount}
      aria-invalid={issue ? true : undefined}
      title={issue}
      className={issue ? BUTTON_CLASS_TABLE_CELL_INVALID : BUTTON_CLASS_TABLE_CELL}
      data-testid={`${testIdBase}-cell-${rowId}`}
    >
      {value || <span className={TABLE_CELL_PLACEHOLDER}>{placeholder ?? ' '}</span>}
    </button>
  );
}

/**
 * The cell's input while editing. Mounted fresh for each edit, so its draft
 * starts from the cell's current value; nothing reaches the table's data until
 * the edit is committed. A hidden copy of the draft sits under the input and sets
 * its width, so the column grows to fit the text as it is typed.
 * See: (editable_table.md#column-widths)
 */
function CellTextInput({ value, label, placeholder, issue, testIdBase, rowId, onCommit, onCancel, onTab }: EditableTextCellProps) {
  const [draft, setDraft] = useState(value);
  // Set once Enter/Esc/Tab has ended the edit, so the blur that follows (if the
  // browser fires one as the input unmounts) doesn't commit a second time — or,
  // after Esc, commit at all.
  const endedRef = useRef(false);
  return (
    <div className={TABLE_CELL_INPUT_WRAP}>
      <span className={TABLE_CELL_INPUT_SIZER} aria-hidden="true">{draft || placeholder || ' '}</span>
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={() => {
          if (!endedRef.current) onCommit(draft, 'blur');
        }}
        onKeyDown={(e) => {
          // Enter/Escape during IME composition confirm/cancel the composition itself — not the edit.
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            endedRef.current = true;
            onCommit(draft, 'enter');
          } else if (e.key === 'Escape') {
            e.preventDefault();
            endedRef.current = true;
            onCancel();
          } else if (e.key === 'Tab') {
            if (onTab(draft, e.shiftKey ? -1 : 1)) {
              e.preventDefault();
              endedRef.current = true;
            }
          }
        }}
        autoFocus
        size={1}
        placeholder={placeholder}
        aria-label={label}
        aria-invalid={issue ? true : undefined}
        title={issue}
        className={issue ? TABLE_CELL_INPUT_INVALID : TABLE_CELL_INPUT}
        data-testid={`${testIdBase}-input-${rowId}`}
      />
    </div>
  );
}
