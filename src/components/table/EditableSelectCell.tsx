import { useEffect, useRef } from 'react';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { TABLE_CELL_SELECT, TABLE_CELL_SELECT_CHEVRON } from '../../renderer/styles';
import type { SelectOption } from './editableTableModel';

interface EditableSelectCellProps {
  value: string;
  /** Column header, used as the select's accessible name. */
  label: string;
  options: readonly SelectOption[];
  /** True when Tab/Shift+Tab moved the edit onto this cell: it takes focus. */
  isEditing: boolean;
  /** `${testIdPrefix}-${columnId}`; the row id is appended. */
  testIdBase: string;
  rowId: string;
  /** A new option was picked: commit it. */
  onChange: (value: string) => void;
  /** Focus left the cell: the edit (if it was this cell's) is over. */
  onBlur: () => void;
  /** Tab (dir 1) / Shift+Tab (dir -1): move to the next/previous cell. Returns false when there's
   *  no cell to move to, so the browser's normal Tab runs. */
  onTab: (dir: 1 | -1) => boolean;
}

/**
 * A drop-down cell of an EditableTable. Unlike a text cell it has no separate
 * display state: the `<select>` is always rendered (so one click opens it) and a
 * pick commits at once. Receives plain values only, never TanStack row/cell
 * objects. See: (editable_table.md#select-cells)
 */
export default function EditableSelectCell({ value, label, options, isEditing, testIdBase, rowId, onChange, onBlur, onTab }: EditableSelectCellProps) {
  const selectRef = useRef<HTMLSelectElement>(null);

  // The select stays mounted, so (unlike a text cell's input) it can't rely on autoFocus
  // when Tab moves the edit onto it.
  useEffect(() => {
    if (isEditing) selectRef.current?.focus();
  }, [isEditing]);

  return (
    <div className="relative">
      <select
        ref={selectRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        onKeyDown={(e) => {
          if (e.key === 'Tab' && onTab(e.shiftKey ? -1 : 1)) e.preventDefault();
        }}
        aria-label={label}
        className={TABLE_CELL_SELECT}
        data-testid={`${testIdBase}-select-${rowId}`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <ChevronDownIcon className={TABLE_CELL_SELECT_CHEVRON} aria-hidden="true" />
    </div>
  );
}
