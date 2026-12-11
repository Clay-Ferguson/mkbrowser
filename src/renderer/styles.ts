import type { ContentWidth } from '../store';

/**
 * Shared Tailwind CSS class strings for consistent styling across components
 */

/**
 * Get Tailwind classes for content width based on setting
 */
export function getContentWidthClasses(contentWidth: ContentWidth): string {
  switch (contentWidth) {
    case 'narrow':
      return 'max-w-2xl mx-auto px-4';
    case 'medium':
      return 'max-w-4xl mx-auto px-4';
    case 'wide':
      return 'max-w-6xl mx-auto px-4';
    case 'full':
      return 'px-4';
    default:
      return 'max-w-4xl mx-auto px-4';
  }
}

export const CHECKBOX_CLASS = 'h-5 w-5 accent-blue-500 flex-shrink-0 cursor-pointer';

// Shared monospace font stack. Used for inline `fontFamily` styles in UI components
// (PropsDisplay, TagsPicker) and CodeMirror editor themes (editorTheme, editorDateUtil).
export const MONO_FONT_STACK = 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';

// Vertical centering for pill text. A plain line box leaves the text visibly high in a pill:
// the font's ascent/descent split puts more empty space below the baseline than above the
// capitals (with Liberation Mono at 14px, 6px above vs 8px below). PILL_TEXT_TRIM trims the
// text's box to exactly cap height → baseline, and PILL_PAD_Y then pads that equally on both
// sides, so the capitals sit dead center for whatever font the MONO_FONT_STACK resolves to.
// The padding keeps the pill's inner height at 1.5rem (the old 20px line + 2×2px padding).
// text-box-trim applies only to block containers (a flex item counts, a flex container does
// not), so PILL_TEXT_TRIM must sit on the element that directly holds the text.
export const PILL_TEXT_TRIM = '[text-box:trim-both_cap_alphabetic]';
export const PILL_PAD_Y = 'py-[calc((1.5rem_-_1cap)/2)]';

// Hashtag pills, shared by the read-only pills atop markdown entries (PropsDisplay) and the
// checkable pills in TagsPicker so the two can't drift apart. Compose TAG_PILL_BASE with
// TAG_PILL_SELECTED (a tag the file has — always the case in PropsDisplay) or
// TAG_PILL_UNSELECTED, plus TAG_PILL_HOVER when the pill is clickable. Pair with the
// MONO_FONT_STACK font.
export const TAG_PILL_BASE = `px-2 ${PILL_PAD_Y} ${PILL_TEXT_TRIM} shrink-0 rounded-md text-sm border select-none whitespace-nowrap`;
export const TAG_PILL_SELECTED = 'bg-blue-600/50 text-blue-100 border-slate-400/60';
export const TAG_PILL_UNSELECTED = 'text-slate-300 hover:text-slate-100 border-transparent';
// Draws (or, on a pill that already has one, brightens) the border on hover to signal the
// pill is clickable. Also used by PropsDisplay's property pills.
export const TAG_PILL_HOVER = 'hover:border-slate-200';
// Sub-tag pills in TagsPicker, and the selected fill of sub-tag pills in PropsDisplay: a
// hierarchical child tag (e.g. `vaccine` under `medical.vaccine`) is told apart from a root
// tag by styling alone, taking no extra width. Use these in place of TAG_PILL_UNSELECTED /
// TAG_PILL_SELECTED (not in addition, so the border/background classes never conflict): a
// solid gray border when unselected, a gray instead of blue fill when selected.
// See: (USER_GUIDE.md#hierarchical-tags)
export const TAG_PILL_SUB_UNSELECTED = 'text-slate-300 hover:text-slate-100 border-slate-500';
export const TAG_PILL_SUB_SELECTED = 'bg-slate-500/60 text-slate-100 border-slate-400/60';

// Checkbox/radio <input> styling for dialog form fields. DLG_CHECK_RADIO_BASE is
// the shared sizing/border/focus styling; compose it with a `text-blue-*` accent
// (and `rounded` for checkboxes). CHECKBOX_FIELD_CLASS / RADIO_FIELD_CLASS are the
// defaults used by the CheckboxField / RadioField common components.
export const DLG_CHECK_RADIO_BASE = 'w-4 h-4 border-slate-600 bg-slate-900 focus:ring-blue-500 focus:ring-offset-slate-800';
export const CHECKBOX_FIELD_CLASS = `${DLG_CHECK_RADIO_BASE} rounded text-blue-600 disabled:opacity-50 disabled:cursor-not-allowed`;
export const RADIO_FIELD_CLASS = `${DLG_CHECK_RADIO_BASE} text-blue-600`;

// Larger slate-700 checkbox used by the Settings views (composed with CheckboxField).
export const SETTINGS_CHECKBOX_CLASS = 'w-5 h-5 bg-slate-700 border border-slate-600 rounded text-blue-500 focus:ring-2 focus:ring-blue-500 focus:ring-offset-0 cursor-pointer';

/* ==========================================================================
   BUTTONS — every button color in the app is defined here.

   Components must not spell a raw Tailwind color on a button (`bg-blue-600`,
   `text-red-400`, …). Reuse one of the constants below, or add a new one built
   from the shared size/variant pieces. The colors themselves are the `btn-*`
   theme colors declared in `src/index.css` (@theme), so the whole button theme
   can be re-skinned by editing that one block.

   Composition: every export is `${BTN} ${size} ${variant}` — `BTN` carries the
   behavior (transition, cursor, disabled treatment), the size pieces carry
   padding/type scale, and the variant pieces carry color only.

   Styling that must apply to *every* <button>, even ones not built from these
   constants — `white-space: nowrap` so labels never word-wrap, and the 4px
   `rounded` corner radius — lives in the `@layer base` `button` rule in
   `src/index.css`, not here. Never put a `rounded-*` class on a labelled
   button: one that differs from the base radius is exactly the inconsistency
   that rule exists to prevent.
   ========================================================================== */

/** Behavior shared by every button, regardless of size or color. */
const BTN = 'transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

// --- Sizes ---------------------------------------------------------------
// No `rounded-*` here: the corner radius comes from the base `button` rule.
const SIZE_ICON = 'p-1.5';          // icon-only action-bar button
const SIZE_ICON_TB = 'p-1';         // icon-only toolbar button (denser)
const SIZE_ICON_XS = 'p-0.5';       // icon-only tree/panel header button
const SIZE_SM = 'px-3 py-1 text-sm';
const SIZE_BAR = 'px-3 py-1.5 text-sm font-medium';
const SIZE_DLG = 'px-4 py-2 text-sm';
const SIZE_LG = 'px-6 py-3 font-medium';

// --- Color variants ------------------------------------------------------
// Solid fills. `btn-fg` is the one foreground that sits on all of them.
//
// These deliberately do NOT change on hover. A labelled button ("Save",
// "Cancel", "Delete") already reads as a button from its fill alone, and
// brightening an already-vivid fill under the pointer looked worse, not
// clearer. Icon buttons are the exception — an icon needs the extra hover
// signal — so the few icon buttons built on a solid fill opt in by appending
// the matching HOVER_* piece below.
const FILL_BLUE = 'text-btn-fg bg-btn-blue';
const FILL_RED = 'text-btn-fg bg-btn-red';
const FILL_GREEN = 'text-btn-fg bg-btn-green';
const FILL_GREEN_MUTED_OUTLINED = 'text-btn-fg bg-btn-green-muted border border-btn-neutral-border';
const FILL_PURPLE = 'text-btn-fg bg-btn-purple';
const FILL_NEUTRAL = 'text-btn-neutral-fg bg-btn-neutral';
const FILL_NEUTRAL_OUTLINED = `${FILL_NEUTRAL} border border-btn-neutral-border`;

// Opt-in hover lift for solid-fill *icon* buttons (see above).
const HOVER_BLUE = 'hover:bg-btn-blue-hover';
const HOVER_NEUTRAL = 'hover:bg-btn-neutral-hover';

// Hover frame shared by EVERY icon-only button: on hover the icon gets a border
// drawn around it (alongside its hover fill). The border is always present —
// transparent at rest — so drawing it in never shifts layout.
const ICON_HOVER_FRAME = 'border border-transparent hover:border-btn-border';
/** Gray hover fill + hover frame: the standard icon-button hover. */
const ICON_HOVER = `hover:bg-btn-ghost-bg ${ICON_HOVER_FRAME}`;
/** ICON_HOVER forced with `!important`, for icon buttons a third-party stylesheet
 *  resets: react-day-picker's unlayered `.rdp-button_previous/_next { border: none;
 *  background: none }` beats any (layered) Tailwind utility without it. */
export const ICON_HOVER_IMPORTANT = 'hover:bg-btn-ghost-bg! border! border-transparent! hover:border-btn-border!';

// Ghost: transparent until hovered. `GHOST` idles neutral and picks up the
// accent on hover; `TINT_*` idles already colored (the icon's color carries
// meaning at rest, e.g. amber = folder). Icon-only — both carry ICON_HOVER.
const GHOST = `text-btn-ghost ${ICON_HOVER}`;
const TINT_BLUE = `text-btn-accent-blue hover:text-btn-accent-blue-hover ${ICON_HOVER}`;
const TINT_AMBER = `text-btn-accent-amber hover:text-btn-accent-amber-hover ${ICON_HOVER}`;
const TINT_GREEN = `text-btn-accent-green hover:text-btn-accent-green-hover ${ICON_HOVER}`;
const TINT_RED = `text-btn-accent-red hover:text-btn-accent-red-hover ${ICON_HOVER}`;

// --- Icon buttons: neutral at rest, accent-colored on hover --------------
export const BUTTON_CLASS_NORMAL = `${BTN} ${SIZE_ICON} ${GHOST} hover:text-btn-ghost-hover`;
export const BUTTON_CLASS_CYAN = `${BTN} ${SIZE_ICON} ${GHOST} hover:text-btn-accent-cyan`;
export const BUTTON_CLASS_RED = `${BTN} ${SIZE_ICON} ${GHOST} hover:text-btn-accent-red`;
export const BUTTON_CLASS_BLUE = `${BTN} ${SIZE_ICON} ${GHOST} hover:text-btn-accent-blue`;
export const BUTTON_CLASS_GREEN = `${BTN} ${SIZE_ICON} ${GHOST} hover:text-btn-accent-green`;

// --- Toolbar icon buttons (denser; the BrowseView / IndexInsertBar row) ---
export const BUTTON_CLASS_TB_NORMAL = `${BTN} ${SIZE_ICON_TB} ${GHOST} hover:text-btn-ghost-hover`;
export const BUTTON_CLASS_TB_BLUE = `${BTN} ${SIZE_ICON_TB} ${TINT_BLUE}`;
export const BUTTON_CLASS_TB_AMBER = `${BTN} ${SIZE_ICON_TB} ${TINT_AMBER}`;
export const BUTTON_CLASS_TB_GREEN = `${BTN} ${SIZE_ICON_TB} ${TINT_GREEN}`;
export const BUTTON_CLASS_TB_RED = `${BTN} ${SIZE_ICON_TB} ${TINT_RED}`;

/** Smallest icon button — tree/panel header controls. */
export const BUTTON_CLASS_XS = `${BTN} ${SIZE_ICON_XS} text-btn-neutral-fg hover:text-btn-ghost-hover ${ICON_HOVER} disabled:hover:bg-transparent disabled:hover:border-transparent`;

/** Icon-sized button with the neutral fill (icon-only toolbar action that still
 *  needs a visible chip, e.g. the search-results Refresh). */
export const BUTTON_CLASS_ICON_NEUTRAL = `${BTN} ${SIZE_ICON} ${FILL_NEUTRAL} ${HOVER_NEUTRAL}`;

/** Solid icon button (colored background, for primary icon actions). */
export const BUTTON_CLASS_ICON_SOLID_BLUE = `${BTN} flex-shrink-0 ${SIZE_ICON_TB} ${FILL_BLUE} ${HOVER_BLUE}`;

/** Icon button floated over image content — a black scrim, so it stays legible
 *  whatever the image underneath happens to be. */
const SCRIM = `${BTN} rounded-full bg-btn-scrim hover:bg-btn-scrim-hover text-white/70 hover:text-white`;
export const BUTTON_CLASS_SCRIM = `${SCRIM} p-1`;
/** Same, at the larger hit size the fullscreen image viewer uses. */
export const BUTTON_CLASS_SCRIM_LG = `${SCRIM} p-2`;

// --- Small inline action buttons -----------------------------------------
export const BUTTON_CLASS_SM_BLUE = `${BTN} ${SIZE_SM} ${FILL_BLUE}`;
export const BUTTON_CLASS_SM_RED = `${BTN} ${SIZE_SM} ${FILL_RED}`;
export const BUTTON_CLASS_SM_GREEN = `${BTN} ${SIZE_SM} ${FILL_GREEN}`;
export const BUTTON_CLASS_SM_PURPLE = `${BTN} ${SIZE_SM} ${FILL_PURPLE}`;
export const BUTTON_CLASS_SM_NEUTRAL = `${BTN} ${SIZE_SM} ${FILL_NEUTRAL}`;
/** Entry editor Save: a dimmer green carrying the neutral outline border. */
export const BUTTON_CLASS_SM_GREEN_MUTED = `${BTN} ${SIZE_SM} ${FILL_GREEN_MUTED_OUTLINED}`;

// --- Toolbar (selection bar) action buttons ------------------------------
export const BUTTON_CLASS_BAR_BLUE = `${BTN} ${SIZE_BAR} ${FILL_BLUE}`;
export const BUTTON_CLASS_BAR_RED = `${BTN} ${SIZE_BAR} ${FILL_RED}`;
export const BUTTON_CLASS_BAR_NEUTRAL = `${BTN} ${SIZE_BAR} ${FILL_NEUTRAL_OUTLINED}`;

// --- Large dialog action buttons -----------------------------------------
/** Dialog Cancel/Close/No: the same outlined neutral as "Up Level" and the editor Cancel. */
export const BUTTON_CLASS_DLG_CANCEL = `${BTN} ${SIZE_DLG} ${FILL_NEUTRAL_OUTLINED}`;
/** Dialog Save: the editor Save's dimmer green, with the same border as Cancel. */
export const BUTTON_CLASS_DLG_SAVE = `${BTN} ${SIZE_DLG} ${FILL_GREEN_MUTED_OUTLINED}`;
/** Borderless neutral dialog button (icon button welded beside an input). */
export const BUTTON_CLASS_DLG_NEUTRAL = `${BTN} ${SIZE_DLG} ${FILL_NEUTRAL}`;
export const BUTTON_CLASS_DLG_BLUE = `${BTN} ${SIZE_DLG} ${FILL_BLUE}`;
export const BUTTON_CLASS_DLG_GREEN = `${BTN} ${SIZE_DLG} ${FILL_GREEN}`;
export const BUTTON_CLASS_DLG_RED = `${BTN} ${SIZE_DLG} ${FILL_RED}`;
/** Dialog-sized neutral button with a border, for standalone settings actions. */
export const BUTTON_CLASS_DLG_OUTLINED = `${BTN} ${SIZE_DLG} ${FILL_NEUTRAL_OUTLINED}`;

/** Full-width primary call to action (the empty-state "Select Folder"). */
export const BUTTON_CLASS_LG_BLUE = `${BTN} w-full ${SIZE_LG} ${FILL_BLUE}`;

// --- Toggle / selected states --------------------------------------------
/** The "on" half of a two-state button (selected day, selected list row). */
export const BUTTON_CLASS_TOGGLE_ON = 'text-btn-fg bg-btn-blue';
/** The "off" half when the control reads as a filled pill. Static on hover,
 *  like every other labelled button on a solid fill. */
export const BUTTON_CLASS_TOGGLE_OFF = 'text-btn-label bg-btn-neutral';
/** The "off" half when the control reads as a plain row. */
export const BUTTON_CLASS_TOGGLE_OFF_GHOST = 'text-btn-label hover:bg-btn-ghost-bg';

// --- Text-only ("link") buttons ------------------------------------------
export const BUTTON_CLASS_LINK = `${BTN} text-btn-label hover:text-btn-label-hover`;
export const BUTTON_CLASS_LINK_MUTED = `${BTN} text-btn-ghost hover:text-btn-ghost-hover`;
export const BUTTON_CLASS_LINK_RED = `${BTN} text-btn-ghost hover:text-btn-accent-red`;
export const BUTTON_CLASS_LINK_AMBER = `${BTN} text-btn-accent-amber hover:text-btn-accent-amber-hover`;
/** Inline value that opens something external (e.g. an address → map). */
export const BUTTON_CLASS_LINK_BLUE = `${BTN} text-btn-accent-blue hover:text-btn-accent-blue-hover hover:underline`;

/** Dialog title-bar close (XMarkIcon) button. */
export const BUTTON_CLASS_DLG_CLOSE = `${BTN} flex items-center justify-center w-7 h-7 rounded-md border-2 text-btn-ghost hover:text-btn-ghost-hover border-btn-border hover:border-btn-border-hover`;

/** Dropdown caret welded to the right edge of an EditableCombobox input
 *  (`rounded-l-none` squares off the base radius where it meets the input). */
export const BUTTON_CLASS_COMBO_TOGGLE = `${BTN} px-2 rounded-l-none border bg-btn-input-bg border-btn-input-border hover:bg-btn-input-bg-hover focus:outline-none focus:border-btn-focus`;

/** "Copy" button revealed on hover over a fenced code block (named `group/code`, set on the
 *  block wrapper in CustomPre — see BUTTON_CLASS_HEADING_LINK for why it must be named). */
export const BUTTON_CLASS_CODE_COPY = `${BTN} absolute top-2 right-2 p-1.5 rounded bg-btn-neutral/80 hover:bg-btn-neutral-hover text-btn-ghost hover:text-btn-ghost-hover opacity-0 group-hover/code:opacity-100`;

/** Chain-link "copy link" button revealed on hover over a rendered Markdown heading. Uses the
 *  named `group/heading` (set on the heading) because an ancestor entry container is also a
 *  plain `group`, which would reveal every heading's icon at once. */
export const BUTTON_CLASS_HEADING_LINK = `${BTN} inline-flex align-middle ml-2 p-0.5 rounded text-btn-ghost hover:text-btn-ghost-hover opacity-0 group-hover/heading:opacity-100 focus-visible:opacity-100 transition-opacity`;

/** Full-width clickable list row (folder analysis hashtag list). */
export const BUTTON_CLASS_ROW = `${BTN} w-full flex items-center justify-between py-1.5 px-3 text-left hover:bg-btn-row-hover`;

/**
 * Chip / pill button (thesaurus synonyms). `ThesaurusView`'s pill-area height is computed
 * from this class's `leading-5`, `py-0.5` and border, so change them together.
 *
 * See: (thesaurus_view.md#thesaurusview-rendering)
 */
export const BUTTON_CLASS_CHIP = `${BTN} px-2 py-0.5 shrink-0 rounded-md text-sm leading-5 whitespace-nowrap select-none bg-btn-chip text-btn-label-hover border border-btn-border hover:border-btn-border-hover`;

/**
 * The "×" end-cap of a property/tag pill while its file is being edited (PropsDisplay):
 * deletes that property or tag. It is a segment *inside* the pill, whose own rounded,
 * overflow-hidden border shapes the corners — so `rounded-none` overrides the base `button`
 * radius here, which would otherwise leave notches against the divider. Fills the pill's
 * full height (`self-stretch`) and centers the icon in it.
 */
export const BUTTON_CLASS_PILL_DELETE = `${BTN} self-stretch flex items-center px-1.5 rounded-none bg-btn-neutral/60 text-btn-ghost hover:bg-btn-red hover:text-btn-fg`;

// --- Editor context menu items -------------------------------------------
const EDITOR_MENU_ITEM_BASE = 'w-full px-4 py-2 rounded text-left text-sm transition-colors';
export const EDITOR_MENU_ITEM = `${EDITOR_MENU_ITEM_BASE} cursor-pointer text-btn-neutral-fg hover:bg-btn-menu-hover`;
export const EDITOR_MENU_ITEM_ACCENT = `${EDITOR_MENU_ITEM_BASE} cursor-pointer text-btn-accent-blue hover:bg-btn-menu-hover`;
export const EDITOR_MENU_ITEM_DISABLED = `${EDITOR_MENU_ITEM_BASE} text-btn-label-off cursor-not-allowed`;

// --- Path breadcrumb -----------------------------------------------------
/** Resting colors for a breadcrumb button (the drag-over state swaps in
 *  ENTRY_DROP_TARGET instead, so these are the "not a drop target" half). */
export const BREADCRUMB_REVEAL_IDLE = 'text-btn-accent-purple hover:bg-btn-ghost-bg hover:border-btn-border';
export const BREADCRUMB_SEGMENT_IDLE = 'text-folder hover:bg-btn-ghost-bg hover:border-btn-border';

// --- App tab bar ---------------------------------------------------------
// The tab shape is drawn by the shell (the div holding a tab's label and close
// buttons): rounded top corners and a `tab-line` outline. Every shell hangs 1px
// below the bar (`-mb-px`) so its bottom edge lies exactly on the bar's own
// bottom line. An idle tab just redraws that line with its bottom border; the
// active tab has no bottom border (`pb-px` stands in for it, so both are the same
// height) and its `tab-active` fill (the content-area color) covers the line,
// leaving the tab open into the content below. Tabs touch: each one after the
// first is pulled left 1px (`-ml-px`) so neighbors share a single border line.
// `mt-2` keeps the rounded corners clear of the window frame. Colors: the `tab-*`
// theme colors in index.css.
export const TAB_BAR = 'flex items-center gap-3 px-2 bg-slate-800 border-b border-tab-line';
/** Row of tab shells, so tabs can sit flush while the bar's other items keep its gap. */
export const TAB_LIST = 'self-stretch flex items-stretch';
const TAB_SHELL = 'flex items-stretch mt-2 -mb-px -ml-px first:ml-0 rounded-t-xl border border-tab-line transition-colors';
export const TAB_SHELL_ACTIVE = `${TAB_SHELL} bg-tab-active border-b-0 pb-px`;
export const TAB_SHELL_IDLE = `${TAB_SHELL} bg-slate-700/60`;
const TAB_BASE = 'flex items-center px-3 text-base font-medium transition-colors cursor-pointer';
export const TAB_BUTTON_ACTIVE = `${TAB_BASE} text-btn-label-hover`;
export const TAB_BUTTON_IDLE = `${TAB_BASE} text-btn-ghost`;
/** Tab close (XMarkIcon) button: a bordered square, so the click target is the whole box rather than the X itself. */
export const BUTTON_CLASS_TAB_CLOSE = `${BTN} self-center flex items-center justify-center w-6 h-6 mr-2 border text-btn-ghost hover:text-btn-ghost-hover border-btn-border hover:border-btn-border-hover`;

// Stacking level for modal/popup layers (dialogs, popup menus, fullscreen
// overlays, context menus). Z_MODAL must stay above CodeMirror's internal
// z-indexes (.cm-panels = 300, .cm-tooltip = 500). Since .cm-editor does not
// create its own stacking context, those values otherwise compete at the root
// level and would render the editor's search panel or autocomplete tooltips on
// top of modal dialogs. Compose it into className strings rather than hard-coding
// `z-[1000]` so the level lives in one place.
export const Z_MODAL = 'z-[1000]';

// Dialog structural classes
export const DLG_OVERLAY_CLASS = `fixed inset-0 bg-black/50 flex items-center justify-center ${Z_MODAL}`;
export const DLG_CONTAINER = 'bg-slate-800 rounded-lg border-2 border-slate-400 shadow-xl';
// slate-900 input theme. The border color is applied by the caller so error
// states can swap in a red border without re-spelling the whole base string.
// DLG_INPUT_CLASS_BASE omits both width and border color; compose it with a
// width (`w-full`, `flex-1`) and a `border-{color} focus:border-{color}` pair.
export const DLG_INPUT_CLASS_BASE = 'bg-slate-900 text-slate-200 px-3 py-2 rounded border focus:outline-none text-sm';
export const DLG_INPUT_CLASS = `w-full ${DLG_INPUT_CLASS_BASE} border-slate-600 focus:border-blue-500`;

// slate-700 "ring" input theme. DLG_INPUT_CLASS_ALT is the full-size field used
// in form dialogs (compose `font-mono`, `cursor-pointer`, etc. as needed);
// DLG_INPUT_CLASS_ALT_COMPACT is the smaller inline variant.
export const DLG_INPUT_CLASS_ALT = 'w-full bg-slate-700 border border-slate-600 text-slate-200 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm disabled:opacity-60 disabled:cursor-not-allowed';
export const DLG_INPUT_CLASS_ALT_COMPACT = 'bg-slate-700 border border-slate-600 text-slate-200 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500';
export const DLG_LABEL_CLASS = 'block text-sm text-slate-400 mb-2';
export const DLG_FOOTER_CLASS = 'flex justify-end gap-3';

// Entry component structural classes
export const ENTRY_OUTER = 'group overflow-hidden';
/** Background for an expanded entry (header + body); collapsed entries stay transparent like folder rows. */
export const ENTRY_OUTER_EXPANDED = 'bg-slate-800';
export const ENTRY_HIGHLIGHTED = 'border-2 border-purple-500 relative z-10';
/**
 * Hover-reveal for a row's action buttons: put this on the wrapper around them and
 * `group` on the row. The buttons stay hidden (and unclickable) until the pointer
 * rests on the row for 400ms, then fade in over 200ms; leaving fades them out at
 * once. The delay keeps the buttons from flickering on across every row the
 * pointer merely passes over, so a long list doesn't look cluttered.
 */
export const HOVER_REVEAL = 'opacity-0 pointer-events-none [transition:opacity_150ms_ease] group-hover:opacity-100 group-hover:pointer-events-auto group-hover:[transition:opacity_200ms_ease_400ms]';
/** Replaces HOVER_REVEAL to keep the buttons shown regardless of hover (e.g. while their popup menu is open). */
export const HOVER_REVEAL_PINNED = 'opacity-100 pointer-events-auto';
/**
 * Padding of an entry header row. Its height is this plus the tallest child — the
 * SIZE_ICON action buttons — so any other list row carrying those same buttons
 * (e.g. SearchResultsView's result rows) uses this to come out the same height.
 */
export const ENTRY_HEADER_ROW_PADDING = 'px-2 py-0.5';
/** Layout half of the entry header row, shared by its normal and drop-target states. */
const ENTRY_HEADER_ROW_LAYOUT = `flex items-center gap-3 ${ENTRY_HEADER_ROW_PADDING} transition-colors`;
/** Hover background for every list row: file headers, FolderEntry rows and IndexTreeView rows. */
export const ROW_HOVER = 'hover:bg-neutral-700';
export const ENTRY_HEADER_ROW = `${ENTRY_HEADER_ROW_LAYOUT} bg-blue-800/50 ${ROW_HOVER}`;
/**
 * Entry header row while collapsed (body not shown): transparent like FolderEntry's
 * row, so only expanded entries carry the blue bar. Same hover color as ENTRY_HEADER_ROW.
 */
export const ENTRY_HEADER_ROW_COLLAPSED = `${ENTRY_HEADER_ROW_LAYOUT} bg-transparent ${ROW_HOVER}`;
export const ENTRY_HEADER_EXPANDED = 'border border-slate-500';
/**
 * Frame for an expanded entry's body, continuing ENTRY_HEADER_EXPANDED's border down
 * the sides. No top edge: the header's bottom border already draws that line. The
 * bottom edge never doubles up with a following row either — in the plain listing
 * BrowseEntryList overlaps siblings by 1px (`[&>div+div]:-mt-px`), so the next row
 * covers it (or its own expanded header's top border lands on the same line), leaving
 * it visible only under the last entry; in Document Mode an IndexInsertBar separates rows.
 */
export const ENTRY_BODY_BORDER = 'border border-t-0 border-slate-500';
export const ENTRY_NAME_SPAN = 'text-slate-300 font-medium truncate flex-1 cursor-pointer no-underline';
/**
 * Highlight for a row that a drag is hovering and can be dropped on.
 *
 * The outline is drawn *inside* the row's own box (`-outline-offset-2`) rather than
 * around it. An outline never occupies layout space either way, so nothing shifts —
 * but an outset one is invisible on three sides here: ENTRY_OUTER sets
 * `overflow-hidden`, which clips it, and BrowseView overlaps adjacent rows by 1px
 * (`[&>div+div]:-mt-px`) to collapse their borders, which covers the bottom edge.
 * Insetting it puts every edge inside the clip region. `relative z-10` then lifts the
 * row above the neighbor that overlaps it.
 *
 * Callers must *replace* the row's normal background classes with this rather than
 * appending it (see ENTRY_HEADER_ROW_DROP, and the ternary in FolderEntry). Appending
 * does not work: `:where()` gives `group-hover:bg-…` and a plain `bg-…` the same
 * specificity, so the one Tailwind emits later — the variant — wins, and the pointer
 * is by definition over the row it is dragging across.
 */
export const ENTRY_DROP_TARGET = 'relative z-10 bg-blue-600/60 outline outline-2 -outline-offset-2 outline-green-400';
/** Entry header row while an acceptable drag hovers it. */
export const ENTRY_HEADER_ROW_DROP = `${ENTRY_HEADER_ROW_LAYOUT} ${ENTRY_DROP_TARGET}`;
const ENTRY_CONTENT_PADDING = 'px-6 py-4';
export const ENTRY_CONTENT_AREA = `${ENTRY_CONTENT_PADDING} ${ENTRY_BODY_BORDER}`;
/**
 * Feature flag: draw ENTRY_BODY_BORDER around an expanded Markdown entry's body. Off, the
 * rendered Markdown sits borderless on the page. Independent of ENTRY_HIGHLIGHTED's purple
 * border, which is on the entry's outer wrapper and always shows.
 */
export const SHOW_MARKDOWN_BORDER = false;
/** MarkdownEntry's body: ENTRY_CONTENT_AREA, minus the border when SHOW_MARKDOWN_BORDER is off. */
export const MARKDOWN_CONTENT_AREA = SHOW_MARKDOWN_BORDER ? ENTRY_CONTENT_AREA : ENTRY_CONTENT_PADDING;
/**
 * Body of an entry that is showing a CodeMirror editor: MARKDOWN_CONTENT_AREA without the
 * padding, so the editor's scrollbars sit flush against the body's edges instead of floating
 * inside it. The editor pads its own text to match (EDITOR_CONTENT_INSET in editorTheme.ts).
 */
export const MARKDOWN_EDIT_AREA = SHOW_MARKDOWN_BORDER ? ENTRY_BODY_BORDER : '';
/** Keeps the props/tags rows above a flush editor (MARKDOWN_EDIT_AREA) at the usual inset. */
export const MARKDOWN_EDIT_HEADER = 'px-6 pt-4';
/**
 * Feature flag: draw a visible 1px border around the CodeMirror editor (gray idle, blue while
 * focused). Off, the border stays in place but transparent, so the editor blends into the
 * page and toggling this never shifts the layout. The amber AI-review border always shows.
 */
export const SHOW_EDITOR_BORDER = false;
/** CodeMirrorEditor container's border color outside of AI review (see SHOW_EDITOR_BORDER). */
export const EDITOR_BORDER = SHOW_EDITOR_BORDER ? 'border-slate-600 focus-within:border-blue-500' : 'border-transparent';
/**
 * Top border the CodeMirror editor draws while the tags picker sits above it, marking where the
 * editor's scrolled content is clipped and separating it from the picker. Overrides EDITOR_BORDER's
 * top edge only; the amber AI-review border still wins while reviewing.
 */
export const EDITOR_TOP_DIVIDER = 'border-t-2 border-t-slate-500';
/**
 * Markdown body background: the app's own background (App.tsx's `bg-slate-900`) rather
 * than ENTRY_OUTER_EXPANDED's gray, so rendered Markdown reads as if drawn directly on
 * the page. Applied to the body only, so the header bar keeps its usual tint.
 */
export const ENTRY_CONTENT_BG_APP = 'bg-slate-900';
export const ENTRY_LOADING = 'text-slate-400 text-sm';
// Editor-toolbar icon buttons. The "on" state of a toggle keeps a visible border at
// rest instead of the hover frame, so a toggle never carries two competing
// `border-*` color classes.
const ENTRY_EDITOR_ICON_BTN_BASE = `${BTN} p-1 rounded text-btn-neutral-fg hover:text-btn-ghost-hover hover:bg-btn-ghost-bg`;
export const ENTRY_EDITOR_ICON_BTN = `${ENTRY_EDITOR_ICON_BTN_BASE} ${ICON_HOVER_FRAME}`;
/** A toggle icon button in its "on" state: keeps a visible border even when not hovered. */
export const ENTRY_EDITOR_ICON_BTN_ACTIVE = `${ENTRY_EDITOR_ICON_BTN_BASE} border border-slate-400`;
export const RENAME_INPUT_CLASS = 'flex-1 bg-slate-900 text-slate-200 px-2 py-1 rounded border border-slate-600 focus:border-blue-500 focus:outline-none text-sm';

// --- Editable tables (EditableTable) ---------------------------------------
// See: (editable_table.md#styling)
/** Scrolling container around the <table>: fills the pane and scrolls both ways inside it. */
export const TABLE_SCROLL = 'flex-1 min-h-0 overflow-auto';
/**
 * The <table> itself. Auto layout, `w-max`: every column is as wide as its widest cell, so
 * nothing is truncated and TABLE_SCROLL scrolls sideways once the table outgrows the pane.
 * `min-w-full` stretches the columns to fill the pane while the content is narrower than it.
 */
export const TABLE_CLASS = 'w-max min-w-full border-collapse text-sm';
/** Header cell, pinned to the top of TABLE_SCROLL while the rows scroll under it. */
export const TABLE_HEAD_CELL = 'sticky top-0 z-10 bg-slate-800 px-2 py-2 text-left text-[13px] font-bold uppercase tracking-wider text-slate-200 whitespace-nowrap border-b border-slate-600';
/** Body row. `group` lets the row's action buttons reveal themselves on row hover. */
export const TABLE_ROW = 'group border-b border-slate-700 hover:bg-slate-700/30';
/** Body cell padding; the cell's button or input fills it. */
export const TABLE_CELL = 'px-1 py-1 align-middle';
/**
 * Wraps a cell's input while it is being edited. A one-cell grid holding the input and, under
 * it, TABLE_CELL_INPUT_SIZER: an input doesn't size to its text, so the hidden copy of the
 * draft gives the column its width, and the column widens as the user types.
 */
export const TABLE_CELL_INPUT_WRAP = 'grid';
/** Hidden copy of the draft text, with the input's padding, border and font so the widths match. */
export const TABLE_CELL_INPUT_SIZER = 'invisible col-start-1 row-start-1 whitespace-pre px-2 py-1 border text-sm';
/** Text input shown in a cell while it is being edited (the DLG_INPUT_CLASS_ALT_COMPACT look). */
export const TABLE_CELL_INPUT = `col-start-1 row-start-1 w-full min-w-0 ${DLG_INPUT_CLASS_ALT_COMPACT}`;
/** TABLE_CELL_INPUT for a cell with a validation issue: red border and ring instead of blue. */
export const TABLE_CELL_INPUT_INVALID = 'col-start-1 row-start-1 w-full min-w-0 bg-slate-700 border border-red-500 text-slate-200 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-red-500';
/** Muted text for an empty cell's placeholder. */
export const TABLE_CELL_PLACEHOLDER = 'text-slate-500 italic';
/**
 * A cell's value while not being edited: a full-width button (click to edit). Its border is
 * always present — transparent at rest — so the hover/focus frame never shifts layout.
 * `whitespace-pre`: one line, never wrapped or truncated, spaces kept as typed, so the
 * column is as wide as the value (and matches the input's width when the edit starts).
 */
const TABLE_CELL_BTN_BASE = `${BTN} block w-full min-w-0 whitespace-pre text-left px-2 py-1 border text-btn-label focus:outline-none focus-visible:border-btn-focus`;
export const BUTTON_CLASS_TABLE_CELL = `${TABLE_CELL_BTN_BASE} border-transparent hover:border-btn-border`;
/** BUTTON_CLASS_TABLE_CELL for a cell with a validation issue: a red frame at rest. */
export const BUTTON_CLASS_TABLE_CELL_INVALID = `${TABLE_CELL_BTN_BASE} border-btn-accent-red`;
/**
 * A select (drop-down) cell. Always rendered as the <select> itself, framed like
 * BUTTON_CLASS_TABLE_CELL: borderless at rest, outlined on hover/focus. `appearance-none`
 * because Chromium's native drop-down paints its own (darker) box over a transparent
 * background; the cell draws its own chevron (TABLE_CELL_SELECT_CHEVRON) instead. Transparent
 * so the row's hover tint shows through; the options get the pane's slate-800 so the opened
 * list stays dark.
 */
export const TABLE_CELL_SELECT = 'w-full min-w-0 appearance-none bg-transparent [&>option]:bg-slate-800 text-slate-300 border border-transparent hover:border-slate-500 focus:border-blue-500 focus:outline-none rounded pl-2 pr-7 py-1 text-sm cursor-pointer';
/** Chevron icon laid over the right end of a TABLE_CELL_SELECT (its wrapper is `relative`). */
export const TABLE_CELL_SELECT_CHEVRON = 'pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400';
/** Per-row delete (✕) button, revealed on row hover or keyboard focus. */
export const BUTTON_CLASS_TABLE_ROW_DELETE = `${BUTTON_CLASS_LINK_RED} text-xl px-2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100`;
/**
 * Per-row icon action (move up/down), revealed like BUTTON_CLASS_TABLE_ROW_DELETE. A disabled one
 * (first row's ↑, last row's ↓) is invisible rather than removed, so the icons line up across rows.
 */
export const BUTTON_CLASS_TABLE_ROW_ACTION = `${BUTTON_CLASS_LINK_MUTED} p-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 disabled:invisible`;

// Popup menu structural classes
// Menus render in the browser's top layer via the Popover API (see PopupMenu.tsx),
// so they clear CodeMirror's internal panels/tooltips without needing Z_MODAL.
// overflow-y-auto: PopupMenu caps the height of a menu too tall for the window,
// so it scrolls internally; overscroll-contain keeps wheel scrolling at its ends
// from scrolling the page behind it.
// See: (popup_menus.md#styling-reference)
// See: (popup_menus.md#height-limit-and-scrolling)
export const MENU_CONTAINER    = `fixed bg-slate-800 border-2 border-slate-400 rounded-lg shadow-xl p-2 min-w-[180px] max-w-xs overflow-y-auto overscroll-contain`;
export const MENU_ITEM_BASE    = 'w-full text-left py-2 text-sm transition-colors flex items-center gap-2';
export const MENU_ITEM_ENABLED = 'text-btn-neutral-fg hover:bg-btn-menu-hover cursor-pointer';
export const MENU_ITEM_DISABLED = 'text-btn-label-off cursor-not-allowed';
export const MENU_DIVIDER      = 'border-t border-slate-500 my-1';
// Row with inline action buttons revealed on hover (e.g. bookmark rows)
// See: (popup_menus.md#styling-reference)
// py-1 (not py-2): the 32px MENU_ICON_BTN sets the row height, keeping rows at 40px
export const MENU_ROW          = 'flex items-center gap-1 px-1.5 py-1 rounded hover:bg-btn-menu-hover group';
// Standard icon-button hover (GHOST: gray fill + frame), sized like the action-bar
// buttons: 18px icon + p-1.5 + 1px frame = 32px square.
export const MENU_ICON_BTN     = `${BTN} ${SIZE_ICON} rounded ${GHOST}`;
// Hovered glyph colors for MENU_ICON_BTN, matching BUTTON_CLASS_NORMAL / _RED
export const MENU_ICON_BTN_EDIT   = 'hover:text-btn-ghost-hover';
export const MENU_ICON_BTN_DELETE = 'hover:text-btn-accent-red';
// Primary clickable label within a MENU_ROW (icon + truncated text)
export const MENU_ROW_LABEL    = 'flex items-center gap-2 flex-1 text-left text-sm text-btn-neutral-fg cursor-pointer min-w-0';
// Action button cluster revealed on row hover (sits beside MENU_ROW_LABEL)
export const MENU_ROW_ACTIONS  = 'flex items-center gap-1 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity pl-2';
// Icon sizing inside menu rows
// ml-1.5: with MENU_ROW's 6px padding this puts the glyph ~12px from the left edge,
// matching the trash glyph's 13px (6px row + 1px frame + 6px button padding) on the right
export const MENU_ROW_ICON     = 'w-4 h-4 flex-shrink-0 ml-1.5';
export const MENU_ACTION_ICON  = 'w-4.5 h-4.5';
// Folder vs. file icon colors used in menu rows
export const MENU_FOLDER_ICON  = 'text-folder';
export const MENU_FILE_ICON    = 'text-btn-accent-blue';