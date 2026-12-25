import { useEffect, useEffectEvent, useRef, useState, useImperativeHandle, type Ref, type RefObject, type CSSProperties } from 'react';
import { EditorView, placeholder as placeholderExt, keymap, highlightActiveLineGutter, highlightSpecialChars, drawSelection, dropCursor, rectangularSelection, crosshairCursor, highlightActiveLine } from '@codemirror/view';
import { EditorState, Compartment, Prec, type Text } from '@codemirror/state';
import { history, defaultKeymap, historyKeymap } from '@codemirror/commands';
import { highlightSelectionMatches, search, searchKeymap, openSearchPanel, setSearchQuery, SearchQuery } from '@codemirror/search';
import { indentOnInput, syntaxHighlighting, defaultHighlightStyle, bracketMatching, StreamLanguage } from '@codemirror/language';
import { closeBrackets, autocompletion, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
import { unifiedMergeView, getChunks, getOriginalDoc } from '@codemirror/merge';
import { oneDarkTheme, oneDarkHighlightStyle } from '@codemirror/theme-one-dark';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { Typo } from 'typo-js';
import { getGlobalHighlightText } from '../../renderer/globalHighlight';
import { useAS, setThesaurusWord, getSettings } from '../../store';
import { formatDate, formatTimestamp } from '../../shared/timeUtil';
import { hashtagPlugin, hashtagTheme } from '../../renderer/editor/editorHashtagUtil';
import { datePlugin, dateTheme, dateTooltipExtension } from '../../renderer/editor/editorDateUtil';
import { frontMatterPlugin, frontMatterTheme, frontMatterHideField, frontMatterAtomicRanges, frontMatterCursorGuard, frontMatterEditGuard, frontMatterHiddenEnd, hrLinePlugin } from '../../renderer/editor/editorFrontMatterUtil';
import { headingSizeExtensions } from '../../renderer/editor/editorHeadingUtil';
import { markdownHighlightStyle } from '../../renderer/editor/editorMarkdownHighlight';
import { fencedCodeLanguage } from '../../renderer/editor/editorCodeLanguages';
import { minimalDiff } from '../../renderer/editor/editorDiffUtil';
import { createThesaurusPlugin } from '../../renderer/editor/editorThesaurusUtil';
import { toggleTaskList } from '../../renderer/editor/editorTaskListUtil';
import { loadSpellChecker, createSpellCheckPlugin, spellCheckTheme } from './spellChecker';
import { useEditorContextMenu } from './useEditorContextMenu';
import { EditorContextMenu } from './EditorContextMenu';
import { useInsertObject } from './useInsertObject';
import AlertDialog from '../dialogs/AlertDialog';
import AddLinkIdDialog from '../dialogs/AddLinkIdDialog';
import NameInputDialog from '../dialogs/common/NameInputDialog';
import CheckboxField from '../dialogs/common/CheckboxField';
import { normalizePastedFileName } from '../../renderer/clipboardFile';
import { useUrlPaste } from './useUrlPaste';
import { createFontSizeTheme } from './editorTheme';
import { logger } from '../../shared/logUtil';
import { BUTTON_CLASS_SM_BLUE, BUTTON_CLASS_SM_GREEN, BUTTON_CLASS_SM_NEUTRAL, EDITOR_BORDER, EDITOR_TOP_DIVIDER } from '../../renderer/styles';

// Debounce window for the onChange callback. Collapses rapid keystroke bursts (e.g. speech-to-text
// or held keys) into a single store update without a perceptible lag.
const ONCHANGE_DEBOUNCE_MS = 50;

/**
 * Mutable debounce state for onChange delivery, held in a single ref. `pendingDoc` holds the
 * immutable CodeMirror `Text` of the latest undelivered change — capturing the reference is
 * O(1) per keystroke, and the O(doc) `toString()` happens once at flush time instead of on
 * every keystroke. `lastDelivered` is the last doc text handed to onChange (or adopted from
 * an external value sync); the value-sync effect uses it to tell a store echo of the editor's
 * own onChange apart from a genuine external content change.
 */
interface OnChangeDebounceState {
  timer: ReturnType<typeof setTimeout> | null;
  pendingDoc: Text | null;
  lastDelivered: string;
}

/**
 * Synchronously delivers a pending debounced onChange, if any. Called on every path where a
 * consumer is about to read onChange-fed state or the editor is going away — before onSave and
 * onEscape run, when the editor loses focus, and in the mount-effect cleanup — so the final
 * keystrokes of the debounce window are never dropped. Module-level so the mount effect and
 * the other effects can share it (and the React Compiler leaves it uncompiled).
 */
function flushPendingOnChange(d: OnChangeDebounceState, onChange: (value: string) => void): void {
  if (d.timer !== null) {
    clearTimeout(d.timer);
    d.timer = null;
  }
  if (d.pendingDoc !== null) {
    const doc = d.pendingDoc.toString();
    d.pendingDoc = null;
    d.lastDelivered = doc;
    onChange(doc);
  }
}

/**
 * Discards a pending debounced onChange without delivering it — used when the doc content it
 * was captured from is being superseded (external value sync) or intentionally abandoned
 * (Ctrl-Q force cancel).
 */
function cancelPendingOnChange(d: OnChangeDebounceState): void {
  if (d.timer !== null) {
    clearTimeout(d.timer);
    d.timer = null;
  }
  d.pendingDoc = null;
}

/** The editor's reconfigurable extension slots, one set per CodeMirrorEditor instance. */
interface EditorCompartments {
  fontSize: Compartment;
  frontMatter: Compartment;
  spellCheck: Compartment;
  merge: Compartment;
  wordWrap: Compartment;
}

/**
 * What the `frontMatter` compartment holds: front-matter colouring when the front matter is
 * shown, or the extensions that collapse it and keep the cursor and edits out of it when hidden.
 */
function frontMatterExtensions(show: boolean) {
  return show
    ? [frontMatterPlugin, frontMatterTheme, hrLinePlugin]
    : [frontMatterHideField, frontMatterAtomicRanges, frontMatterCursorGuard, frontMatterEditGuard, hrLinePlugin, frontMatterTheme];
}

function createCompartments(): EditorCompartments {
  return { fontSize: new Compartment(), frontMatter: new Compartment(), spellCheck: new Compartment(), merge: new Compartment(), wordWrap: new Compartment() };
}

/**
 * Ends AI-review mode: swaps the unified merge view out of `mergeCompartment` and brings the
 * document to `finalText` in a single transaction. Any pending debounced onChange is dropped —
 * it was captured from a review-mode doc state that never belonged in the store — and
 * `lastDelivered` is primed with `finalText` so the store echoing the result back through the
 * value prop is recognized as an echo rather than re-dispatched into the editor. The caller
 * clears `reviewingRef` AFTER this runs, so the updateListener ignores the exit transaction.
 */
function exitReviewToText(
  view: EditorView,
  mergeCompartment: Compartment,
  d: OnChangeDebounceState,
  finalText: string,
): void {
  cancelPendingOnChange(d);
  const current = view.state.doc.toString();
  view.dispatch({
    ...(current === finalText ? {} : { changes: minimalDiff(current, finalText) }),
    effects: mergeCompartment.reconfigure([]),
  });
  d.lastDelivered = finalText;
}

/**
 * Centers the first pending diff chunk after entering review, so the user sees the proposal
 * immediately instead of hunting for it in a long document. Runs in a rAF because the merge
 * extension computes its chunks after the reconfigure transaction settles.
 *
 * See: (scroll_management.md#other-local-scrolls)
 */
function scrollFirstChunkIntoView(view: EditorView | null): void {
  if (!view) return;
  const first = getChunks(view.state)?.chunks[0];
  if (first !== undefined) {
    view.dispatch({ effects: EditorView.scrollIntoView(first.fromB, { y: 'center' }) });
  }
}

/** Link text from the "Insert link" dialog's field (a blank one inserts the bare URL, see formatUrlMarkdownLink). */
const trimLinkTitle = (raw: string): string => raw.trim();

/**
 * Whether `language` is a programming language rather than prose. Both the spell checker
 * and the thesaurus are skipped for these — neither has anything useful to say about
 * source code. Module-level so the mount effect can consult it while building the
 * extension list and again when deciding whether to load the dictionary.
 *
 * Exported so the edit toolbar's Thesaurus item (useEditorChrome) can apply the same gate
 * without reaching into the editor.
 *
 * See: (thesaurus_view.md#wiring-into-codemirroreditor)
 * See: (thesaurus_view.md#where-the-item-appears)
 */
export function isCodeLanguage(language: CodeMirrorEditorProps['language']): boolean {
  return language === 'javascript' || language === 'typescript' || language === 'python' || language === 'shell';
}

const searchMatchTheme = EditorView.theme({
  '.cm-searchMatch': { backgroundColor: 'yellow', color: 'black' },
  '.cm-searchMatch-selected': { backgroundColor: '#e6b800', color: 'black' },
});

const cursorOverrideTheme = EditorView.theme({
  // Replaces one-dark's stock #282c34 background (editor body and gutter) with the app's own
  // background (App.tsx's `bg-slate-900`), so the editor reads as drawn directly on the page.
  '&, & .cm-gutters': {
    backgroundColor: 'var(--color-slate-900) !important',
  },
  '& .cm-cursor, & .cm-dropCursor': {
    borderLeftColor: 'white !important',
    borderLeftWidth: '3px !important',
  },
  '& .cm-activeLine': {
    backgroundColor: 'rgba(255, 255, 255, 0.10) !important',
  },
  '& .cm-activeLineGutter': {
    backgroundColor: 'rgba(255, 255, 255, 0.10) !important',
  },
  '& .cm-selectionBackground, &.cm-focused .cm-selectionBackground, & .cm-content ::selection': {
    backgroundColor: '#1d4ed8 !important',
  },
});

/**
 * Builds one per-chunk accept/reject button for the AI-review diff. CodeMirror floats these over
 * the chunk's top-right corner, on top of the text, so they are tiny glyph-only squares (sized in
 * `em` to fit within one editor line at any font size) rather than the library's default
 * "Accept"/"Reject" labels. The `name` attribute is what the merge view's base theme keys the
 * green/red fills on.
 */
function createChunkButton(type: 'accept' | 'reject', action: (e: MouseEvent) => void): HTMLElement {
  const label = type === 'accept' ? 'Accept change' : 'Reject change';
  const button = document.createElement('button');
  button.type = 'button';
  button.name = type;
  // ✔ / ✖ (the heavy variants). U+FE0E forces the plain-text glyphs: both can otherwise render
  // as color emoji, which would ignore the button's white text color.
  const glyph = document.createElement('span');
  glyph.textContent = type === 'accept' ? '\u2714\uFE0E' : '\u2716\uFE0E';
  // Flexbox centers the line box, but these glyphs sit high inside it, so nudge them down to look
  // centered (about 2px at the default 14px font). Relative positioning moves only the glyph;
  // padding would also shift the button's baseline, and with it the button.
  glyph.className = 'relative top-[0.14em]';
  button.appendChild(glyph);
  button.title = label;
  button.setAttribute('aria-label', label);
  button.className = 'inline-flex items-center justify-center w-[1.3em] h-[1.3em] p-0 leading-none font-bold';
  // mousedown, not click: matches the library's own buttons and, since the action calls
  // preventDefault, keeps focus and selection in the editor.
  button.onmousedown = action;
  return button;
}

interface CodeMirrorEditorProps {
  /** Imperative handle exposing editor commands (see CodeMirrorEditorHandle). */
  ref?: Ref<CodeMirrorEditorHandle>;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  language?: 'markdown' | 'text' | 'javascript' | 'typescript' | 'python' | 'shell';
  /** If true, automatically focus the editor after mounting (with a small delay for rendering) */
  autoFocus?: boolean;
  /** 1-based line number to scroll to and position cursor at after initialization */
  goToLine?: number;
  /** Callback when goToLine has been processed (so parent can clear it) */
  onGoToLineComplete?: () => void;
  /**
   * Character offset to focus and place the cursor at, applied after the current `value` has
   * been synced into the editor. Use this (instead of a setTimeout) to position the cursor in
   * response to a content change — it runs deterministically once the editor reflects the new value.
   */
  goToPosition?: number | null;
  /** Callback when goToPosition has been processed (so parent can clear it) */
  onGoToPositionComplete?: () => void;
  /** Called when Escape is pressed (parent should cancel editing if content is unmodified) */
  onEscape?: () => void;
  /** Called when Ctrl-Q is pressed — force-cancel editing without saving */
  onForceCancel?: () => void;
  /** Called when Ctrl-S is pressed — save and exit editing */
  onSave?: () => void;
  /**
   * Called by the context menu's "Save" — write the file but stay in edit mode. Resolving true
   * plays the green saved-flash around the editor; resolving false (a failed write) plays
   * nothing, so the flash only ever means "this is on disk". Omit it (read-only views) and the
   * menu item is not shown.
   */
  onSaveKeepEditing?: () => Promise<boolean>;
  /** Called when the editor selection changes — reports whether text is selected */
  onSelectionChange?: (hasSelection: boolean) => void;
  /** Whether to show front matter (Properties) in the editor. Defaults to true. */
  showPropsInEditor?: boolean;
  /** If true, render as a non-editable view (still selectable, searchable, syntax-highlighted). */
  readOnly?: boolean;
  /** Absolute path of the file being edited — enables markdown-only context menu items. */
  filePath?: string;
  /**
   * If true, the editor flexes to fill all available height in its (flex-column) parent instead
   * of being capped at a fraction of the scroll area — used by the expanded-editor mode, where
   * the entry is maximized within the browse area and only the editor itself scrolls.
   */
  fillHeight?: boolean;
  /**
   * If true, draw a visible top border (EDITOR_TOP_DIVIDER) even when the rest of the editor's
   * border is hidden — set while the tags picker is shown above the editor, so the line marks
   * where scrolled content is clipped and separates the editor from the picker.
   */
  showTopBorder?: boolean;
  /**
   * Called when the user plainly clicks the text of a read-only view — i.e. a left click inside
   * the content DOM (so scrollbar clicks never fire it) that was not a drag and left no text
   * selected. Receives the 1-based line number clicked, so the caller can open the editor there.
   */
  onViewModeClick?: (line: number) => void;
  /**
   * AI-review mode. When set (non-null), the live editor enters an in-place diff review: the
   * current document is snapshotted as the diff's "original" side, the document becomes this
   * proposed text, and CodeMirror's unified merge view (swapped in via a compartment) shows
   * per-chunk accept/reject gutter controls plus an Accept All / Done / Cancel button bar.
   * Undo history, scroll position, and the spell checker all survive the round trip. While
   * reviewing, onChange is not fired and external `value` syncs are ignored; the review's
   * outcome is delivered through onReviewComplete / onReviewCancel instead.
   */
  reviewText?: string | null;
  /**
   * Reports the final document when the user finishes the review. "Accept All" keeps every
   * unresolved chunk's proposed text; "Done" rejects every unresolved chunk (keeping only the
   * chunks accepted individually via the gutter controls).
   */
  onReviewComplete?: (finalText: string) => void;
  /** Called when the user cancels the review; the editor restores the pre-review document. */
  onReviewCancel?: () => void;
  /**
   * Whether the editor opens its search panel, pre-set to the global search highlight, when one
   * is active at mount. Defaults to true; turn it off for an editor whose text isn't a file's
   * content (e.g. persona instructions), which a file search has nothing to do with.
   */
  openGlobalSearch?: boolean;
  /** Accessible name for the editable area, for a host that shows the editor as a form field. */
  ariaLabel?: string;
  /** Put on the editable element (`.cm-content`), as JsCodeInput does. */
  testId?: string;
}

export interface CodeMirrorEditorHandle {
  /** Returns the current selection range, or null if nothing is selected (cursor only). */
  getSelection(): { from: number; to: number; text: string } | null;
  /** Focuses the editor and places the cursor at the given character offset. */
  focusAtPosition(pos: number): void;
  /**
   * Focuses the editor, leaving the cursor where it was. The edit toolbar's Thesaurus item
   * relies on this to re-arm the idle plugin. See: (thesaurus_view.md#the-onoff-switch-enablethesaurus)
   */
  focus(): void;
  /**
   * Returns the live document text, or null if the view is gone. Unlike the store's edit
   * buffer, this includes keystrokes still inside the onChange debounce window.
   */
  getDoc(): string | null;
  /**
   * "Insert Object": makes the file's front matter an object of `type`, or shows an alert
   * saying why it can't. Called from the edit toolbar's Insert Object menu (InsertObjectPopupMenu).
   * See: (USER_GUIDE.md#inserting-an-object-into-a-document)
   */
  insertObject(type: string): void;
}

/**
 * Builds an imperative handle whose methods read `viewRef` lazily, so any instance works
 * for the editor's whole lifetime regardless of when the view is (re)created.
 */
function createEditorHandle(
  viewRef: RefObject<EditorView | null>,
  insertObject: (type: string) => void,
): CodeMirrorEditorHandle {
  return {
    insertObject,
    getSelection() {
      const view = viewRef.current;
      if (!view) return null;
      const { from, to } = view.state.selection.main;
      if (from === to) return null;
      return { from, to, text: view.state.sliceDoc(from, to) };
    },
    focusAtPosition(pos: number) {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({ selection: { anchor: pos, head: pos } });
      view.focus();
    },
    focus() {
      viewRef.current?.focus();
    },
    getDoc() {
      return viewRef.current?.state.doc.toString() ?? null;
    },
  };
}

/**
 * Moves the cursor to the start of 1-based line `goToLine` and scrolls it into view. A line
 * past the last one (e.g. GO_TO_DOC_END) means the very end of the document instead.
 * Module-level so the try/catch doesn't make the React Compiler bail out on the component.
 * Returns true when the cursor was placed.
 */
function applyGoToLine(view: EditorView, goToLine: number): boolean {
  try {
    const doc = view.state.doc;
    const anchor = goToLine > doc.lines ? doc.length : doc.line(goToLine).from;
    view.dispatch({
      selection: { anchor, head: anchor },
      scrollIntoView: true,
    });
    return true;
  } catch (err) {
    logger.error('Failed to scroll to line:', err);
    return false;
  }
}

/**
 * Post-mount focus/scroll behavior, run once CodeMirror has finished its initial layout
 * (the animation frame after construction — see the mount effect). Module-level (not compiled
 * by the React Compiler), like applyGoToLine.
 */
function applyPostMountFocus(
  view: EditorView,
  cfg: { goToLine?: number; showPropsInEditor: boolean; autoFocus: boolean; openGlobalSearch: boolean },
  onGoToLineComplete: (() => void) | undefined,
): void {
  // If goToLine is specified, scroll to that line and position cursor
  if (cfg.goToLine && cfg.goToLine > 0) {
    // Notify parent that goToLine has been processed
    if (applyGoToLine(view, cfg.goToLine)) onGoToLineComplete?.();
  } else if (!cfg.showPropsInEditor) {
    // Transaction filters don't run on the initial state, so the cursor would
    // otherwise default to position 0 (inside the hidden front matter). Nudge it
    // down to the first visible line.
    const end = frontMatterHiddenEnd(view.state.doc);
    if (end > 0) {
      view.dispatch({ selection: { anchor: end, head: end } });
    }
  }

  // If there's a global search term active, open the search panel pre-populated
  const highlightText = cfg.openGlobalSearch ? getGlobalHighlightText() : null;
  if (highlightText) {
    openSearchPanel(view);
    view.dispatch({
      effects: setSearchQuery.of(new SearchQuery({ search: highlightText, caseSensitive: false })),
    });
  }

  // Focus the editor
  if (cfg.autoFocus) {
    view.focus();
  }
}

/**
 * Full-featured CodeMirror 6 editor with Markdown/code language support, spell checking,
 * front-matter hiding, hashtag/date decorations, an in-place AI-review diff mode (see
 * `reviewText`), and a custom context menu.
 *
 * The view is created once on mount and never rebuilt for prop changes — mutable props
 * (value, fontSize, showPropsInEditor, reviewText) are applied through separate effects or
 * compartments so that undo history, cursor position, and the async spell checker are preserved.
 *
 * See: (USER_GUIDE.md#editing-files)
 */
function CodeMirrorEditor({ ref, value, onChange, placeholder, language = 'text', autoFocus = false, goToLine, onGoToLineComplete, goToPosition, onGoToPositionComplete, onEscape, onForceCancel, onSave, onSaveKeepEditing, onSelectionChange, showPropsInEditor = true, readOnly = false, filePath, fillHeight = false, showTopBorder = false, onViewModeClick, reviewText = null, onReviewComplete, onReviewCancel, openGlobalSearch = true, ariaLabel, testId }: CodeMirrorEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  // Lazy state initializer, so the compartments are created once per mount rather than on every
  // render (as `useRef(new Compartment())` would); the object's identity never changes.
  const [compartments] = useState(createCompartments);
  const prevShowPropsRef = useRef(showPropsInEditor);
  // True while the merge view is active in the editor. A ref (not state) because the once-created
  // updateListener and keymap handlers need the live value; the buttons and border render from
  // the `reviewing` prop-derived flag below instead.
  const reviewingRef = useRef(false);
  // The pre-review document, snapshotted when review is entered — the diff's "original" side
  // and the text restored on cancel.
  const reviewOriginalRef = useRef<string | null>(null);
  const typoRef = useRef<Typo | null>(null);
  // Where the last left-button mousedown landed, used by the view-mode click handler to
  // distinguish a plain click from a drag-to-select gesture.
  const viewClickStartRef = useRef<{ x: number; y: number } | null>(null);
  // Prevents onChange feedback loop when the sync effect dispatches an external value into the editor
  const suppressOnChangeRef = useRef(false);
  // Debounce state for onChange (see OnChangeDebounceState) — collapses rapid keystroke bursts
  // (e.g. speech-to-text) into one store update. lastDelivered starts as the mount value.
  const onChangeDebounceRef = useRef<OnChangeDebounceState>({ timer: null, pendingDoc: null, lastDelivered: value });
  // Pixel cap for the editor height (some % of the surrounding scroll area). undefined means
  // no cap (no <main> ancestor, e.g. in unit tests) and the editor grows with its content.
  const [maxHeight, setMaxHeight] = useState<number | undefined>(undefined);
  // Bumped on every successful context-menu save. Used as the key of the saved-flash overlay,
  // so each save mounts a fresh element and restarts the animation from the top — a second
  // save while the previous flash is still playing re-triggers it instead of being swallowed.
  const [saveFlashKey, setSaveFlashKey] = useState(0);
  const fontSize = useAS(s => s.settings.fontSize);
  const wordWrap = useAS(s => s.settings.wordWrap);

  // Mount-time configuration, captured on first render. The mount effect below intentionally
  // uses these initial values — a given editor instance is created fresh per file/mode rather
  // than having them mutated on a live instance, so capturing them once is correct (not a
  // stale-closure bug). The props that DO change during a session are re-synced by their own
  // effects below: `value` (value-sync), `fontSize` (font-size), `wordWrap` (line wrapping),
  // `showPropsInEditor` (front matter), and `reviewText` (AI-review merge view).
  const mountConfigRef = useRef({
    value,
    placeholder,
    language,
    autoFocus,
    goToLine,
    readOnly,
    showPropsInEditor,
    fontSize,
    wordWrap,
    openGlobalSearch,
    ariaLabel,
    testId,
  });

  // Effect events: the keymap, DOM handlers and update listener inside the once-created
  // EditorView (and the other effects) call these, and they always see the current props.
  // React swaps in the latest version during commit, so there's no window where a handler
  // can reach the previous render's callback. They may only be called from effects and from
  // the handlers/timers those effects create — never from render or plain event handlers.

  // Delivers any pending debounced onChange to the current onChange prop.
  const flushOnChangeEvent = useEffectEvent(() => {
    flushPendingOnChange(onChangeDebounceRef.current, onChange);
  });
  // The keybinding events return true when a handler consumed the key, false to let
  // CodeMirror fall through to its default binding.
  // See: (USER_GUIDE.md#editor-keyboard-shortcuts)
  const escapeEvent = useEffectEvent((): boolean => {
    if (!onEscape) return false;
    // Deliver any pending onChange first: the parent's Escape handler decides whether
    // to cancel by checking for unsaved modifications, which it must not miss.
    flushPendingOnChange(onChangeDebounceRef.current, onChange);
    onEscape();
    return true;
  });
  const forceCancelEvent = useEffectEvent((): boolean => {
    if (!onForceCancel) return false;
    // Force-cancel discards the edit; drop (don't deliver) the pending onChange so
    // the abandoned keystrokes can't be written back into the store on teardown.
    cancelPendingOnChange(onChangeDebounceRef.current);
    onForceCancel();
    return true;
  });
  const saveEvent = useEffectEvent((): boolean => {
    if (!onSave) return false;
    // Deliver any pending onChange before saving, or keystrokes from the last
    // ONCHANGE_DEBOUNCE_MS would be missing from the content the save reads.
    flushPendingOnChange(onChangeDebounceRef.current, onChange);
    onSave();
    return true;
  });
  const hasViewModeClickEvent = useEffectEvent(() => onViewModeClick !== undefined);
  const viewModeClickEvent = useEffectEvent((line: number) => onViewModeClick?.(line));
  const selectionChangeEvent = useEffectEvent((hasSelection: boolean) => onSelectionChange?.(hasSelection));
  const goToLineCompleteEvent = useEffectEvent(() => onGoToLineComplete?.());
  const goToPositionCompleteEvent = useEffectEvent(() => onGoToPositionComplete?.());

  // Insert Object writes into the front matter, so it has to be visible first: with the hide
  // extensions still installed, the cursor guard would clamp the cursor out of the new lines.
  const { insertObject, insertObjectError, closeInsertObjectError } = useInsertObject({
    viewRef,
    revealFrontMatter: () => {
      viewRef.current?.dispatch({ effects: compartments.frontMatter.reconfigure(frontMatterExtensions(true)) });
    },
  });

  // The handle methods read viewRef lazily, so any instance works for the editor's whole
  // lifetime (see createEditorHandle); only `insertObject` is passed in.
  useImperativeHandle(ref, () => createEditorHandle(viewRef, insertObject), [insertObject]);

  // Renders the review button bar / amber border, and gates the context menu's Save. Derived
  // from the prop (not reviewingRef) so it participates in React rendering; reviewingRef guards
  // the handlers against the brief window where the prop is set but the effect hasn't entered
  // (or has already exited) review.
  const reviewing = reviewText !== null && reviewText !== undefined;

  // Context-menu "Save": writes the file and leaves the user in the editor, flashing a green
  // border on success. Saving mid-review would write the pre-review edit buffer while the user
  // is looking at the proposal, so the item is hidden then — same rule as Ctrl-S.
  const handleContextMenuSave = () => {
    if (!onSaveKeepEditing) return;
    // Deliver any pending onChange before saving, exactly as Ctrl-S does, or keystrokes from
    // the last ONCHANGE_DEBOUNCE_MS would be missing from the content the save reads.
    flushPendingOnChange(onChangeDebounceRef.current, onChange);
    void onSaveKeepEditing()
      .then((saved) => {
        if (saved) setSaveFlashKey(k => k + 1);
      })
      .catch((err: unknown) => logger.error('Failed to save file:', err));
  };

  // Pasting a lone URL into an editable Markdown editor, or "Make Link" on a selection, opens
  // the "Insert link" dialog.
  const linksEnabled = language === 'markdown' && !readOnly && !reviewing;
  const { pendingUrlPaste, beginUrlPaste, beginMakeLink, confirmUrlPaste, cancelUrlPaste } = useUrlPaste({
    viewRef,
    enabled: linksEnabled,
  });
  // Ctrl+V (and every other native paste) — called from the mount-time DOM handler below.
  const urlPasteEvent = useEffectEvent((text: string): boolean => beginUrlPaste(text));

  const {
    contextMenu,
    handleSave,
    canSave,
    handleContextMenu,
    handleCut,
    handleCopy,
    handlePaste,
    handlePasteMarkdownLink,
    handleCreatePasteFile,
    pendingPasteFile,
    handlePasteFileNamed,
    setPasteFileToAttachments,
    closePasteFileDialog,
    handleMakeLink,
    canMakeLink,
    handleSelectAll,
    handleSpellingSuggestion,
    handleInsertTimestamp,
    handleInsertDate,
    pendingIdLink,
    handleIdLinkChosen,
    closeIdLinkDialog,
    handleToggleWordWrap,
    handleSearchReplace,
  } = useEditorContextMenu({
    viewRef,
    typoRef,
    filePath,
    editable: !readOnly && !reviewing,
    onSave: onSaveKeepEditing !== undefined && !reviewing ? handleContextMenuSave : undefined,
    interceptPaste: beginUrlPaste,
    makeLink: linksEnabled ? beginMakeLink : undefined,
  });

  // Build the EditorView exactly once, on mount, from the mountConfigRef snapshot (see its
  // comment above for why first-render values are correct here). Rebuilding the whole view
  // on a prop change would needlessly discard undo history, cursor, scroll position, and
  // the async-loaded spell checker. (`compartments` is a dependency only because it is state;
  // its identity never changes, so this still runs once.)
  useEffect(() => {
    if (!editorRef.current) return;
    const cfg = mountConfigRef.current;

    const extensions = [

      // NOTE: In order to remove 'Code Folding' we replaced the line
      // 'basicSetup' which used to be passed here without the parenthesis to call it
      // with the lines between BEGIN_basicSetupReplacement and END_basicSetupReplacement
      // BEGIN_basicSetupReplacement
      // lineNumbers(), <-- removed line numbers (add back with this line)
      highlightActiveLineGutter(),
      highlightSpecialChars(),
      ...(cfg.readOnly ? [] : [history()]),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      ...(cfg.readOnly ? [] : [indentOnInput()]),
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      bracketMatching(),
      ...(cfg.readOnly ? [] : [closeBrackets(), autocompletion()]),
      rectangularSelection(),
      crosshairCursor(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      keymap.of(
        cfg.readOnly
          ? [...defaultKeymap, ...searchKeymap]
          : [...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...completionKeymap, ...searchKeymap]
      ),
      ...(cfg.readOnly ? [EditorState.readOnly.of(true)] : []),
      // END_basicSetupReplacement
      search({ top: true }),
      searchMatchTheme,
      // one-dark, unbundled: `oneDark` is just [oneDarkTheme, syntaxHighlighting(oneDarkHighlightStyle)],
      // and Markdown needs a different highlight style (markdownHighlightStyle extends one-dark's
      // rather than replacing them) while keeping the identical UI chrome. Registering one
      // highlighter rather than two keeps tag precedence explicit — see editorMarkdownHighlight.
      // NOTE: this is the only *active* highlighter; the defaultHighlightStyle above is registered
      // with `fallback: true`, so it applies only if no other highlighter is present.
      oneDarkTheme,
      syntaxHighlighting(cfg.language === 'markdown' ? markdownHighlightStyle : oneDarkHighlightStyle),
      cursorOverrideTheme,
      compartments.fontSize.of(createFontSizeTheme(cfg.fontSize)),
      compartments.spellCheck.of([]),
      spellCheckTheme,
      // AI-review merge view, swapped in/out by the review effect below. Empty when not reviewing.
      compartments.merge.of([]),
      compartments.frontMatter.of(frontMatterExtensions(cfg.showPropsInEditor)),
      hashtagPlugin,
      hashtagTheme,
      datePlugin,
      dateTheme,
      dateTooltipExtension,
      // Publishes the word under the cursor (once it has been still for a moment) to the
      // store, where ThesaurusView picks it up. Live prose editors only: a read-only view
      // has no cursor the user is placing deliberately, and code has no use for synonyms.
      // The plugin itself no-ops unless this editor has focus, so the several editors a
      // folder listing can have mounted at once never compete over the pane. The enabled
      // flag is passed as a getter, not a value: this list is built once at mount, and the
      // Thesaurus item that flips the flag (the edit toolbar's menu) works on this same editor.
      // See: (thesaurus_view.md#wiring-into-codemirroreditor)
      ...(cfg.readOnly || isCodeLanguage(cfg.language)
        ? []
        : [createThesaurusPlugin(setThesaurusWord, () => getSettings().enableThesaurus)]),
      // customRenderPlugin, <-- Keep for future use
      // customRenderTheme, <-- Keep for future use
      compartments.wordWrap.of(cfg.wordWrap ? EditorView.lineWrapping : []),
      // Esc (exit if unmodified), Ctrl+Q (abandon), Ctrl+S (save and exit). See: (USER_GUIDE.md#editor-keyboard-shortcuts)
      keymap.of([
        {
          key: 'Escape',
          run: () => {
            // During AI review the store's edit buffer still holds the pre-review text, so the
            // parent's "unmodified → cancel editing" Escape logic would silently tear down the
            // review. The explicit review buttons are the only exits (Ctrl-Q stays available
            // as the force-abandon hatch).
            if (reviewingRef.current) return false;
            return escapeEvent();
          },
        },
        {
          key: 'Ctrl-q',
          run: () => forceCancelEvent(),
        },
        {
          key: 'Ctrl-s',
          run: () => {
            // Saving mid-review would write the pre-review edit buffer while the user is looking
            // at the proposal — resolve the review first (the Save button is hidden too).
            if (reviewingRef.current) return false;
            return saveEvent();
          },
        },
        {
          key: 'Ctrl-t',
          run: (view) => {
            const timestamp = formatTimestamp();
            const { from, to } = view.state.selection.main;
            view.dispatch({
              changes: { from, to, insert: timestamp },
              selection: { anchor: from + timestamp.length },
            });
            return true;
          },
        },
        {
          key: 'Ctrl-d',
          run: (view) => {
            const date = formatDate();
            const { from, to } = view.state.selection.main;
            view.dispatch({
              changes: { from, to, insert: date },
              selection: { anchor: from + date.length },
            });
            return true;
          },
        },
      ]),
      // Click-to-edit for read-only views. Registered on the editor's content DOM, so clicks
      // on the .cm-scroller scrollbar never reach it; drags and clicks that leave a text
      // selection are filtered out so the user can highlight text without entering edit mode.
      EditorView.domEventHandlers({
        mousedown: (event) => {
          viewClickStartRef.current = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
          return false;
        },
        mouseup: (event, view) => {
          const start = viewClickStartRef.current;
          viewClickStartRef.current = null;
          if (!hasViewModeClickEvent() || !start) return false;
          const dragged = Math.abs(event.clientX - start.x) > 4 || Math.abs(event.clientY - start.y) > 4;
          if (dragged || !view.state.selection.main.empty) return false;
          const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
          const line = pos !== null ? view.state.doc.lineAt(pos).number : 1;
          viewModeClickEvent(line);
          return false;
        },
        // Flush the onChange debounce whenever focus leaves the editor: clicking Save / Cancel /
        // Ask-AI etc. blurs the editor before the button's click handler runs, so this guarantees
        // the store is current by the time any outside handler reads the edit buffer.
        blur: () => {
          flushOnChangeEvent();
          return false;
        },
        // A lone URL pasted into Markdown opens the "Insert link" dialog instead (useUrlPaste);
        // anything else falls through to CodeMirror's own paste handling.
        paste: (event) => {
          const text = event.clipboardData?.getData('text/plain') ?? '';
          if (!urlPasteEvent(text)) return false;
          event.preventDefault();
          return true;
        },
      }),
      EditorView.updateListener.of((update) => {
        // During AI review doc changes are review mechanics (entering review, rejecting chunks,
        // hand-tweaking the proposal) — none of them belong in the store until the review is
        // resolved, at which point onReviewComplete/onReviewCancel deliver the outcome.
        if (update.docChanged && !suppressOnChangeRef.current && !reviewingRef.current) {
          const d = onChangeDebounceRef.current;
          d.pendingDoc = update.state.doc;
          if (d.timer !== null) clearTimeout(d.timer);
          d.timer = setTimeout(() => flushOnChangeEvent(), ONCHANGE_DEBOUNCE_MS);
        }
        if (update.selectionSet) {
          const { from, to } = update.state.selection.main;
          selectionChangeEvent(from !== to);
        }
      }),
    ];

    if (cfg.placeholder) {
      extensions.push(placeholderExt(cfg.placeholder));
    }
    if (cfg.ariaLabel) {
      extensions.push(EditorView.contentAttributes.of({ 'aria-label': cfg.ariaLabel }));
    }
    if (cfg.testId) {
      extensions.push(EditorView.contentAttributes.of({ 'data-testid': cfg.testId }));
    }

    if (cfg.language === 'markdown') {
      // `base: markdownLanguage` parses GFM; markdown()'s default base is plain CommonMark, under
      // which ~~strikethrough~~, tables and task lists produce no tags at all — so they could never
      // be coloured, while MarkdownView renders them via remark-gfm. This keeps what the editor
      // highlights honest about what the app actually renders. `codeLanguages` gives fenced
      // blocks in the listed languages (YAML) their own syntax colours.
      // The `Emoji` parser that markdownLanguage bundles is removed for the same honesty reason:
      // it tags any `:word:` (including the `:17:` in a time like `08:17:00`) as tags.character,
      // which one-dark paints red, yet MarkdownView renders no emoji shortcodes.
      extensions.push(
        markdown({ base: markdownLanguage, codeLanguages: fencedCodeLanguage, extensions: [{ remove: ['Emoji'] }] }),
        ...headingSizeExtensions,
      );
      if (!cfg.readOnly) {
        // Ctrl+Enter toggles task-list items. Prec.high because defaultKeymap (registered above)
        // binds Mod-Enter to insertBlankLine, and the earlier keymap would otherwise win. Inert
        // during AI review, like Ctrl-S. See: (USER_GUIDE.md#editor-keyboard-shortcuts)
        extensions.push(Prec.high(keymap.of([
          { key: 'Ctrl-Enter', run: (view) => reviewingRef.current || toggleTaskList(view) },
        ])));
      }
    } else if (cfg.language === 'javascript') {
      extensions.push(javascript());
    } else if (cfg.language === 'typescript') {
      extensions.push(javascript({ typescript: true }));
    } else if (cfg.language === 'python') {
      extensions.push(python());
    } else if (cfg.language === 'shell') {
      extensions.push(StreamLanguage.define(shell));
    }

    const state = EditorState.create({
      doc: cfg.value,
      extensions,
    });

    const view = new EditorView({
      state,
      parent: editorRef.current,
    });

    viewRef.current = view;

    // Auto-focus and scroll to line once CodeMirror has measured its initial layout, so focus
    // and scrollIntoView land on correctly measured content. The constructor schedules that
    // measurement as an animation-frame callback; this one is queued after it, so it runs in the
    // same frame, right after the measure — no guessed delay.
    const focusFrame = requestAnimationFrame(() => {
      if (viewRef.current) {
        applyPostMountFocus(viewRef.current, cfg, () => goToLineCompleteEvent());
      }
    });

    // The useEffect cleanup (an unsubscribe-style teardown) returned by every return path below:
    // clears pending timers and destroys the CodeMirror view on unmount.
    const cleanup = () => {
      cancelAnimationFrame(focusFrame);
      // Deliver (never drop) any pending onChange so the final keystrokes survive teardown —
      // e.g. an unmount mid-edit keeps them in the store's edit buffer. Intentional discards
      // (Ctrl-Q force cancel) cancel the pending state before this runs, making it a no-op.
      flushOnChangeEvent();
      view.destroy();
      viewRef.current = null;
    };

    // Skip spell checking for code languages or read-only views
    if (isCodeLanguage(cfg.language) || cfg.readOnly) {
      // Returns the useEffect cleanup (unsubscribe) defined above.
      return cleanup;
    }

    // Load spell checker asynchronously
    loadSpellChecker()
      .then((typo) => {
        if (typo && viewRef.current) {
          typoRef.current = typo;
          // Add the spell check plugin
          viewRef.current.dispatch({
            effects: compartments.spellCheck.reconfigure(createSpellCheckPlugin(typoRef)),
          });
        }
      })
      .catch((err: unknown) => logger.error('Failed to load spell checker:', err));

    // Returns the useEffect cleanup (unsubscribe) defined above.
    return cleanup;
  }, [compartments]);

  // Cap the editor at ~60% of the enclosing view's scroll area (its own `<main>`; every view
  // has one — same closest('main') discovery pattern as renderer/entryDom.ts) so CodeMirror's
  // own .cm-scroller scrolls and its viewport rendering stays cheap on large documents. The
  // ResizeObserver keeps the cap in sync with window/panel resizes. In fillHeight mode the
  // editor is sized by the flex chain instead, so no measurement is needed.
  // See: (scroll_management.md#hidden-views-pitfalls)
  useEffect(() => {
    if (fillHeight) return;
    const scrollContainer = containerRef.current?.closest('main');
    if (!scrollContainer) return;
    // A hidden view (display:none — views never unmount) measures 0. Keep the last real cap
    // rather than collapsing the editor, which would clamp its scroll position when re-shown.
    const update = () => {
      if (scrollContainer.clientHeight === 0) return;
      setMaxHeight(Math.round(scrollContainer.clientHeight * 0.60));
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(scrollContainer);
    return () => observer.disconnect();
  }, [fillHeight]);

  // Sync external value changes to editor (but not when editor itself changed)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    // During AI review the editor doc intentionally diverges from `value` (it holds the
    // proposed text; the store still holds the pre-review buffer). Syncing here would clobber
    // the diff — the review handlers reconcile doc and store when the review is resolved.
    if (reviewingRef.current) return;

    const currentContent = view.state.doc.toString();
    if (currentContent === value) return;

    const d = onChangeDebounceRef.current;
    // The store echoing back the editor's own last onChange can land while newer keystrokes
    // are already pending — the editor is ahead of the store, not out of sync with it.
    // Replacing the doc here would revert live typing; skip, and let the pending flush
    // bring the store up to date instead.
    if (d.pendingDoc !== null && value === d.lastDelivered) return;

    // Genuine external change (AI rewrite, external-modification re-read, tags panel edit).
    // It supersedes anything still sitting in the debounce window: drop the pending onChange,
    // or its timer would later fire and overwrite this fresh value in the store with
    // pre-sync content.
    cancelPendingOnChange(d);
    d.lastDelivered = value;
    suppressOnChangeRef.current = true;
    // Dispatch a minimal diff, not a whole-doc replace: replacing the entire document
    // maps CodeMirror's scroll anchor (and selection) to position 0, bouncing the user
    // to the top of the file on every external sync.
    view.dispatch({
      changes: minimalDiff(currentContent, value),
    });
    suppressOnChangeRef.current = false;
  }, [value]);

  // Enter/exit AI-review mode. `unifiedMergeView` is an extension, not a component, so review
  // happens in the LIVE editor: the current doc is snapshotted as the diff's original side and
  // the document becomes the proposed text, with per-chunk accept/reject controls in the gutter.
  // Undo history, scroll position, and the async spell checker survive the whole round trip.
  // The exit branch only covers review state being cleared externally (e.g. the parent leaving
  // edit mode mid-review); the button handlers below clear reviewingRef themselves before the
  // parent nulls the prop, making the exit branch a no-op on the normal paths.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (reviewText !== null && reviewText !== undefined) {
      if (reviewingRef.current) return;
      const original = view.state.doc.toString();
      reviewingRef.current = true;
      reviewOriginalRef.current = original;
      // Keystrokes still in the debounce window describe the pre-review doc; the rewrite flow
      // already read the live edit buffer (flushed by the button click's blur), so drop them.
      cancelPendingOnChange(onChangeDebounceRef.current);
      view.dispatch({
        ...(original === reviewText ? {} : { changes: minimalDiff(original, reviewText) }),
        effects: compartments.merge.reconfigure(
          unifiedMergeView({
            original,
            mergeControls: createChunkButton,
            highlightChanges: true,
            gutter: true,
          })
        ),
      });
      requestAnimationFrame(() => scrollFirstChunkIntoView(viewRef.current));
    } else if (reviewingRef.current) {
      exitReviewToText(view, compartments.merge, onChangeDebounceRef.current, reviewOriginalRef.current ?? view.state.doc.toString());
      reviewingRef.current = false;
      reviewOriginalRef.current = null;
    }
  }, [reviewText, compartments]);

  // Apply a requested cursor position. Declared after the value-sync effect so that, when a
  // content change and a position request land in the same commit, the doc is already updated
  // by the time the cursor is placed — no setTimeout/race needed.
  useEffect(() => {
    const view = viewRef.current;
    if (view === null || goToPosition === null || goToPosition === undefined) return;
    const pos = Math.max(0, Math.min(goToPosition, view.state.doc.length));
    view.dispatch({ selection: { anchor: pos, head: pos }, scrollIntoView: true });
    view.focus();
    goToPositionCompleteEvent();
  }, [goToPosition]);

  // Apply a goToLine that arrives while the editor is already mounted — e.g. the journal
  // button on a file that is already being edited (See: (USER_GUIDE.md#journal)). The
  // mount-time value is handled by applyPostMountFocus once layout is measured, so only a
  // value that differs from the last one seen is applied here.
  const lastGoToLineRef = useRef(goToLine);
  useEffect(() => {
    const view = viewRef.current;
    if (goToLine === lastGoToLineRef.current) return;
    lastGoToLineRef.current = goToLine;
    if (view === null || !goToLine || goToLine <= 0) return;
    if (applyGoToLine(view, goToLine)) {
      view.focus();
      goToLineCompleteEvent();
    }
  }, [goToLine]);

  // Update font size when settings change
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    view.dispatch({
      effects: compartments.fontSize.reconfigure(createFontSizeTheme(fontSize)),
    });
  }, [fontSize, compartments]);

  // Turn soft line wrapping on/off when the wordWrap setting changes
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    view.dispatch({
      effects: compartments.wordWrap.reconfigure(wordWrap ? EditorView.lineWrapping : []),
    });
  }, [wordWrap, compartments]);

  // Toggle front matter visibility when showPropsInEditor changes
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    // Only scroll to the top on a genuine off→on toggle (not on mount, and not when hiding),
    // so the newly revealed front matter is visible even if the user was scrolled deep in the doc.
    const turningOn = showPropsInEditor && !prevShowPropsRef.current;
    prevShowPropsRef.current = showPropsInEditor;

    view.dispatch({
      effects: [
        compartments.frontMatter.reconfigure(frontMatterExtensions(showPropsInEditor)),
        ...(turningOn ? [EditorView.scrollIntoView(0, { y: 'start' })] : []),
      ],
    });
  }, [showPropsInEditor, compartments]);

  // Accept All in the AI Rewrite diff review. See: (USER_GUIDE.md#how-to-use-rewrite)
  const handleReviewAcceptAll = () => {
    const view = viewRef.current;
    if (!view || !reviewingRef.current) return;
    // Accepting every unresolved chunk keeps the proposal text, so the current editor doc
    // (the proposal, minus any chunks already rejected individually) IS the final result.
    const finalText = view.state.doc.toString();
    exitReviewToText(view, compartments.merge, onChangeDebounceRef.current, finalText);
    reviewingRef.current = false;
    reviewOriginalRef.current = null;
    onReviewComplete?.(finalText);
  };

  const handleReviewDone = () => {
    const view = viewRef.current;
    if (!view || !reviewingRef.current) return;
    // "Done" rejects every unresolved chunk. acceptChunk folds accepted chunks into the merge
    // view's original document, so getOriginalDoc() is exactly "original + accepted so far" —
    // the result of rejecting the rest. Read it before the merge field is torn down.
    const finalText = getOriginalDoc(view.state).toString();
    exitReviewToText(view, compartments.merge, onChangeDebounceRef.current, finalText);
    reviewingRef.current = false;
    reviewOriginalRef.current = null;
    onReviewComplete?.(finalText);
  };

  // Cancel Rewrite: restores the pre-review text. See: (USER_GUIDE.md#how-to-use-rewrite)
  const handleReviewCancel = () => {
    const view = viewRef.current;
    if (!view || !reviewingRef.current) return;
    exitReviewToText(view, compartments.merge, onChangeDebounceRef.current, reviewOriginalRef.current ?? view.state.doc.toString());
    reviewingRef.current = false;
    reviewOriginalRef.current = null;
    onReviewCancel?.();
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full border ${reviewing ? 'border-amber-600' : EDITOR_BORDER}${showTopBorder && !reviewing ? ` ${EDITOR_TOP_DIVIDER}` : ''} overflow-hidden flex flex-col${fillHeight ? ' flex-1 min-h-0' : ''}`}
      style={
        fillHeight
          ? ({ '--cm-max-height': '100%', '--cm-height': '100%' } as CSSProperties)
          : maxHeight !== undefined
            ? ({ '--cm-max-height': `${maxHeight}px` } as CSSProperties)
            : undefined
      }
    >
      <div
        ref={editorRef}
        className={fillHeight ? 'flex-1 min-h-0' : undefined}
        onContextMenu={handleContextMenu}
      />

      {reviewing && (
        <div className="flex items-center gap-2 p-2 border-t border-slate-600">
          <button
            type="button"
            onClick={handleReviewAcceptAll}
            className={BUTTON_CLASS_SM_GREEN}
            data-testid="diff-accept-all-button"
          >
            Accept All
          </button>
          <button
            type="button"
            onClick={handleReviewDone}
            className={BUTTON_CLASS_SM_BLUE}
            data-testid="diff-done-button"
          >
            Done
          </button>
          <button
            type="button"
            onClick={handleReviewCancel}
            className={BUTTON_CLASS_SM_NEUTRAL}
            data-testid="diff-cancel-button"
          >
            Cancel Rewrite
          </button>
        </div>
      )}

      {/* Green "saved" flash after a context-menu Save. An overlay (rather than a class on the
          container) keeps it out of the way of the container's own border classes, and being
          keyed makes every save restart the animation. Removed once the animation ends. */}
      {saveFlashKey > 0 && (
        <div
          key={saveFlashKey}
          className="editor-save-flash pointer-events-none absolute inset-0 z-10"
          onAnimationEnd={() => setSaveFlashKey(0)}
          data-testid="editor-save-flash"
        />
      )}

      <EditorContextMenu
        contextMenu={contextMenu}
        onSave={handleSave}
        canSave={canSave}
        onCut={handleCut}
        onCopy={handleCopy}
        onPaste={handlePaste}
        onPasteMarkdownLink={handlePasteMarkdownLink}
        onCreatePasteFile={handleCreatePasteFile}
        onMakeLink={handleMakeLink}
        canMakeLink={canMakeLink}
        onSelectAll={handleSelectAll}
        onSpellingSuggestion={handleSpellingSuggestion}
        onInsertTimestamp={handleInsertTimestamp}
        onInsertDate={handleInsertDate}
        onToggleWordWrap={handleToggleWordWrap}
        wordWrap={wordWrap}
        onSearchReplace={handleSearchReplace}
      />
      {insertObjectError && (
        <AlertDialog title="Insert Object" message={insertObjectError} onClose={closeInsertObjectError} />
      )}
      {pendingIdLink && (
        <AddLinkIdDialog targetPath={pendingIdLink.targetPath} onClose={closeIdLinkDialog} onLink={handleIdLinkChosen} />
      )}
      {pendingPasteFile && (
        // See: (USER_GUIDE.md#inserting-links-to-other-files)
        <NameInputDialog
          title="Create & Paste File"
          label="File name"
          placeholder={`name${pendingPasteFile.ext}`}
          defaultName={pendingPasteFile.defaultName}
          // Just an extension (image bytes have no name): the user types the name in front of it.
          caretAtStart={pendingPasteFile.defaultName === pendingPasteFile.ext}
          normalizeName={(raw) => normalizePastedFileName(raw, pendingPasteFile.ext)}
          onCreate={handlePasteFileNamed}
          onCancel={closePasteFileDialog}
          inputTestId="create-paste-file-name-input"
          createTestId="create-paste-file-create-button"
        >
          <div className="mt-3">
            <CheckboxField
              label="Save in Attachments Folder"
              checked={pendingPasteFile.toAttachments}
              onChange={setPasteFileToAttachments}
              testId="create-paste-file-attachments-checkbox"
            />
          </div>
        </NameInputDialog>
      )}
      {pendingUrlPaste && (
        <NameInputDialog
          title="Insert link"
          label="Link title"
          placeholder={pendingUrlPaste.fetching ? 'Fetching page title…' : pendingUrlPaste.url}
          defaultName={pendingUrlPaste.title}
          normalizeName={trimLinkTitle}
          onCreate={confirmUrlPaste}
          onCancel={cancelUrlPaste}
          submitLabel="OK"
          note={`Enter the title for the markdown link for: ${pendingUrlPaste.url} (leave blank to insert just the URL)`}
          inputTestId="insert-link-title-input"
          createTestId="insert-link-ok-button"
        />
      )}
    </div>
  );
}

export default CodeMirrorEditor;
