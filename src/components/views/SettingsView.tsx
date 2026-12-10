import { useEffect, useRef, useState } from 'react';
import CheckboxField from '../dialogs/common/CheckboxField';
import { SETTINGS_CHECKBOX_CLASS } from '../../renderer/styles';
import type { ImageSize } from '../../shared/shared';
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
  useAS,
  type FontSize,
  type ContentWidth,
  type IndexTreeWidth,
} from '../../store';
import { saveSettings } from '../../renderer/config';

interface FontSizeOption {
  value: FontSize;
  label: string;
}

// Settings → Appearance: Font Size. See: (USER_GUIDE.md#appearance)
const fontSizeOptions: FontSizeOption[] = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
  { value: 'xlarge', label: 'Extra Large' },
];

interface ContentWidthOption {
  value: ContentWidth;
  label: string;
}

// Settings → Appearance: Content Width. See: (USER_GUIDE.md#appearance)
const contentWidthOptions: ContentWidthOption[] = [
  { value: 'narrow', label: 'Narrow' },
  { value: 'medium', label: 'Medium' },
  { value: 'wide', label: 'Wide' },
  { value: 'full', label: 'Full Width' },
];

interface IndexTreeWidthOption {
  value: IndexTreeWidth;
  label: string;
}

// Settings → Appearance: Folder Tree width. See: (USER_GUIDE.md#appearance)
// See: (index_tree.md#toolbar-and-width)
const indexTreeWidthOptions: IndexTreeWidthOption[] = [
  { value: 'narrow', label: 'Narrow' },
  { value: 'medium', label: 'Medium' },
  { value: 'wide', label: 'Wide' },
];

interface ImageSizeOption {
  value: ImageSize;
  label: string;
}

const imageSizeOptions: ImageSizeOption[] = [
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
}

/**
 * Free-text settings field that edits a local draft and commits it only on
 * blur, on Enter (single-line only), or on unmount — never per keystroke, so
 * typing doesn't write the config file or re-render every settings consumer
 * on each key.
 */
function DraftTextField({ value, onCommit, multiline = false, placeholder, rows, className }: DraftTextFieldProps) {
  const [draft, setDraft] = useState(value);
  const [prevValue, setPrevValue] = useState(value);
  // Latest draft/commit for the unmount flush, which can't read render-time
  // values. Written only in event handlers (never during render).
  const pendingRef = useRef<{ draft: string; onCommit: (value: string) => void } | null>(null);

  // Store value changed externally (e.g. config reload): resync the draft.
  if (value !== prevValue) {
    setPrevValue(value);
    setDraft(value);
  }

  const handleChange = (next: string) => {
    setDraft(next);
    pendingRef.current = next === value ? null : { draft: next, onCommit };
  };

  const commit = () => {
    pendingRef.current = null;
    if (draft !== value) onCommit(draft);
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

/**
 * General application settings page. Covers appearance (font size, content
 * width, folder tree width, image size, folders-on-top, table of contents),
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
                <select
                  value={settings.fontSize}
                  onChange={(e) => handleFontSizeChange(e.target.value as FontSize)}
                  className="bg-slate-700 border border-slate-600 text-slate-200 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
                >
                  {fontSizeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-slate-300 text-sm">Content Width:</label>
                <select
                  value={settings.contentWidth}
                  onChange={(e) => handleContentWidthChange(e.target.value as ContentWidth)}
                  className="bg-slate-700 border border-slate-600 text-slate-200 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
                >
                  {contentWidthOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-slate-300 text-sm">Folder Tree:</label>
                <select
                  value={settings.indexTreeWidth}
                  onChange={(e) => handleIndexTreeWidthChange(e.target.value as IndexTreeWidth)}
                  className="bg-slate-700 border border-slate-600 text-slate-200 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
                >
                  {indexTreeWidthOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-slate-300 text-sm">Image Size:</label>
                <select
                  data-testid="settings-image-size"
                  value={settings.imageSize}
                  onChange={(e) => handleImageSizeChange(e.target.value as ImageSize)}
                  className="bg-slate-700 border border-slate-600 text-slate-200 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
                >
                  {imageSizeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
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