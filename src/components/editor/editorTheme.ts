import { EditorView } from '@codemirror/view';
import { type FontSize } from '../../store';
import { MONO_FONT_STACK } from '../../renderer/styles';

export const FONT_SIZE_MAP: Record<FontSize, string> = {
  small: '12px',
  medium: '14px',
  large: '16px',
  xlarge: '18px',
};

// Inset between the editor's edges and its text. Hosts render the editor flush against their
// edges (so the scrollbars sit on the border rather than floating inside padding), and this
// stands in for the padding they dropped. Matches the entry body's `px-6 py-4` — the 18px
// sides plus CodeMirror's stock 6px/2px `.cm-line` padding make 24px.
const EDITOR_CONTENT_INSET = '16px 22px 16px 18px';

// Font-size / base theme for CodeMirrorEditor. Returns a fresh theme so callers can swap it
// in a compartment when the font-size setting changes.
export function createFontSizeTheme(fontSize: FontSize) {
  return EditorView.theme({
    '&': {
      fontSize: FONT_SIZE_MAP[fontSize],
      // Cap the editor at the host-provided height (set by CodeMirrorEditor from the
      // BrowseView scroll area) so CodeMirror virtualizes rendering instead of growing
      // to full content height. Inert (no cap) when the host doesn't set the variable.
      maxHeight: 'var(--cm-max-height, none)',
      // Expanded-editor mode sets this to 100% so the editor fills its flexed parent even
      // when the content is short. Inert (auto) otherwise.
      height: 'var(--cm-height, auto)',
    },
    '.cm-scroller': {
      fontFamily: MONO_FONT_STACK,
      overflow: 'auto',
    },
    '.cm-content, .cm-gutter': {
      // A host showing the editor as a fixed-height field sets this to 100%, so clicking the
      // blank area below short text still lands on the content and focuses the editor.
      minHeight: 'var(--cm-content-min-height, 75px)',
    },
    '.cm-content': {
      caretColor: 'white',
      padding: EDITOR_CONTENT_INSET,
    },
    '&.cm-focused': {
      outline: 'none',
    },
  });
}
