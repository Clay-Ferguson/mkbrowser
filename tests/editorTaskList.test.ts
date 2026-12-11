/**
 * Ctrl+Enter's task-list toggle in the Markdown editor (editorTaskListUtil.ts).
 */
import { describe, it, expect } from 'vitest';
import { EditorSelection, EditorState } from '@codemirror/state';
import { computeTaskToggle } from '../src/renderer/editor/editorTaskListUtil';

/** A state whose cursor sits at `|` in `text` (the `|` itself is removed). */
function prepare(text: string): EditorState {
  const pos = text.indexOf('|');
  return EditorState.create({ doc: text.slice(0, pos) + text.slice(pos + 1), selection: { anchor: pos } });
}

function withCursor(state: EditorState, pos: number): EditorState {
  return state.update({ selection: { anchor: pos } }).state;
}

function select(doc: string, anchor: number, head: number): EditorState {
  return EditorState.create({ doc, selection: EditorSelection.single(anchor, head) });
}

/** Applies the toggle; returns the new doc with `|` marking the main cursor head. */
function toggle(state: EditorState): string | null {
  const spec = computeTaskToggle(state);
  if (!spec) return null;
  const next = state.update(spec).state;
  const doc = next.doc.toString();
  const head = next.selection.main.head;
  return doc.slice(0, head) + '|' + doc.slice(head);
}

function toggleDoc(state: EditorState): string | null {
  const spec = computeTaskToggle(state);
  return spec ? state.update(spec).state.doc.toString() : null;
}

describe('computeTaskToggle — single line', () => {
  it('checks an unchecked item and keeps the cursor', () => {
    expect(toggle(prepare('- [ ] buy |milk'))).toBe('- [x] buy |milk');
  });

  it('unchecks a checked item (x or X)', () => {
    expect(toggle(prepare('- [x] done|'))).toBe('- [ ] done|');
    expect(toggle(prepare('- [X] done|'))).toBe('- [ ] done|');
  });

  it('handles other markers and ordered lists', () => {
    expect(toggleDoc(prepare('* [ ] a|'))).toBe('* [x] a');
    expect(toggleDoc(prepare('+ [x] a|'))).toBe('+ [ ] a');
    expect(toggleDoc(prepare('3. [ ] a|'))).toBe('3. [x] a');
    expect(toggleDoc(prepare('3) [ ] a|'))).toBe('3) [x] a');
  });

  it('handles indented (nested) items', () => {
    expect(toggleDoc(prepare('- [ ] parent\n    - [ ] chi|ld'))).toBe('- [ ] parent\n    - [x] child');
  });

  it('adds a box to a list item without one', () => {
    expect(toggle(prepare('- it|em'))).toBe('- [ ] it|em');
    expect(toggle(prepare('1. it|em'))).toBe('1. [ ] it|em');
    expect(toggle(prepare('  * it|em'))).toBe('  * [ ] it|em');
  });

  it('does not take `[x]text` (no space after the box) for a task', () => {
    expect(toggleDoc(prepare('- [x]text|'))).toBe('- [ ] [x]text');
  });

  it('turns a plain line into an unchecked task, after its indent', () => {
    expect(toggle(prepare('plain |text'))).toBe('- [ ] plain |text');
    expect(toggleDoc(prepare('  indented|'))).toBe('  - [ ] indented');
  });

  it('moves a cursor at the insertion point past the inserted text', () => {
    expect(toggle(prepare('|text'))).toBe('- [ ] |text');
  });

  it('turns a blank line into an empty task with the cursor at its end', () => {
    expect(toggle(prepare('a\n|\nb'))).toBe('a\n- [ ] |\nb');
  });
});

describe('computeTaskToggle — selections', () => {
  const MIXED = '- [ ] one\n- [x] two\n- [ ] three';

  it('checks every item of a mixed selection', () => {
    expect(toggleDoc(select(MIXED, 0, MIXED.length))).toBe('- [x] one\n- [x] two\n- [x] three');
  });

  it('unchecks every item when all are checked', () => {
    const doc = '- [x] one\n- [X] two';
    expect(toggleDoc(select(doc, 0, doc.length))).toBe('- [ ] one\n- [ ] two');
  });

  it('converts non-task lines and leaves existing tasks alone', () => {
    const doc = '- [x] one\n- two\nthree';
    expect(toggleDoc(select(doc, 0, doc.length))).toBe('- [x] one\n- [ ] two\n- [ ] three');
  });

  it('skips blank lines inside a multi-line selection', () => {
    const doc = 'one\n\ntwo';
    expect(toggleDoc(select(doc, 0, doc.length))).toBe('- [ ] one\n\n- [ ] two');
  });

  it('ignores the line a selection merely ends at the start of', () => {
    const doc = '- [ ] one\n- [ ] two';
    expect(toggleDoc(select(doc, 0, doc.indexOf('- [ ] two')))).toBe('- [x] one\n- [ ] two');
  });

  it('handles several cursors', () => {
    const doc = '- [ ] one\nmid\n- [ ] two';
    const state = EditorState.create({
      doc,
      selection: EditorSelection.create([EditorSelection.cursor(2), EditorSelection.cursor(doc.length)]),
      extensions: [EditorState.allowMultipleSelections.of(true)],
    });
    expect(toggleDoc(state)).toBe('- [x] one\nmid\n- [x] two');
  });
});

describe('computeTaskToggle — front matter', () => {
  const DOC = '---\nid: abc\n---\n- [ ] item';

  it('does nothing on a front-matter line', () => {
    expect(computeTaskToggle(withCursor(EditorState.create({ doc: DOC }), 5))).toBeNull();
  });

  it('works on the body below the front matter', () => {
    expect(toggleDoc(withCursor(EditorState.create({ doc: DOC }), DOC.length))).toBe('---\nid: abc\n---\n- [x] item');
  });

  it('does nothing when a selection reaches into the front matter', () => {
    expect(computeTaskToggle(select(DOC, 5, DOC.length))).toBeNull();
  });
});
