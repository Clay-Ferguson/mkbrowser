import { clsx } from 'clsx';

export interface ComboBoxOption<T extends string = string> {
  value: T;
  label: string;
}

interface ComboBoxProps<T extends string> {
  value: T;
  options: readonly ComboBoxOption<T>[];
  onChange: (value: T) => void;
  /** Smaller padding, for rows of compact inputs (DLG_INPUT_CLASS_ALT_COMPACT). */
  compact?: boolean;
  /**
   * Layout classes only, normally a width: the closed box is otherwise as wide as
   * the *selected* label, so it would change size whenever the selection does.
   */
  className?: string;
  id?: string;
  'aria-label'?: string;
  'data-testid'?: string;
}

/**
 * The app's standard drop-down: pick one of a fixed list of options (no typing).
 *
 * It is a native `<select>`, so keyboard use (arrows, Enter, Escape, type-ahead),
 * accessibility, and drawing the list above dialogs and scroll containers all come
 * from the browser. The look of both the box and its open list is the `combo-box`
 * class in src/index.css, which relies on `appearance: base-select`.
 *
 * See: (DEVELOPER_GUIDE.md#drop-downs-use-combobox)
 */
function ComboBox<T extends string>({
  value,
  options,
  onChange,
  compact = false,
  className,
  id,
  'aria-label': ariaLabel,
  'data-testid': dataTestId,
}: ComboBoxProps<T>) {
  const isListed = options.some((option) => option.value === value);
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      aria-label={ariaLabel}
      data-testid={dataTestId}
      className={clsx('combo-box', compact && 'combo-box-compact', className)}
    >
      {/* A value missing from the list (e.g. a persona name left behind in a hand-edited
          config) is still shown as is. Without this the browser would display the first
          option, as if that one were selected. */}
      {!isListed && <option value={value} hidden>{value}</option>}
      {options.map((option) => (
        <option key={option.value} value={option.value}>{option.label}</option>
      ))}
    </select>
  );
}

export default ComboBox;
