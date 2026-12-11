import { useState, useEffect, useRef } from 'react';
import { clsx } from 'clsx';
import { api } from '../../renderer/api';
import { logger } from '../../shared/logUtil';
import { PROPERTY_TYPES, type PropertyType } from '../../shared/shared';
import { setTypeDefs } from '../../store';
import ConfirmDialog from '../dialogs/ConfirmDialog';
import EditableTable from '../table/EditableTable';
import type { EditableColumn } from '../table/editableTableModel';
import { BUTTON_CLASS_DLG_SAVE, BUTTON_CLASS_DLG_CANCEL, BUTTON_CLASS_LINK_MUTED, BUTTON_CLASS_LINK_RED, DLG_INPUT_CLASS_ALT_COMPACT } from '../../renderer/styles';
import {
  fromTypeDefs,
  toTypeDefs,
  dropBlankProperties,
  validate,
  newEditorType,
  newEditorProperty,
  propertyIssues,
  PROPERTY_NAME_COLUMN,
  type EditorType,
  type EditorProperty,
} from './typesEditorModel';

// Display labels for the property-type select; the stored values are the lowercase keys.
// See: (USER_GUIDE.md#property-types)
const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  text: 'Text',
  address: 'Address',
  email: 'Email',
  url: 'URL',
  phone: 'Phone',
  date: 'Date',
};

// Label of the type-level Description field above the properties table.
const FIELD_LABEL_CLASS = 'text-sm text-slate-400 flex-shrink-0';

const PROPERTY_TYPE_COLUMN = 'type';
const PROPERTY_DESCRIPTION_COLUMN = 'description';

const PROPERTY_TYPE_OPTIONS = PROPERTY_TYPES.map((t) => ({ value: t, label: PROPERTY_TYPE_LABELS[t] }));

function isPropertyType(value: string): value is PropertyType {
  return (PROPERTY_TYPES as readonly string[]).includes(value);
}

// Columns of the right pane's properties table, one row per property, in the
// property order (which the ↑/↓ row buttons change). Module-level so the table's
// column defs stay stable across renders.
// See: (editable_table.md)
const PROPERTY_COLUMNS: readonly EditableColumn<EditorProperty>[] = [
  {
    id: PROPERTY_NAME_COLUMN,
    header: 'Name',
    getValue: (p) => p.name,
    editor: { kind: 'text', placeholder: 'property_name' },
    minWidthClass: 'min-w-48',
  },
  {
    id: PROPERTY_TYPE_COLUMN,
    header: 'Type',
    getValue: (p) => p.type,
    editor: { kind: 'select', options: PROPERTY_TYPE_OPTIONS },
  },
  {
    id: PROPERTY_DESCRIPTION_COLUMN,
    header: 'Description',
    getValue: (p) => p.description,
    editor: { kind: 'text', placeholder: 'Description…', normalize: (raw) => raw.replace(/\n/g, ' ') },
    minWidthClass: 'min-w-64',
  },
];

function getPropertyId(prop: EditorProperty): string {
  return prop.id;
}

// The edit a committed table cell makes to a property, or null for an unknown column/value.
function propertyPatch(columnId: string, value: string): Partial<Pick<EditorProperty, 'name' | 'description' | 'type'>> | null {
  if (columnId === PROPERTY_NAME_COLUMN) return { name: value };
  if (columnId === PROPERTY_DESCRIPTION_COLUMN) return { description: value };
  if (columnId === PROPERTY_TYPE_COLUMN && isPropertyType(value)) return { type: value };
  return null;
}

interface PendingConfirm {
  message: string;
  onConfirm: () => void;
}

// Serialized persisted form of the editor model; two models with equal
// snapshots save identically, so this is what "dirty" compares.
function snapshotOf(types: EditorType[]): string {
  return JSON.stringify(toTypeDefs(types));
}

function sortByName(types: EditorType[]): EditorType[] {
  return [...types].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Types Editor tab: manages the user-defined object types stored under `types:`
 * in config.yaml. Two panes, like TagsEditorView: the type list on the
 * left and the selected type's description and properties on the right. Edits
 * live in a local, id-keyed model (see typesEditorModel.ts) until Save (or a type
 * rename, which saves at once), which validates and persists via
 * `api.updateConfig({ types })`; Revert reloads from config. Since views never unmount, an unsaved draft survives tab switches.
 *
 * See: (application_tabs.md#mounting-and-scroll-position-important)
 * See: (USER_GUIDE.md#defining-your-own-types-types-editor)
 */
export default function TypesEditorView() {
  const [types, setTypes] = useState<EditorType[]>([]);
  // Snapshot of what is on disk, for the dirty check.
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [selectedTypeId, setSelectedTypeId] = useState<string | null>(null);
  const [renamingTypeId, setRenamingTypeId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [loading, setLoading] = useState(true);
  // Bumped by Revert to re-run the load effect.
  const [loadNonce, setLoadNonce] = useState(0);
  // A load or save failure, shown until the next save attempt or Revert.
  const [ioError, setIoError] = useState<string | null>(null);
  // Set when a save is refused by validation. From then on the validation message is
  // recomputed from the current model on every render, so fixing the problem by any edit
  // (rename, delete, property change) clears it at once — not only the next save.
  const [showValidation, setShowValidation] = useState(false);
  const [saving, setSaving] = useState(false);
  // Id of a just-added property whose name cell should open for editing.
  const [focusPropId, setFocusPropId] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  // Name of the selected type, so Revert can reselect it (ids are regenerated on load).
  const reselectNameRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.getConfig()
      .then((config) => {
        if (cancelled) return;
        const editor = fromTypeDefs(config.types ?? {});
        setTypes(editor);
        setSavedSnapshot(snapshotOf(editor));
        const wanted = reselectNameRef.current;
        const initialSel = editor.find((t) => t.name === wanted) ?? sortByName(editor)[0];
        setSelectedTypeId(initialSel ? initialSel.id : null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        logger.error('[TypesEditorView] failed to load types', err);
        setIoError(err instanceof Error ? err.message : 'Failed to load types');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadNonce]);

  useEffect(() => {
    if (renamingTypeId) renameInputRef.current?.focus();
  }, [renamingTypeId]);

  const selectedType = types.find((t) => t.id === selectedTypeId) ?? null;
  const sortedTypes = sortByName(types);
  const dirty = !loading && snapshotOf(types) !== savedSnapshot;
  const error = ioError ?? (showValidation ? validate(dropBlankProperties(types)) : null);

  // --- Type operations ---

  const startRename = (type: EditorType) => {
    setRenamingTypeId(type.id);
    setRenameValue(type.name);
  };

  // A rename is saved immediately (along with any other pending edits), unless
  // the name is unchanged — e.g. a just-added type left blank.
  const commitRename = () => {
    if (!renamingTypeId) return;
    const target = types.find((t) => t.id === renamingTypeId);
    setRenamingTypeId(null);
    if (!target || target.name === renameValue) return;
    const next = types.map((t) => t.id === renamingTypeId ? { ...t, name: renameValue } : t);
    setTypes(next);
    save(next);
  };

  const cancelRename = () => {
    setRenamingTypeId(null);
  };

  // Adds a type and opens its name for typing. See: (USER_GUIDE.md#adding-renaming-and-deleting-types)
  const addType = () => {
    const type = newEditorType();
    setTypes((prev) => [...prev, type]);
    setSelectedTypeId(type.id);
    setRenamingTypeId(type.id);
    setRenameValue('');
  };

  const deleteType = (typeId: string) => {
    // Derive both the new list and the fallback selection from one filtered
    // array so the two setters can never disagree. When the deleted type was
    // selected, fall back to the first type in display (alphabetical) order.
    const remaining = types.filter((t) => t.id !== typeId);
    setTypes(remaining);
    setSelectedTypeId((prevSel) => {
      if (prevSel !== typeId) return prevSel;
      const first = sortByName(remaining)[0];
      return first ? first.id : null;
    });
  };

  // Deleting a type that has properties asks first. See: (USER_GUIDE.md#adding-renaming-and-deleting-types)
  const requestDeleteType = (type: EditorType) => {
    if (type.properties.length === 0) {
      deleteType(type.id);
      return;
    }
    const count = type.properties.length;
    setPendingConfirm({
      message: `Delete type "${type.name || 'unnamed'}" and its ${count} ${count === 1 ? 'property' : 'properties'}?`,
      onConfirm: () => deleteType(type.id),
    });
  };

  const updateTypeDescription = (typeId: string, description: string) => {
    setTypes((prev) => prev.map((t) => t.id === typeId ? { ...t, description } : t));
  };

  // --- Property operations ---

  const updateProperty = (typeId: string, propId: string, patch: Partial<Pick<EditorProperty, 'name' | 'description' | 'type'>>) => {
    setTypes((prev) =>
      prev.map((t) =>
        t.id !== typeId ? t : {
          ...t,
          properties: t.properties.map((p) => p.id !== propId ? p : { ...p, ...patch }),
        }
      )
    );
  };

  // Adds a property row with its name field focused. See: (USER_GUIDE.md#adding-and-arranging-properties)
  const addProperty = (typeId: string) => {
    const prop = newEditorProperty();
    setTypes((prev) =>
      prev.map((t) => t.id !== typeId ? t : { ...t, properties: [...t.properties, prop] })
    );
    setFocusPropId(prop.id);
  };

  // Swap a property with its neighbor (delta -1 = up, +1 = down); no-op at either end.
  // See: (USER_GUIDE.md#adding-and-arranging-properties)
  const moveProperty = (typeId: string, propId: string, delta: -1 | 1) => {
    setTypes((prev) =>
      prev.map((t) => {
        if (t.id !== typeId) return t;
        const from = t.properties.findIndex((p) => p.id === propId);
        const to = from + delta;
        if (from < 0 || to < 0 || to >= t.properties.length) return t;
        const properties = [...t.properties];
        [properties[from], properties[to]] = [properties[to]!, properties[from]!];
        return { ...t, properties };
      })
    );
  };

  const deleteProperty = (typeId: string, propId: string) => {
    setTypes((prev) =>
      prev.map((t) => t.id !== typeId ? t : { ...t, properties: t.properties.filter((p) => p.id !== propId) })
    );
  };

  // --- Save / Revert ---

  // Save: drops blank properties, validates, and writes the types to config. See: (USER_GUIDE.md#saving-your-changes)
  const save = (model: EditorType[]) => {
    const toSave = dropBlankProperties(model);
    if (validate(toSave)) { setShowValidation(true); return; }
    setSaving(true);
    setShowValidation(false);
    setIoError(null);
    const defs = toTypeDefs(toSave);
    api.updateConfig({ types: defs })
      .then(() => {
        // Mirror into the store so the editor's "Insert Object" menu sees the new types.
        setTypeDefs(defs);
        setTypes(toSave);
        setSavedSnapshot(snapshotOf(toSave));
        setSaving(false);
      })
      .catch((err: unknown) => {
        logger.error('[TypesEditorView] failed to save types', err);
        setIoError(err instanceof Error ? err.message : 'Failed to save.');
        setSaving(false);
      });
  };

  const revert = () => {
    reselectNameRef.current = selectedType ? selectedType.name : null;
    setRenamingTypeId(null);
    setIoError(null);
    setShowValidation(false);
    setLoading(true);
    setLoadNonce((n) => n + 1);
  };

  const requestRevert = () => {
    setPendingConfirm({ message: 'Discard all unsaved changes to types?', onConfirm: revert });
  };

  const inputCls = DLG_INPUT_CLASS_ALT_COMPACT;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-900">
      <main className="flex-1 min-h-0 flex flex-col w-full px-8 py-6">
        <section className="flex-1 min-h-0 flex flex-col bg-slate-800 rounded-lg border border-slate-700">
          {/* Body */}
          {loading ? (
            <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">Loading…</div>
          ) : (
            <div className="flex flex-1 min-h-0">
              {/* Left: Types */}
              <div className="w-80 flex-shrink-0 border-r border-slate-600 flex flex-col">
                <div className="pl-4 pr-6 pt-3 pb-3 text-sm font-bold text-slate-300 uppercase tracking-wider flex-shrink-0 flex items-center justify-between">
                  <span>Object Types</span>
                  <button
                    type="button"
                    title="Add Type"
                    onClick={addType}
                    className={`${BUTTON_CLASS_LINK_MUTED} text-lg leading-none`}
                    data-testid="types-editor-add-type-button"
                  >
                    ＋
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto px-2 pb-2">
                  {sortedTypes.map((type) => (
                    <div
                      key={type.id}
                      className={clsx(
                        'flex items-center gap-1 px-2 py-1.5 rounded group',
                        selectedTypeId === type.id
                          ? 'bg-slate-700 text-slate-100'
                          : 'text-slate-400 hover:bg-slate-700/50 hover:text-slate-200',
                      )}
                    >
                      {renamingTypeId === type.id ? (
                        <input
                          ref={renameInputRef}
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onBlur={commitRename}
                          placeholder="type_name"
                          data-testid="types-editor-type-rename-input"
                          onKeyDown={(e) => {
                            // Enter/Escape during IME composition confirm/cancel the
                            // composition itself — not the rename.
                            if (e.nativeEvent.isComposing) return;
                            if (e.key === 'Enter') { e.preventDefault(); commitRename(); }
                            else if (e.key === 'Escape') { e.preventDefault(); cancelRename(); }
                          }}
                          className={`${inputCls} flex-1 min-w-0`}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSelectedTypeId(type.id)}
                          aria-pressed={selectedTypeId === type.id}
                          className="flex-1 min-w-0 text-left text-sm truncate cursor-pointer"
                          data-testid={`types-editor-type-select-button-${type.id}`}
                        >
                          {type.name || <em className="text-slate-500">unnamed</em>}
                        </button>
                      )}
                      <button
                        type="button"
                        title="Rename"
                        onClick={() => startRename(type)}
                        className={`${BUTTON_CLASS_LINK_MUTED} opacity-0 group-hover:opacity-100 text-xl px-2 flex-shrink-0`}
                        data-testid={`types-editor-type-edit-button-${type.id}`}
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        title="Delete type"
                        onClick={() => requestDeleteType(type)}
                        className={`${BUTTON_CLASS_LINK_RED} opacity-0 group-hover:opacity-100 text-xl px-2 flex-shrink-0`}
                        data-testid={`types-editor-type-delete-button-${type.id}`}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: Properties */}
              <div className="flex-1 flex flex-col min-w-0">
                {selectedType === null ? (
                  <div className="flex-1 flex items-center justify-center text-slate-500 text-sm">
                    {types.length === 0 ? 'Add a type to get started.' : 'Select a type.'}
                  </div>
                ) : (
                  <>
                    <div className="pl-4 pr-6 pt-3 pb-3 text-sm font-bold text-slate-300 uppercase tracking-wider flex-shrink-0 flex items-center justify-between">
                      <span className="truncate">Properties of &ldquo;{selectedType.name || 'unnamed'}&rdquo;</span>
                      <button
                        type="button"
                        title="Add Property"
                        onClick={() => addProperty(selectedType.id)}
                        className={`${BUTTON_CLASS_LINK_MUTED} text-lg leading-none`}
                        data-testid="types-editor-add-property-button"
                      >
                        ＋
                      </button>
                    </div>
                    <div className="pl-4 pr-4 pb-3 flex-shrink-0 flex items-center gap-2">
                      <label htmlFor="types-editor-type-description" className={FIELD_LABEL_CLASS}>
                        Description:
                      </label>
                      <input
                        id="types-editor-type-description"
                        type="text"
                        value={selectedType.description}
                        onChange={(e) => updateTypeDescription(selectedType.id, e.target.value.replace(/\n/g, ' '))}
                        placeholder="Type description…"
                        className={`${inputCls} flex-1 min-w-0`}
                        data-testid="types-editor-type-description-input"
                      />
                    </div>
                    <div className="flex-1 min-h-0 flex flex-col pl-2 pr-2 pb-2">
                      <EditableTable
                        rows={selectedType.properties}
                        columns={PROPERTY_COLUMNS}
                        getRowId={getPropertyId}
                        onCellCommit={(propId, columnId, value) => {
                          const patch = propertyPatch(columnId, value);
                          if (patch) updateProperty(selectedType.id, propId, patch);
                        }}
                        onMoveRow={(propId, delta) => moveProperty(selectedType.id, propId, delta)}
                        onDeleteRow={(propId) => deleteProperty(selectedType.id, propId)}
                        cellIssues={propertyIssues(selectedType.properties)}
                        autoEditRowId={focusPropId}
                        onAutoEditDone={() => setFocusPropId(null)}
                        emptyMessage="No properties yet. Click ＋ to add one."
                        testIdPrefix="types-editor-property"
                        ariaLabel={`Properties of ${selectedType.name || 'unnamed'}`}
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-t border-slate-600 flex-shrink-0">
            <div className="text-sm min-w-0">
              {error ? (
                <span className="text-red-400" data-testid="types-editor-error">{error}</span>
              ) : dirty ? (
                <span className="text-amber-400 italic" data-testid="types-editor-dirty">Unsaved changes</span>
              ) : null}
            </div>
            <div className="flex gap-3 flex-shrink-0">
              <button
                type="button"
                onClick={requestRevert}
                disabled={!dirty || saving}
                className={BUTTON_CLASS_DLG_CANCEL}
                data-testid="types-editor-revert-button"
              >
                Revert
              </button>
              <button
                type="button"
                onClick={() => save(types)}
                disabled={!dirty || saving || loading}
                className={BUTTON_CLASS_DLG_SAVE}
                data-testid="types-editor-save-button"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </section>
      </main>

      {pendingConfirm && (
        <ConfirmDialog
          message={pendingConfirm.message}
          onConfirm={() => { pendingConfirm.onConfirm(); setPendingConfirm(null); }}
          onCancel={() => setPendingConfirm(null)}
        />
      )}
    </div>
  );
}
