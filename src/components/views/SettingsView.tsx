import { useEffect, useRef, useState } from 'react';
import ComboBox, { type ComboBoxOption } from '../ComboBox';
import CheckboxField from '../dialogs/common/CheckboxField';
import { SETTINGS_CHECKBOX_CLASS } from '../../renderer/styles';
import { MIN_SLIDESHOW_TIMEOUT, type ImageSize } from '../../shared/shared';
import {
  setFontSize,
  setFoldersOnTop,
  setShowToc,
  setIgnoredPaths,
  setContentWidth,
  setCalendarItemsFolder,
  setJournalFolder,
  setIndexTreeWidth,
  setImageSize,
  setSlideshowTimeout,
  useAS,
  type FontSize,
  type ContentWidth,
  type IndexTreeWidth,
} from '../../store';
import { saveSettings } from '../../renderer/config';

// Settings → Appearance: Font Size. See: (USER_GUIDE.md#appearance)
const fontSizeOptions: ComboBoxOption<FontSize>[] = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
  { value: 'xlarge', label: 'Extra Large' },
];

// Settings → Appearance: Content Width. See: (USER_GUIDE.md#appearance)
const contentWidthOptions: ComboBoxOption<ContentWidth>[] = [
  { value: 'narrow', label: 'Narrow' },
  { value: 'medium', label: 'Medium' },
  { value: 'wide', label: 'Wide' },
  { value: 'full', label: 'Full Width' },
];

// Settings → Appearance: Folder Tree width. See: (USER_GUIDE.md#appearance)
// See: (index_tree.md#toolbar-and-width)
const indexTreeWidthOptions: ComboBoxOption<IndexTreeWidth>[] = [
  { value: 'narrow', label: 'Narrow' },
  { value: 'medium', label: 'Medium' },
  { value: 'wide', label: 'Wide' },
];

const imageSizeOptions: ComboBoxOption<ImageSize>[] = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
];

interface DraftTextFieldProps {
  /** The committed value from the store. */
  value: string;
  /** Persist a changed value (store + disk). Only called when the draft differs from `value`. */
  onCommit: (value: string) => void;
  multiline?: boolean;
  placeholder: string;
  rows?: number;
  className: string;
  /**
   * Optional check run before committing. When it returns false the edit is
   * discarded and the field reverts to `value` instead of calling `onCommit`.
   */
  isValid?: (value: string) => boolean;
}

/**
 * Free-text settings field that edits a local draft and commits it only on
 * blur, on Enter (single-line only), or on unmount — never per keystroke, so
 * typing doesn't write the config file or re-render every settings consumer
 * on each key.
 */
function DraftTextField({ value, onCommit, multiline = false, placeholder, rows, className, isValid }: DraftTextFieldProps) {
  const [draft, setDraft] = useState(value);
  const [prevValue, setPrevValue] = useState(value);
  // Latest draft/commit for the unmount flush, which can't read render-time
  // values. Written only in event handlers (never during render).
  const pendingRef = useRef<{ draft: string; onCommit: (value: string) => void } | null>(null);
  const isValidDraft = (next: string) => !isValid || isValid(next);

  // Store value changed externally (e.g. config reload): resync the draft.
  if (value !== prevValue) {
    setPrevValue(value);
    setDraft(value);
  }

  const handleChange = (next: string) => {
    setDraft(next);
    pendingRef.current = next === value || !isValidDraft(next) ? null : { draft: next, onCommit };
  };

  const commit = () => {
    pendingRef.current = null;
    if (draft === value) return;
    if (isValidDraft(draft)) onCommit(draft);
    else setDraft(value);
  };

  // The render-time resync above discards the draft when the store value changes externally;
  // drop the pending edit with it, or the unmount flush would write the discarded draft back.
  useEffect(() => {
    pendingRef.current = null;
  }, [value]);

  // Flush an uncommitted edit if the view unmounts while the field still has focus.
  useEffect(() => () => {
    const pending = pendingRef.current;
    if (pending) pending.onCommit(pending.draft);
  }, []);

  if (multiline) {
    return (
      <textarea
        value={draft}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={commit}
        placeholder={placeholder}
        rows={rows}
        className={className}
      />
    );
  }
  return (
    <input
      type="text"
      value={draft}
      onChange={(e) => handleChange(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) commit(); }}
      placeholder={placeholder}
      className={className}
    />
  );
}

/** Parses a Slideshow Timeout field value; null unless it is a number ≥ MIN_SLIDESHOW_TIMEOUT. */
function parseSlideshowTimeout(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= MIN_SLIDESHOW_TIMEOUT ? n : null;
}

/**
 * General application settings page. Covers appearance (font size, content
 * width, folder tree width, image size, slideshow timeout, folders-on-top, table of contents),
 * files to ignore in searches, and the calendar items and journal folder paths. Selects and checkboxes write to the store
 * immediately and call `saveSettings` to persist to disk; free-text fields
 * (`DraftTextField`) commit only on blur/Enter.
 *
 * See: (USER_GUIDE.md#settings)
 */
function SettingsView() {
  const settings = useAS(s => s.settings);

  // Font size is now applied globally via data-font-size attribute on html element

  const handleFontSizeChange = (fontSize: FontSize) => {
    setFontSize(fontSize);
    // Trigger save to persist the setting
    saveSettings();
  };

  // Folders on Top checkbox. See: (USER_GUIDE.md#appearance)
  const handleFoldersOnTopChange = (foldersOnTop: boolean) => {
    setFoldersOnTop(foldersOnTop);
    // Trigger save to persist the setting
    saveSettings();
  };

  // Show Table of Contents checkbox. See: (USER_GUIDE.md#appearance)
  const handleShowTocChange = (showToc: boolean) => {
    setShowToc(showToc);
    saveSettings();
  };

  // Settings → Files to Ignore. See: (USER_GUIDE.md#files-to-ignore)
  const handleIgnoredPathsChange = (ignoredPaths: string) => {
    setIgnoredPaths(ignoredPaths);
    // Trigger save to persist the setting
    saveSettings();
  };

  const handleContentWidthChange = (contentWidth: ContentWidth) => {
    setContentWidth(contentWidth);
    // Trigger save to persist the setting
    saveSettings();
  };

  const handleIndexTreeWidthChange = (indexTreeWidth: IndexTreeWidth) => {
    setIndexTreeWidth(indexTreeWidth);
    saveSettings();
  };

  const handleImageSizeChange = (imageSize: ImageSize) => {
    setImageSize(imageSize);
    saveSettings();
  };

  // Seconds per image in the fullscreen image viewer's slideshow. See: (USER_GUIDE.md#slideshow)
  const handleSlideshowTimeoutChange = (text: string) => {
    const seconds = parseSlideshowTimeout(text);
    if (seconds === null) return;
    setSlideshowTimeout(seconds);
    saveSettings();
  };

  // The folder CalendarView creates new calendar files in. See: (calendar_view.md#global-state)
  // See: (USER_GUIDE.md#calendar-folder)
  const handleCalendarItemsFolderChange = (calendarItemsFolder: string) => {
    setCalendarItemsFolder(calendarItemsFolder);
    saveSettings();
  };

  // The folder the tab bar's journal button opens today's journal file in.
  // See: (USER_GUIDE.md#journal)
  const handleJournalFolderChange = (journalFolder: string) => {
    setJournalFolder(journalFolder);
    saveSettings();
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-900">

      {/* Main content */}
      <main className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-4 py-6">
        <div className="space-y-6">
          {/* Appearance Setting */}
          <section className="bg-slate-800 rounded-lg border border-slate-700 p-6">
            <h2 className="text-lg font-semibold text-slate-100 mb-2">Appearance</h2>
            <p className="text-sm text-slate-400 mb-4">
              Adjust the visual layout of the application.
            </p>

            <div className="flex flex-wrap gap-6">
              <div className="flex items-center gap-2">
                <label className="text-slate-300 text-sm">Font Size:</label>
                <ComboBox
                  value={settings.fontSize}
                  options={fontSizeOptions}
                  onChange={handleFontSizeChange}
                  className="w-36"
                />
              </div>

              <div className="flex items-center gap-2">
                <label className="text-slate-300 text-sm">Content Width:</label>
                <ComboBox
                  value={settings.contentWidth}
                  options={contentWidthOptions}
                  onChange={handleContentWidthChange}
                  className="w-36"
                />
              </div>

              <div className="flex items-center gap-2">
                <label className="text-slate-300 text-sm">Folder Tree:</label>
                <ComboBox
                  value={settings.indexTreeWidth}
                  options={indexTreeWidthOptions}
                  onChange={handleIndexTreeWidthChange}
                  className="w-36"
                />
              </div>

              <div className="flex items-center gap-2">
                <label className="text-slate-300 text-sm">Image Size:</label>
                <ComboBox
                  data-testid="settings-image-size"
                  value={settings.imageSize}
                  options={imageSizeOptions}
                  onChange={handleImageSizeChange}
                  className="w-36"
                />
              </div>

              <div className="flex items-center gap-2">
                <label className="text-slate-300 text-sm">Slideshow Timeout (seconds):</label>
                <DraftTextField
                  value={String(settings.slideshowTimeout)}
                  onCommit={handleSlideshowTimeoutChange}
                  isValid={(text) => parseSlideshowTimeout(text) !== null}
                  placeholder="5"
                  className="w-20 bg-slate-700 border border-slate-600 text-slate-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                />
              </div>

              <CheckboxField
                label="Folders on Top"
                checked={settings.foldersOnTop}
                onChange={handleFoldersOnTopChange}
                inputClassName={SETTINGS_CHECKBOX_CLASS}
                spanClassName="text-slate-200"
              />

              <CheckboxField
                label="Show Table of Contents"
                checked={settings.showToc}
                onChange={handleShowTocChange}
                inputClassName={SETTINGS_CHECKBOX_CLASS}
                spanClassName="text-slate-200"
              />
            </div>
          </section>

          {/* Ignored Paths Setting */}
          <section className="bg-slate-800 rounded-lg border border-slate-700 p-6">
            <h2 className="text-lg font-semibold text-slate-100 mb-2">Files to Ignore</h2>
            <p className="text-sm text-slate-400 mb-4">
              Enter folder or file names to exclude from search results, one per line.
            </p>

            <DraftTextField
              multiline
              value={settings.ignoredPaths}
              onCommit={handleIgnoredPathsChange}
              placeholder={'node_modules\n.git\ndist'}
              rows={6}
              className="w-full bg-slate-700 border border-slate-600 text-slate-200 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-y font-mono text-sm"
            />
          </section>

          {/* Calendar Folder Setting */}
          <section className="bg-slate-800 rounded-lg border border-slate-700 p-6">
            <h2 className="text-lg font-semibold text-slate-100 mb-2">Calendar Folder</h2>
            <p className="text-sm text-slate-400 mb-4">
              Folder where new calendar item files are created.
            </p>

            <DraftTextField
              value={settings.calendarItemsFolder}
              onCommit={handleCalendarItemsFolderChange}
              placeholder="/path/to/calendar"
              className="w-full bg-slate-700 border border-slate-600 text-slate-200 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono text-sm"
            />

            {/* Journal Folder Setting (shares the Calendar box). See: (USER_GUIDE.md#journal) */}
            <h2 className="text-lg font-semibold text-slate-100 mb-2 mt-6">Journal Folder</h2>
            <p className="text-sm text-slate-400 mb-4">
              Folder holding your daily journal files (<span className="font-mono">YYYY-MM-DD--Journal.md</span>),
              opened by the journal button in the tab bar.
            </p>

            <DraftTextField
              value={settings.journalFolder}
              onCommit={handleJournalFolderChange}
              placeholder="/path/to/journal"
              className="w-full bg-slate-700 border border-slate-600 text-slate-200 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono text-sm"
            />
          </section>
        </div>
        </div>
      </main>
    </div>
  );
}

export default SettingsView;