import { EditorSelection } from '@codemirror/state';
import type { ChangeSpec, EditorState, TransactionSpec } from '@codemirror/state';
import type { Command } from '@codemirror/view';
import { frontMatterEndLine } from './editorFrontMatterUtil';

/**
 * Ctrl+Enter in the Markdown editor: toggles GFM task-list items (`- [ ] item` / `- [x] item`).
 * See: (USER_GUIDE.md#task-lists)
 * See: (USER_GUIDE.md#editor-keyboard-shortcuts)
 */

// A task item: indent (1), list marker (2), spacing (3), the box's state char (4). The box must be
// followed by whitespace or the end of the line, as GFM requires.
const TASK_RE = /^(\s*)([-*+]|\d+[.)])(\s+)\[([ xX])\](?=\s|$)/;
// A list item without a box: indent, marker and spacing (the box goes right after them).
const LIST_RE = /^(\s*)([-*+]|\d+[.)])(\s+)/;
const INDENT_RE = /^\s*/;

/**
 * The transaction Ctrl+Enter applies, or null when it should do nothing (so the key falls
 * through). Works on every distinct line any selection range touches:
 * - When every non-blank line is already a task, they are all checked if any is unchecked,
 *   and all unchecked otherwise. One uniform result, so a mixed selection isn't scrambled.
 * - Otherwise the lines that aren't tasks become unchecked tasks (and existing tasks are left
 *   alone): a list item gets `[ ] ` after its marker, and any other line gets `- [ ] ` after
 *   its indent. Blank lines are skipped, unless the selection is just one blank line.
 * Nothing happens if any of the lines is in the YAML front matter.
 *
 * A cursor at an insertion point ends up after the inserted text, so on a blank line you can
 * type the item right away.
 */
export function computeTaskToggle(state: EditorState): TransactionSpec | null {
  const { doc, selection } = state;

  const lineNumbers = new Set<number>();
  for (const range of selection.ranges) {
    const first = doc.lineAt(range.from).number;
    // A range ending at the very start of a line (as a whole-line selection does) doesn't touch it.
    const endLine = doc.lineAt(range.to);
    const last = range.to > range.from && endLine.from === range.to ? endLine.number - 1 : endLine.number;
    for (let n = first; n <= last; n++) lineNumbers.add(n);
  }

  const fmEnd = frontMatterEndLine(doc);
  if (fmEnd > 0 && [...lineNumbers].some((n) => n <= fmEnd)) return null;

  const lines = [...lineNumbers].sort((a, b) => a - b).map((n) => doc.line(n));
  const nonBlank = lines.filter((line) => line.text.trim() !== '');
  const targets = nonBlank.length > 0 ? nonBlank : lines;

  const changes: ChangeSpec[] = [];
  const tasks = targets.map((line) => ({ line, match: TASK_RE.exec(line.text) }));

  if (tasks.every((t) => t.match)) {
    const check = tasks.some((t) => t.match?.[4] === ' ');
    for (const { line, match } of tasks) {
      if (!match) continue;
      // The match ends right after `]` (the lookahead consumes nothing), so the state char is 2 back.
      const boxPos = line.from + match[0].length - 2;
      const insert = check ? 'x' : ' ';
      if (match[4] !== insert) changes.push({ from: boxPos, to: boxPos + 1, insert });
    }
  } else {
    for (const { line, match } of tasks) {
      if (match) continue;
      const list = LIST_RE.exec(line.text);
      if (list) {
        changes.push({ from: line.from + list[0].length, insert: '[ ] ' });
      } else {
        const indent = INDENT_RE.exec(line.text)?.[0].length ?? 0;
        changes.push({ from: line.from + indent, insert: '- [ ] ' });
      }
    }
  }

  if (changes.length === 0) return null;

  const changeSet = state.changes(changes);
  const ranges = selection.ranges.map((r) =>
    EditorSelection.range(changeSet.mapPos(r.anchor, 1), changeSet.mapPos(r.head, 1)),
  );
  return {
    changes: changeSet,
    selection: EditorSelection.create(ranges, selection.mainIndex),
    userEvent: 'input',
    scrollIntoView: true,
  };
}

/**
 * CodeMirror command for {@link computeTaskToggle}. Always claims the key, even when there is
 * nothing to change (front matter): in a Markdown editor Ctrl+Enter only ever toggles tasks, and
 * must not fall through to the default keymap's insertBlankLine.
 */
export const toggleTaskList: Command = (view) => {
  const spec = computeTaskToggle(view.state);
  if (spec) view.dispatch(spec);
  return true;
};
