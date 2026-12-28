# MkBrowser is an Electron App

<!-- TOC -->
* [Overview](#overview)
* [React State Management](#react-state-management)
  * [How does this application handle global state?](#how-does-this-application-handle-global-state)
  * [Why Zustand (and how we got here)](#why-zustand-and-how-we-got-here)
  * [The store core (`src/store/core.ts`)](#the-store-core-srcstorecorets)
  * [The immutability contract](#the-immutability-contract)
  * [The slice architecture](#the-slice-architecture)
    * [Anatomy of a slice](#anatomy-of-a-slice)
  * [Reading state](#reading-state)
    * [Reactive reads — selectors (inside render)](#reactive-reads--selectors-inside-render)
    * [Non-reactive reads — `getState()` and getters (outside render)](#non-reactive-reads--getstate-and-getters-outside-render)
    * [Selector identity and `useShallow`](#selector-identity-and-useshallow)
  * [Writing state — actions](#writing-state--actions)
    * [No-op guards](#no-op-guards)
    * [Batching multiple fields in one update](#batching-multiple-fields-in-one-update)
  * [The items Map — a deeper look](#the-items-map--a-deeper-look)
  * [Non-reactive, module-level stores](#non-reactive-module-level-stores)
  * [Persistence and the IPC boundary](#persistence-and-the-ipc-boundary)
    * [Main process is the source of truth (`src/main/configMgr.ts`)](#main-process-is-the-source-of-truth-srcmainconfigmgrts)
    * [Re-hydration at startup (`src/renderer/config.ts`)](#re-hydration-at-startup-srcrendererconfigts)
    * [Persisting store changes back to config](#persisting-store-changes-back-to-config)
    * [Session-only (never persisted) state](#session-only-never-persisted-state)
  * [The store's relationship to the wider app](#the-stores-relationship-to-the-wider-app)
  * [Adding a new piece of state — checklist](#adding-a-new-piece-of-state--checklist)
  * [Rules of thumb (the short list)](#rules-of-thumb-the-short-list)
  * [Reporting async failures](#reporting-async-failures)
  * [Local AI Model Inference Troubleshooting](#local-ai-model-inference-troubleshooting)
* [AI Interaction Logging](#ai-interaction-logging)
  * [How it hooks into LangChain](#how-it-hooks-into-langchain)
  * [Things to preserve if you touch it](#things-to-preserve-if-you-touch-it)
* [Views Never Unmount](#views-never-unmount)
  * [Why not React's `<Activity>`](#why-not-reacts-activity)
* [Drop-downs: Use `ComboBox`](#drop-downs-use-combobox)
* [React Compiler](#react-compiler)
  * [The coding standard (the short list)](#the-coding-standard-the-short-list)
  * [When `memo()` is (and isn't) warranted](#when-memo-is-and-isnt-warranted)
  * [What a "bailout" is and why we care](#what-a-bailout-is-and-why-we-care)
  * [Known bailout causes and their fixes](#known-bailout-causes-and-their-fixes)
  * [The exhaustive-deps escape patterns](#the-exhaustive-deps-escape-patterns)
  * [Guard layer 1 — ESLint](#guard-layer-1--eslint)
  * [Guard layer 2 — `compiler-coverage.mjs` (the source of truth)](#guard-layer-2--compiler-coveragemjs-the-source-of-truth)
* [The CodeMirror Editor — Bidirectional Store Mirroring](#the-codemirror-editor--bidirectional-store-mirroring)
  * [Why our editor integration is unusual](#why-our-editor-integration-is-unusual)
  * [The shared edit buffer and its writers](#the-shared-edit-buffer-and-its-writers)
  * [The mirror: value down, onChange up](#the-mirror-value-down-onchange-up)
  * [The onChange debounce — and the flush obligation it creates](#the-onchange-debounce--and-the-flush-obligation-it-creates)
  * [The flush/cancel boundaries](#the-flushcancel-boundaries)
  * [The echo guard (`lastDelivered`)](#the-echo-guard-lastdelivered)
  * [Stale render closures — consumers read the buffer at call time](#stale-render-closures--consumers-read-the-buffer-at-call-time)
  * [Roads not taken](#roads-not-taken)
  * [Editor rules of thumb (the short list)](#editor-rules-of-thumb-the-short-list)
* [Typed Objects (front matter → card)](#typed-objects-front-matter--card)
  * [What makes a block an object](#what-makes-a-block-an-object)
  * [How it is wired](#how-it-is-wired)
  * [Editing objects](#editing-objects)
  * [Type definitions (config and store)](#type-definitions-config-and-store)
  * [Fenced blocks are literal — the preprocessing rule](#fenced-blocks-are-literal--the-preprocessing-rule)
  * [Deliberately not done (yet)](#deliberately-not-done-yet)
<!-- /TOC -->

## Overview

In Electron, your app runs in **two separate processes** that can't directly call each other's code:

1. **Main process** (`main.ts`) — runs Node.js, has full OS access (file system, native dialogs, menus, etc.)
2. **Renderer process** (`App.tsx`) — runs in a Chromium browser window, no Node.js access (for security)

**IPC (Inter-Process Communication)** is the message-passing bridge between them. It works like a client-server HTTP API, but over Electron's internal channel instead of a network:

| Concept | Web analogy | Electron equivalent |
|---------|-------------|---------------------|
| Define an endpoint | `app.get('/api/files', handler)` | `ipcMain.handle('read-file', handler)` |
| Call the endpoint | `fetch('/api/files')` | `ipcRenderer.invoke('read-file', path)` |
| Return data | `res.json(data)` | `return data` from the handler |

The `ipcMain.handle(channel, handler)` pattern you see ~40 times in your `main.ts` is the **request/response** pattern — the renderer `await`s a result. There's also a **push** pattern (`webContents.send` / `ipcRenderer.on`) used for events like the streaming AI chunks.

The **preload script** (`preload.ts`) sits in between as a security boundary. It selectively exposes specific IPC calls to the renderer via `contextBridge.exposeInMainWorld`, so the renderer only sees `window.electronAPI.readFile(path)` — never raw `ipcRenderer` access. That's why your AGENTS.md describes the "three-file sync" requirement: every new capability needs a handler in `main.ts`, a bridge method in `preload.ts`, and a type signature on the `ElectronAPI` interface in `src/shared/shared.ts`. (`global.d.ts` only declares the `window.electronAPI` global and is not edited per handler.)

For your refactoring: each `ipcMain.handle(...)` is essentially an independent route handler. You can freely extract them into separate modules (e.g., `ipc/fileHandlers.ts`, `ipc/aiHandlers.ts`) and just import + register them in `main.ts`, the same way you'd split a monolithic Express `app.js` into route files.

## React State Management

### How does this application handle global state?

MkBrowser keeps all of its shared, application-wide state in a **single [Zustand](https://zustand.docs.pmnd.rs/) store** (Zustand v5) that lives under `src/store/`. There is exactly one store — `useAS`, created in `src/store/core.ts` — holding one `AppState` object plus all of the store's **actions**, composed from cohesive slice files using Zustand's documented [slices pattern](https://zustand.docs.pmnd.rs/guides/slices-pattern). Components **read** with direct selectors (`useAS(s => s.currentPath)`) that subscribe them to exactly the value they use, and they **write** through actions — functions defined *inside* the store alongside the state they mutate, also exported from the slice files as plain functions (`upsertItems`, `setCurrentPath`, `toggleBookmark`, `setAiConfig`, …) so non-React code can call them. Every action produces a *new* immutable copy of whatever slice of state it touches; Zustand notifies subscribers and React re-renders exactly the components whose selected values changed.

Because the store is a module-level singleton, any code in the renderer — React component, hook, plain utility function, or an async IPC callback — can import an action from the store barrel (`src/store/index.ts`) and call it. There is no provider to wrap the app in, no `dispatch`, no reducers, no action-type constants, and no context threading. State that must survive across app restarts (settings, the current subfolder, AI configuration, etc.) is **not** stored in the browser; it is persisted by the Electron *main* process to a YAML config file and re-hydrated into the store at startup. The renderer store is therefore best understood as the live, in-memory, reactive picture of the app, and the main-process config manager (`src/main/configMgr.ts`) is the durable source of truth for the subset of that state which is persistent.

The rest of this section explains the moving parts: the store core, how the store is split into slices, the read and write patterns (and the selector-identity rules that make them efficient), the special-case non-reactive stores, how state is persisted and re-hydrated across the IPC boundary, and a checklist for adding new state.

### Why Zustand (and how we got here)

The store began life as a hand-rolled mini-Zustand: a module-scope `AppState` object, a listener `Set`, a shallow-merging `setState(patch)`, and a selector hook built on React's `useSyncExternalStore`. Since that was architecturally identical to Zustand, we migrated to the real library and got the same design with less code to maintain, plus Zustand's ecosystem (`useShallow` for derived selectors, optional devtools/persist middleware later). The properties that motivated the custom store still hold:

- **Built on `useSyncExternalStore` under the hood** — the officially-blessed React 18/19 primitive for subscribing components to an external store without tearing (inconsistent reads across a render). Zustand wraps it for us.
- **No Context re-render cascades.** A single React Context holding the whole app state would re-render *every* consumer on *any* change. Per-selector subscriptions mean a component that only reads `settings.fontSize` is not disturbed when, say, a search result arrives.
- **Callable from anywhere.** Actions are reachable as plain functions on a module singleton (`useAS.getState().someAction(...)`, or the slice files' exported wrappers), so non-React code (utilities, async IPC handlers, menu-event listeners) mutates state the same way components do — no hooks-only restriction.
- **Trivial to unit test.** Slices are plain modules; a test can call an action and assert via `getState()` with no React renderer involved.

### The store core (`src/store/core.ts`)

`core.ts` defines the store and the shared types every slice builds on. Slice files import these; application code generally does not (it uses the actions and selectors described below).

- **`StoreState`** — the full store type: `AppState & AiConfigSlice & SearchSlice & CalendarSlice & ...` — i.e. the plain state fields plus the action interfaces contributed by every slice. (`AppState` itself is defined in `src/shared/types.ts`.)
- **`StoreSet`** / **`StoreGet`** — the `set`/`get` signatures handed to slice creators. `set` takes a `Partial<StoreState>` patch and **shallow-merges** it (Zustand's default): it produces a brand-new top-level state object and notifies subscribers. Slices only ever patch state fields, never actions.
- **`useAS`** — the store itself, created as:

  ```ts
  export const useAS = create<StoreState>()((set, get) => ({
    ...initialState,
    ...createAiConfigSlice(set, get),
    ...createSearchSlice(set, get),
    // ...one creator per slice (calendar, indexTree, settings, view, items)
    ...createThesaurusSlice(set),
  }));
  ```

  `initialState` (also in `core.ts`) is a fully-populated `AppState` defining every field the app tracks and its initial value (`items: new Map()`, `currentPath: ''`, `currentView: 'browser'`, `settings: defaultSettings`, `aiConfig: defaultAiConfig`, and so on).
- **`getState()`** — a thin wrapper over `useAS.getState()`: returns the current `StoreState` *non-reactively*. Use it to read state outside of render (in an event handler, an async callback, or another action) without subscribing — and to reach the actions from imperative code (`getState().setCurrentPath(...)`).

There is deliberately **no free-form `setState`** exported anymore: all mutations go through the actions the slices define inside the store.

Two defaults also live here so the core owns its own initial values without importing a slice: **`defaultSettings`** (the initial `AppSettings`) and **`defaultAiConfig`** (the initial `AiConfigState`). They are re-exported from their respective slices (`settings.ts`, `aiConfig.ts`) for convenience.

### The immutability contract

Zustand's `set` only replaces the *top-level* state object (shallow merge). It does **not** deep-clone. So the golden rule for every action is: **never mutate a nested object, array, `Map`, or `Set` in place — build a new one.** For example, the `upsertItems` action does `const newItems = new Map(get().items)`, mutates the *copy*, then `set({ items: newItems })`. If it mutated the existing Map in place, the selector-identity check (`Object.is(prev, next)`) that Zustand runs for every subscribed component would see the same Map reference and skip the re-render — the UI would silently go stale. This new-object-on-every-change discipline is what makes the whole reactive system work, and it is also what makes referential-identity selection (below) possible.

### The slice architecture

`StoreState` is one big type, but the *code* that mutates and reads it is split into cohesive **slices** under `src/store/`, each a plain module that owns a related group of fields and contributes its actions to the single store:

| Slice file | Responsibility |
|------------|----------------|
| `core.ts` | The store itself (`useAS`), `getState`, the `StoreState`/`StoreSet`/`StoreGet` types, plus `initialState`, `defaultSettings`, `defaultAiConfig`. Composes every slice. |
| `items.ts` | The `items` `Map<path, ItemData>` — the file/folder listing and all per-item flags (selected, cut, expanded, editing, renaming, cached content, tags, props). The largest slice. |
| `view.ts` | View/navigation state: `currentView`, `currentPath`, `rootPath`, `visibleTabs`, pending scroll/edit signals, folder analysis/graph, the directory-refresh nonce, expanded-editor flag. |
| `settings.ts` | The persisted `AppSettings` (font size, sort order, content width, inline image size, bookmarks, ignored paths, index-tree width, etc.) and all bookmark operations. |
| `search.ts` | Search results, the query/folder/name they came from, sort options, and the persistent result highlight. |
| `aiConfig.ts` | The renderer-side reactive *mirror* of the main process's AI configuration (see persistence, below). |
| `calendar.ts` | Calendar events, loading flag, active/target folder, view type (month/week/day), and the centered date. |
| `indexTree.ts` | The hierarchical `.INDEX.yaml` navigation tree (`indexTreeRoot`) and its expand/collapse/reveal operations. |
| `thesaurus.ts` | `thesaurusWord` — the word under the editor cursor that the synonym pane shows. The store is the channel between the editor's idle plugin and `ThesaurusView`, which have no prop path between them. |
| `expandedEdit.ts` | Not a slice: pure predicates over a state snapshot (`enterExpandedEditPatch`, `isExpandedEditOf`, `isExpandedEditing`) that decide when an edit takes over the pane as a maximized editor. `items.ts` and `view.ts` fold the result into their own single `set()`, and keeping them in a separate module keeps the items ↔ view imports acyclic. Not re-exported from the barrel. |
| `scroll.ts` | Browser-view scroll positions per folder — a **non-reactive** module-level store (see below), not part of the Zustand store. |
| `index.ts` | The **barrel**: re-exports `useAS` and every slice's actions, getters, and helpers, plus the shared store types. This is the single public import surface for the rest of the app. |

**Always import from the barrel**, e.g. `import { useAS, upsertItems, setCurrentPath } from '../../store'`. Components should not reach into individual slice files. The barrel also re-exports the store *type* interfaces (`AppState`, `AppSettings`, `AiConfigState`, `ItemData`, `FileNode`, etc.), all of which are actually declared in `src/shared/types.ts` and simply passed through `index.ts`.

#### Anatomy of a slice

Every reactive slice follows the same shape (see `thesaurus.ts` for the smallest complete example):

```ts
// 1. The actions this slice contributes to the store
export interface ThesaurusSlice {
  setThesaurusWord: (word: string | null) => void;
}

// 2. The slice creator, called by core.ts inside create().
//    A *function declaration* (not a const arrow) so it is hoisted and safe
//    under the core ↔ slice import cycle regardless of module load order.
export function createThesaurusSlice(set: StoreSet): ThesaurusSlice {
  return {
    setThesaurusWord: (word) => {
      if (getState().thesaurusWord === word) return;   // no-op guard
      set({ thesaurusWord: word });
    },
  };
}

// 3. Thin non-hook wrappers so imperative code (and tests) can call plain
//    functions from the barrel; they delegate to the in-store actions.
export function setThesaurusWord(word: string | null): void {
  getState().setThesaurusWord(word);
}
```

Besides the creator and wrappers, slices export **pure readers** where imperative code needs them (`getSettings`, `getAiConfig`, `getItem`, `getEditingItem`, `getCutItems`, `isCacheValid`, `getItemEditContent`, `getIndexTreeRoot`, …). These are deliberately *not* in the store: they mutate nothing, they just read `getState()`.

### Reading state

There are two ways to read, and choosing correctly matters.

#### Reactive reads — selectors (inside render)

Inside a React component or custom hook, read through `useAS` with a selector so the component re-renders when — and only when — that value changes:

```ts
const settings = useAS(s => s.settings);          // AppSettings
const view = useAS(s => s.currentView);           // AppView
const item = useAS(s => s.items.get(path));       // ItemData | undefined for one path
const aiConfig = useAS(s => s.aiConfig);          // AiConfigState
```

There are no per-field wrapper hooks (`useSettings()`, `useCurrentPath()`, …) anymore — components select directly. The rare *derived* read that must return a fresh object lives in a small exported hook (e.g. `useExpansionCounts()` in `items.ts`) built on `useShallow` (below).

#### Non-reactive reads — `getState()` and getters (outside render)

In event handlers, async callbacks, or other actions — anywhere that is *not* a render — read via `getState()` or a slice's non-reactive getter (`getSettings()`, `getItem(path)`, `getAiConfig()`, `getIndexTreeRoot()`, `getItemEditContent(path)`, etc.). These return the current value without subscribing. Using `getState()` inside render would read a value without registering for updates, so the component would not re-render when it changes — use a selector there instead.

#### Selector identity and `useShallow`

Zustand compares the previous and next result of your selector with **`Object.is`** and re-renders only when they differ. Because every action replaces the slices it touches with brand-new objects (and leaves untouched slices at their existing reference), a selector that returns **a primitive or a value already stored in state** (e.g. `s => s.items`, `s => s.currentPath`) is safe and maximally efficient: the reference is stable while unchanged and differs precisely when it changed.

A selector that **allocates a fresh object/array on every call** — `s => ({ a: s.x, b: s.y })` or `s => s.items.filter(...)` — is never `Object.is`-equal to its last result and would re-render on every store change (and, returned from `useSyncExternalStore`'s snapshot, drive an infinite render loop). The fix is standard Zustand: wrap the selector in [`useShallow`](https://zustand.docs.pmnd.rs/hooks/use-shallow) from `zustand/react/shallow`, which compares the result *shallowly* (key-by-key / element-by-element) instead of by identity:

```ts
// items.ts — derives a fresh counts object, so it needs useShallow
export function useExpansionCounts(): ExpansionCounts {
  return useAS(useShallow(s => computeExpansionCounts(s.items, s.currentPath)));
}
```

A derived selector that returns a **primitive** needs no wrapping — `Object.is` on a boolean/number/string is already a value comparison. `items.ts` exports the pure helper `hasAnyCutItems(items)` for exactly this: components subscribe with `useAS(s => hasAnyCutItems(s.items))`.

### Writing state — actions

All writes go through **actions defined inside the store** by the slice creators. An action:

1. reads what it needs via the creator's `get()`,
2. builds new immutable copies of the slices it changes (`new Map(...)`, `{ ...existing, field }`, `[...arr]`),
3. calls `set({ ...the changed fields })`, which shallow-merges and notifies subscribers.

```ts
// settings.ts — inside createSettingsSlice(set, get)
setFontSize: (fontSize) => set({ settings: { ...get().settings, fontSize } }),
```

Callers have two equivalent entry points: components and imperative code alike normally call the slice's exported wrapper function (`setFontSize('large')` imported from the barrel), which delegates to `getState().setFontSize(...)`; code that already has a state snapshot can call the action on it directly. The wrappers keep the public API plain functions — easy to import anywhere and easy to mock in tests.

#### No-op guards

Many actions **early-return when nothing actually changes**. Zustand's `set` always creates a new top-level state object and notifies every subscriber (each then re-runs its selector), so the guard avoids that pointless sweep:

```ts
// view.ts — inside createViewSlice(set, get)
setCurrentView: (view) => {
  if (get().currentView === view) return;   // no-op guard
  set({ currentView: view });
},
```

The batch actions on the items Map (`clearAllSelections`, `expandAllItems`, `cutSelectedItems`, `deleteItems`, …) take this further: they build a candidate new Map but track a `hasChanges` flag and only `set` if at least one entry was actually modified. Follow this convention in new actions — it keeps the render graph quiet.

#### Batching multiple fields in one update

Because `set` takes a `Partial<StoreState>`, one action can atomically update several fields with a single notification. `navigateToBrowserPath`, for instance, sets `currentPath`, `currentView`, and optionally `pendingScrollToFile` in one `set` — so subscribers see a single consistent transition rather than a flurry of intermediate states. Likewise `setEnableThesaurus` patches `settings` and, when switching the thesaurus off, clears `thesaurusWord` in the same `set`. Prefer one `set` with several keys over several sequential `set` calls. (This atomicity is also why the app has exactly **one** store — splitting state across multiple Zustand stores would turn these single notifications into multi-store, inconsistent-window updates.)

### The items Map — a deeper look

`items` is the busiest piece of state, so it has its own idioms in `items.ts`:

- **Keyed by full path** in a `Map<string, ItemData>` for O(1) lookup, insertion, and deletion. `ItemData` (defined in `src/shared/types.ts`) carries both the file metadata (`path`, `name`, `isDirectory`, `modifiedTime`, `createdTime`) and all the transient UI flags (`isSelected`, `isCut`, `isExpanded`, `editing`, `editContent`, `renaming`, `reviewing`, cached `content` + `contentCachedAt`, parsed `tags` + `props`).
- **Per-item referential identity.** Every mutation clones the Map *and* replaces only the specific entry object(s) that changed (`newItems.set(path, { ...existing, isSelected: !existing.isSelected })`). Unchanged entries keep their exact object reference. This is what makes the per-item selector `useAS(s => s.items.get(path))` cheap: Zustand's `Object.is` check on the selector result means a component rendering one file re-renders only when *that* file's entry object changes — a change to a *different* file (a new Map, but the same entry reference for this path) does not disturb it. This per-item isolation is essential in a folder view that may render hundreds of entries.
- **Content caching & invalidation.** `mergeItem` (used by `upsertItem`/`upsertItems`) refreshes metadata on re-scan and *invalidates* cached content when the file's `modifiedTime` is newer than `contentCachedAt`. `isCacheValid(path)` and `setItemContent` manage this; note `content` is checked for `undefined` (never loaded) rather than falsiness, so an empty file still counts as cached.
- **Direct getters for imperative code.** `getItem`, `getEditingItem`, `getCutItems`, `getItemEditContent` read the Map without subscribing, for use in handlers and callbacks.
- **Renames preserve state.** `renameItem` moves the entry from `oldPath` to `newPath` in the Map (delete + set) while spreading the old flags/content forward, so a selected/expanded item stays selected/expanded through a rename instead of leaving a phantom entry.

### Non-reactive, module-level stores

Not everything belongs in the reactive store. **`scroll.ts`** deliberately keeps browser-view scroll positions in a plain module-level `Map<path, number>` (`browserPositions`) with `getBrowserScrollPosition` / `setBrowserScrollPosition`, *outside* the Zustand store. Scroll positions are written eagerly as the user scrolls but only read imperatively on folder change; routing them through the reactive store would either cause a torrent of re-renders or risk tearing if the snapshot were mutated without notifying listeners. Keeping them out of the reactive state makes "update without re-rendering" explicit and safe. Most other views retain scroll natively because `App.tsx` hides inactive views with `display:none` (they stay mounted, so the DOM keeps their `scrollTop`); the browser view is the exception because a single mounted instance is reused across folder navigation, which is why it needs this manual save/restore. All of the app's scroll handling is described in `scroll_management.md`.

### Persistence and the IPC boundary

The renderer store is in-memory and vanishes on reload. The **durable** subset of state is persisted by the main process. Understanding the split is essential.

#### Main process is the source of truth (`src/main/configMgr.ts`)

`configMgr.ts` owns the persistent `AppConfig` (browse folder, current subfolder, `settings`, AI configuration, recent folders, calendar view type, …). It reads the YAML config file (`config.yaml` in Electron's `userData` dir) exactly **once** at startup via `initConfig()`, then serves all reads from the in-memory `_config` object. Writes go through `updateConfig(partial)`, which shallow-merges the keys provided, treats `undefined` values as deletions, and enqueues an atomic, serialized, fsync'd flush to disk. Renderers reach it over IPC via `api.getConfig()` and `api.updateConfig(...)`. Crucially, `updateConfig` is **partial and per-key**: each call touches only the keys it carries, so concurrent writes to different keys never clobber each other, and there is deliberately no whole-config "replace" path exposed to the renderer.

#### Re-hydration at startup (`src/renderer/config.ts`)

`loadConfig()` runs once, early in `App.tsx`'s mount effect. It calls `api.getConfig()` and pushes the persisted values into the store via the normal actions: `setSettings({ ...defaultSettings, ...config.settings })` (merging over defaults so newly-added settings fields get sane values on old config files), `setCalendarViewType`, and `setAiConfig(...)` to seed the AI mirror. It also validates the saved browse folder and current subfolder and calls `setCurrentPath`. From that point on, the store drives the UI.

#### Persisting store changes back to config

Changes flow back to disk explicitly — the store does **not** auto-persist. Patterns you'll see:

- **Settings:** the Settings view mutates the store live (`setFontSize`, `setSortOrder`, `toggleBookmark`, …) for instant UI feedback, and persistence happens by calling `saveSettings()` from `src/renderer/config.ts` (which writes `getSettings()` via `api.updateConfig` and reports a failure through `setAppError`). Nothing threads a save-settings callback through props — every caller imports it.
- **Navigation:** an effect in `App.tsx` persists `curSubFolder` via `api.updateConfig(...)` whenever `currentPath`/`rootPath` change — as its own config key so nothing else is clobbered. `recentFolders` is not part of this: it is written only by `handleOpenFolder` (the File menu's **Open Folder** item).
- **AI config — the two-write mirror pattern.** The AI configuration is special: `src/store/aiConfig.ts` holds a renderer-reactive **mirror** (`aiConfig` in `AppState`) of what is authoritatively stored in `configMgr`. The mirror exists so long-lived consumers (the editor's AI Rewrite button, AISettingsView) can select `useAS(s => s.aiConfig)` and update *live* when the config changes elsewhere, instead of reading a one-time `api.getConfig()` snapshot that goes stale. To keep the two in sync, any code changing an AI field calls **`saveAiConfig(updates)`** in `renderer/config.ts` — the single sync point — which both persists via `api.updateConfig(updates)` **and** mirrors the change into the store via `setAiConfig(...)`. A shared `pickAiConfig` projection maps `AppConfig` keys onto the `AiConfigState` mirror shape, and is used by both `loadConfig` (seeding) and `saveAiConfig` (persisting), so the mirror has exactly one projection point. Never call `api.updateConfig` directly for an AI key — that would update disk but leave the live mirror stale.

#### Session-only (never persisted) state

Plenty of `AppState` is intentionally ephemeral and resets on restart: the `items` Map, search results, `visibleTabs` (tab visibility is session-only by design — see `showTab`/`hideTab`), pending scroll/edit signals, `folderAnalysis`/`folderGraph`, the index tree, calendar events, and all transient UI flags. Only the fields explicitly written through `api.updateConfig` survive a restart.

### The store's relationship to the wider app

State flows into the store from several directions, all landing on the same actions:

- **IPC results.** After `api.getDirectoryContents(path)` etc., the renderer calls `upsertItems(...)` to fold the results into the store.
- **Native menu events.** Native menu clicks are sent from `main.ts` via `webContents.send`, exposed by `preload.ts` as `onEventRequested`-style listeners, registered in `App.tsx`, and handled by calling store actions (cut/paste/select-all → `cutSelectedItems`, etc.). See the "Menu → IPC → Renderer Event" pattern in `AGENTS.md`.
- **User interaction** in components, via the same actions.

The reactive path out of the store is uniform: `useAS(selector)` → Zustand's subscription → re-render when the selected value changes.

### Adding a new piece of state — checklist

To add a new field to the global store:

1. **Add the field to `AppState`** in `src/shared/types.ts` (and give it an initial value in `initialState` in `core.ts`). If it's a new settings/config field, add it to `AppSettings`/`AppConfig` and to `defaultSettings`/the config schema instead.
2. **Pick or create the right slice** under `src/store/`. Group it with related state; only make a new slice for a genuinely new concern. (A new slice needs a `createXxxSlice` creator composed into `create()` in `core.ts` and its action interface added to `StoreState` — copy the shape of `thesaurus.ts`.)
3. **Write the action** inside the slice creator: add its signature to the slice's action interface, build new immutable copies of what it changes, and call `set`. Add a no-op guard if the value can be set to its current value. Batch related fields into one `set`. Export a thin wrapper function that delegates to `getState().yourAction(...)` so imperative code and tests keep a plain-function API.
4. **Read it with a direct selector** — `useAS(s => s.yourField)` — no wrapper hook needed. Add a non-reactive `getYourField()` getter (a free function reading `getState()`) if imperative code needs it. For a *derived* value that returns a fresh object/array, export a small hook that wraps the selector in `useShallow` (see `useExpansionCounts`); a derived primitive needs no wrapping.
5. **Confirm it flows through the `index.ts` barrel** (it already does `export * from './yourSlice'`; a brand-new slice file needs its `export *` line added).
6. **If it must persist:** add the key to `AppConfig` and the config schema, seed it in `loadConfig()`, and write it back with `api.updateConfig({ yourKey })` at the appropriate moment (or, for AI keys, through `saveAiConfig`). If it's a live-updating mirror of main-process config, follow the `aiConfig` mirror pattern.

### Rules of thumb (the short list)

- **Read in render → `useAS(selector)`. Read outside render → `getState()`/getter.**
- **Write → an action inside the store** (via its exported wrapper). Never mutate nested state in place.
- **Every change allocates a new object/Map/Set/array** for the slice it touches; leave untouched slices at their existing reference.
- **Selectors return primitives or stored references by default** — a selector that builds a fresh object/array must be wrapped in `useShallow`.
- **Guard no-ops** so you don't notify every subscriber for nothing.
- **One store.** Don't create additional Zustand stores — multi-field patches must stay atomic.
- **Import from the `src/store` barrel**, not individual slice files.
- **Persistence is explicit**, lives in the main process (`configMgr`), and is re-hydrated by `loadConfig()`; the store itself never writes to disk.
- **Per-row components select primitives.** A row selects its own flags (`useAS(s => s.highlightItem === path)`, `useAS(s => s.settings.fontSize)`), never a whole object such as `s.settings` or `s.items` that it then compares against its key, so a change to another row, or to an unrelated setting, doesn't re-render it.
- **Call global actions directly; don't prop-drill them.** `setAppError`, `saveSettings`, `requestDirectoryRefresh` and the other store actions are importable anywhere, so they are never passed down as `onSetError`/`onSaveSettings`/`onRefreshDirectory` props.
- **User-initiated async work reports failure** through `runOp` or `setAppError` — never silently (see [Reporting async failures](#reporting-async-failures) below).
- **`memo()` only under the rule** in [When `memo()` is (and isn't) warranted](#when-memo-is-and-isnt-warranted): per-row components in large `.map()` lists or expensive render bodies, with every prop stable, and a comment saying why.
- **Use `useEffectEvent` for "latest callback" handlers**, not a ref that mirrors a prop (see escape pattern 4 under [The exhaustive-deps escape patterns](#the-exhaustive-deps-escape-patterns)).

### Reporting async failures

**Every user-initiated async operation reports failure through `setAppError`** (the app-wide error dialog rendered by `App.tsx`). Log-only is for background work the user didn't ask for. A silent failure is worse than a noisy one here: a save that fails with no message leaves the user believing their edit was kept.

- **Fire-and-forget handlers** (button clicks, menu items, drag-and-drop, `() => void` entry props) wrap their async body in `runOp(op, 'Failed to X: ')` from `src/renderer/runOp.ts`. It reports a thrown/rejected error with the IPC wrapper stripped (`ipcErrorMessage`). Its optional third argument routes the message elsewhere when the error belongs in a view-local display (e.g. BrowseView's replace-result message). Being a plain module-level function, it keeps try/catch out of components, which the React Compiler requires.
- **IPC calls that report failure in their result** (`ok: false`, `success: false`, `{ error }`, a bare `false`) don't throw, so `runOp` can't see them. Check the result and call `setAppError` yourself, naming the item (`Could not save "notes.md": …`).
- **Module-level write helpers** (e.g. `writeFileAndExitEditMode`, `performRename`, `performDelete`) call `setAppError` on both paths themselves and never reject.
- **Component-local `AlertDialog`s** are only for errors that need component context, such as AI streaming (`aiErrorMessage`), or for input validation (`TagsPicker`).

### Local AI Model Inference Troubleshooting

Local inference runs against a `llama-server` that **you** start and manage yourself, outside of MkBrowser. The app has no control over that process — it only sends requests to the **Base URL** of the active model (an OpenAI-compatible model defined on the AI Models tab). If you happen to be running on extremely limited hardware these are the two settings you can change to turn off some advanced reasoning and agent of capabilities, to run just a minimalist chatbot:

1) In `deepAgents.ts` set `USE_DEEP_AGENTS` variable to false. There's currently no way to alter this without an app rebuild.
2) Launch `llama-server` with `--reasoning off`, which makes the model run without reasoniong and so it's tryign to do less and can therefore complete inference in a shorter amount of time with less GPU/CPU power.

## AI Interaction Logging

Every LLM round-trip is mirrored to disk as a pair of Markdown files, so that when an AI feature misbehaves there is something to inspect afterwards. The debug `console.log` lines from `createDebugLog` (`src/main/ai/aiLog.ts`) never include prompt or response bodies; this does.

**Location:** `~/.config/mk-browser/logs/ai` on Linux — Electron's `app.getPath('logs')` plus an `ai` subfolder, resolved lazily in `logDir()`. It sits beside the `config.yaml` and `ai-usage.json` this app already writes under `userData`, and stays correct on macOS/Windows. The **Browse Logs** button at the bottom of AI Settings opens it in the OS file manager (`open-ai-logs-folder` in `main.ts`).

**Filenames** are `YYYY-MM-DD--HH-MM-SS-mmm-<kind>.md`, in local time:

```
2026-08-02--14-30-05-123-prompt.md     the fully-assembled prompt
2026-08-02--14-30-05-123-response.md   the model's reply  (or -error.md on failure)
```

Both files of a pair carry the round-trip's **start** timestamp, so a sorted listing reads chronologically and keeps each pair adjacent. Two round-trips that begin in the same millisecond (Deep Agents runs sub-agents concurrently) are separated by handing out a strictly increasing millisecond; files are additionally written with the `wx` flag and the stamp bumped on `EEXIST`, so an existing log is never clobbered.

**One pair per round-trip, not per user request.** In agentic mode the model loops through the ToolNode, and each iteration is logged separately — pair N+1's prompt contains the tool result produced during pair N. This is deliberate: it shows exactly what the model saw each time it was asked. A tool-heavy request can easily produce five or ten pairs, and there is **no retention policy** — the folder grows forever by design.

### How it hooks into LangChain

`src/main/ai/aiFileLog.ts` is a plain `BaseCallbackHandler` — LangChain's own open-source callback layer, the same extension point LangSmith is built on. We use that layer directly and deliberately do **not** enable LangSmith: nothing sets `LANGCHAIN_TRACING_V2` / `LANGCHAIN_API_KEY` / `LANGSMITH_*`, and LangChain only attaches its `LangChainTracer` when those env vars are present, so no data leaves the machine. There is no `langsmith` package and no new dependency of any kind (`@langchain/core` was already in `dependencies`).

The handler is attached as a **constructor callback** in `createChatModel()` (`src/main/ai/aiModel.ts`) — one `callbacks: aiFileLogCallbacks` argument on each of the four provider constructors is the *entire* wiring. Constructor callbacks apply to every invocation of that model and survive both `.bindTools()` (which returns a `RunnableBinding` around the same instance) and being handed to `createDeepAgent({ model })`. Since all four invocation paths — `invokeAI` / `streamAI` (`langGraph.ts`) and `invokeDeepAgent` / `streamDeepAgent` (`deepAgent.ts`) — build their model there, this covers all of them, including the two that pass no `RunnableConfig` at all. **Add a fifth AI path and it is logged automatically**, provided it gets its model from `createChatModel()`.

Three callbacks do the work:

| Callback | Writes | Notes |
|---|---|---|
| `handleChatModelStart` | `-prompt.md` | Fires with the message array as the provider is about to receive it — system prompt, history, tool results, current human message. This is the real final prompt, not a reconstruction. |
| `handleLLMEnd` | `-response.md` | Fires once per round-trip. For **streaming** calls LangChain aggregates the chunks before calling it, so streaming and non-streaming need no special handling. |
| `handleLLMError` | `-error.md` | A failed call still leaves its prompt on disk next to the error. |

`runId` pairs a start with its end; a `Map<runId, RunState>` carries the shared timestamp across, pruned after 10 minutes so a dropped end event can't leak.

### Things to preserve if you touch it

- **Logging must never break or slow an AI call.** Every handler body is wrapped in try/catch that reports via `logger` and swallows; writes go through a serial queue (`enqueueLogWrite`, mirroring the one in `usageTracker.ts`) and the handler sets `awaitHandlers = false` so LangChain doesn't block the model on our disk I/O.
- **Base64 image payloads are replaced with a `[image: image/png, 148231 bytes base64 omitted]` placeholder.** One screenshot is megabytes of base64 that would bury the actual prompt.
- **We render messages by hand rather than using `getBufferString`** from `@langchain/core/messages` — that helper flattens content and drops tool calls entirely, and tool calls are the most useful thing in the file when debugging an agentic loop.
- **To turn it off:** flip `const AI_FILE_LOG = false` at the top of `aiFileLog.ts` and rebuild, matching the `DEBUG` flag style used in `aiLog.ts`, `deepAgent.ts`, and `tools.ts`.

## Views Never Unmount

`App.tsx` mounts each view on its first visit and then keeps it in the DOM, hiding inactive tabs with `display: none`. This keeps each view's scroll position, open editors (CodeMirror undo history, cursor, and spell checker), and FolderGraphView's d3 simulation and zoom across tab switches, with no save/restore code.

The contract that follows from this:

- **A hidden view is fully live.** It re-renders when the store slices it selects change, and its effects keep running.
- **Gate visible-only work on `useIsActiveView(view)`** (from the store barrel), and list the result in the effect's deps. Visible-only work means fetches, DOM measuring or scrolling, and pending-intent consumers. Listing it as a dep also re-runs the effect when the tab is shown, which replaces a "fetch on mount" that would otherwise go stale. Current users are AISettingsView's usage fetch, `usePendingItemScroll`, and `usePendingBrowseIntents`.
- **Don't write `currentView !== 'x'` by hand.** Use the hook, so every guard reads the same way and only re-renders when its own view's visibility flips.
- **Background work that must run no matter which tab is showing** (IPC listeners, the calendar watcher) belongs in `App`, not in a view.
- **Exception:** in single-file mode, `BrowseView` really is swapped out for `BrowseFile`, so it does remount. `usePendingBrowseIntents` handles that case.

### Why not React's `<Activity>`

React 19.2's `<Activity mode="hidden">` looks like a drop-in replacement for the `display` toggle, and it was considered (CODE_REVIEW 5.6). It was rejected because Activity keeps the DOM and state of hidden children but **runs their effect cleanups on hide and re-runs the effects on show**. That breaks this app in two ways:

1. **Effects that own imperative state get torn down on every tab switch.** CodeMirror's `EditorView` is built in a mount effect whose cleanup calls `view.destroy()`, so hiding a tab mid-edit would lose undo history, cursor, and the spell checker, and would rebuild from the first-render `mountConfigRef` snapshot. FolderGraphView's d3 simulation and zoom would re-lay out each time. The Browse view, which is where most of the guards live, is exactly the one hosting editors.
2. **Effects that must keep running while hidden stop silently.** There is no error, only missing behaviour.

The payoff is also small. Hidden views only re-render when a slice they select changes, and few such writes happen while the user is on another tab. Revisit this only if profiling shows hidden views costing real time, and start with views that host no editor or imperative library (Settings, AI Settings).

## Drop-downs: Use `ComboBox`

Every ordinary drop-down is `src/components/ComboBox.tsx`. Pass it `value`, `options` (`{ value, label }[]`), and `onChange`, plus `compact` when it sits in a row of compact inputs. Don't write a raw `<select>` with its own classes.

- **It is a native `<select>`.** Keyboard use, type-ahead, accessibility, and drawing the list above dialogs all come from the browser. Playwright's `selectOption()` and `toHaveValue()` work on it, and a test can also click it open and click an option.
- **The look is the `combo-box` class in `src/index.css`.** It uses `appearance: base-select`, which lets CSS style the open list too.
- **Give it a width.** With `base-select` the closed box is only as wide as the selected label, so without a width class (`w-36`, `flex-1`) it changes size when the selection changes.

Two drop-downs keep their own `<select>` on purpose: `EditableSelectCell` (a borderless table cell with its own Tab handling) and `PopupMenuComboBox` (it relies on the OS-drawn list, see `popup_menus.md`).

There is no type-your-own-value combobox. The old `EditableCombobox` was removed because every caller only selected from its list.

## React Compiler

On July 3, 2026 this codebase migrated to the **React Compiler** and removed **every `useCallback` and `useMemo`** from the renderer. The compiler (`babel-plugin-react-compiler`, wired into `vite.renderer.config.mts` — renderer only; main/preload have no React) analyzes each component and hook at build time and inserts memoization automatically, more thoroughly than hand-written `useCallback`/`useMemo` ever did: it memoizes intermediate values, JSX subtrees, and callbacks alike, keyed on precise dependency analysis rather than hand-maintained dep arrays.

### The coding standard (the short list)

- **Never add `useCallback` or `useMemo`.** The compiler provides memoization; manual memoization is dead code at best and a compiler-confuser at worst. `grep -rn "useCallback\|useMemo" src` should stay empty.
- **Never add an `eslint-disable` for any `react-hooks/*` rule.** A suppression makes the *build* compiler skip the entire component (see "bailouts" below), and this is the one bailout cause our lint guard structurally cannot detect. Restructure the code so the rule passes honestly instead (patterns below).
- **Put compiler-unsupported constructs in module-level helper functions.** The compiler only compiles components and hooks — a plain module-level function can freely use `try/finally`, `this`, mutation of module globals, etc. This is the universal escape hatch and the fix for almost every bailout.
- **Write new components/hooks normally otherwise.** No special annotations, no wrapper patterns — just follow the rules of React (don't read/write refs during render, don't mutate props/state) and the compiler handles the rest.
- **`memo()` is the exception, not the default.** Use it only under the rule in the next section.

### When `memo()` is (and isn't) warranted

The compiler removes most, but not all, reasons for `memo()`. Where it does and doesn't help:

- **Outside loops, the compiler already skips unchanged children.** It caches each JSX element a component creates, keyed on that element's props. When the parent re-renders but a child's props haven't changed, the parent hands React the *same element object* as last time, and React skips re-rendering that child. No `memo()` is needed.
- **Inside a `.map()` callback, it does not.** The compiler memoizes the `.map()` call as a whole: it re-runs only when one of its inputs changes, such as the list array or a handler the callback closes over. It does not memoize each iteration. Once the map re-runs, every row element is new, so every row component re-renders, including rows whose props are all equal. `memo()` on the row component is what lets those unchanged rows skip.
- **`memo()` can't help when a prop is genuinely new.** A closure built inside the `.map()` callback (`() => handleMove(entry.name)`), an inline object or array literal, and a handler that closes over a frequently replaced store value (the whole `s.items` Map, the whole `s.settings` object) each get a new identity on every run. The shallow compare then fails every time, and `memo()` is pure overhead.

**The rule.** `memo()` is allowed only on:

1. components rendered once per row inside a potentially large `.map()` list, or
2. components with an expensive render body (for example `MarkdownView`, which runs the full remark/rehype/KaTeX pipeline),

and in both cases **only when every prop at every call site is stable**. A stable prop is a primitive, a reference stored in the store, or a callback the parent's compiled code memoizes on stable inputs. Don't add `memo()` anywhere else, because the compiler already covers those cases. Every `memo()` needs a comment explaining why its props are stable (see the bottom of `MarkdownView.tsx`). Without it, a later change can add an unstable prop and quietly make the `memo()` useless.

**Fix prop stability first.** Before adding `memo()` to a row component:

- extract the row into its own module-level component, so the compiler memoizes its internals;
- have the row select its own per-row values as primitives (`useAS(s => s.highlightItem === path)`), not global objects it compares against its key;
- build per-row handlers inside the row from stable inputs, rather than receiving new closures created in the parent's `.map()`;
- in handlers, read store values at call time with `getState()` instead of closing over a subscribed `s.items`/`s.settings`.

**Current state.** The codebase has these `memo()`s:

- `MarkdownView` (rule 2).
- `BrowseEntryRow`, one per row of BrowseView's folder listing (rule 1).
- `TreeFileRow` in `IndexTreeView.tsx`, one per visible tree row (rule 1).

Each row component builds its own per-row handlers from stable props and selects its own per-row flags from the store (`useAS(s => s.highlightItem === node.path)`, whether its owner file is expanded, and so on). They are the model to copy for any new list.

The entry components themselves (`MarkdownEntry`, `FolderEntry`, `ImageEntry`, …) are deliberately **not** memoized. In the listing, the memoized `BrowseEntryRow` already stops them re-rendering when nothing changed, because the row's compiled body reuses the entry element while its props are unchanged. Everywhere else they appear, they are single instances or in small lists that rarely re-render. Wrapping them in `memo()` would add a props comparison without skipping any extra renders.

### What a "bailout" is and why we care

The compiler compiles **per component/hook** (each function is a separate unit). When it encounters something it can't handle *anywhere* inside a unit — including deep inside a nested callback — it **bails out**: it silently skips that unit and emits the original code unchanged. Nothing fails; the app still works. But because this codebase has **no manual memoization left**, a bailed-out component is *fully de-memoized*: every render creates new function identities, `memo()` children stop skipping renders, and effects with function deps re-fire on every render. So here, a bailout is a real performance regression that would otherwise be invisible — which is why we run two layers of guards (below).

### Known bailout causes and their fixes

| Cause | Fix |
|---|---|
| `try { } finally { }` (or `try` without `catch`) anywhere in the unit | Convert async work to a promise chain — `.then().catch().finally()` (e.g. `setBusy(true); void op().catch(...).finally(() => setBusy(false))`) — or extract the try/finally into a module-level helper function. |
| Conditionals / logical ops / optional chaining (`?:`, `\|\|`, `&&`, `?.`) inside a `try` or `catch` block | Hoist the value expressions out of the try, or extract the whole block to a module-level helper (e.g. an `errorMessage(err)` helper for the classic `err instanceof Error ? err.message : '...'` pattern in a catch). |
| Writing a ref during render (`someRef.current = value` in the component body) | If the ref only mirrors a callback prop so a long-lived handler can call the latest one, replace it with `useEffectEvent` (escape pattern 4 below). For other mutable values, move the sync into a no-deps `useEffect` declared before the other effects. |
| Mutating a module-level variable (e.g. `++idCounter`) | Wrap the mutation in a module-level function (`nextMermaidId()` in `MermaidDiagram.tsx`). |
| `this` expressions (e.g. a d3 `.each(function () { this.getBBox() })` callback) | Extract the callback to a module-level function with a typed `this` parameter (`measureLabelFootprint` in `FolderGraphView.tsx`). |
| `eslint-disable` of any `react-hooks` rule | Remove the suppression and restructure so the rule passes (patterns below). |

### The exhaustive-deps escape patterns

Removing a suppression usually means confronting `react-hooks/exhaustive-deps` honestly. The recurring situations and their proven fixes:

1. **Function only used by one effect** → move the function *inside* the effect and depend on its real inputs.
2. **Function used by an effect + other call sites** → give the effect its own local copy built on stable primitives (state setters, refs), or move the load logic into the effect keyed on a `refreshTick` state that other callers bump.
3. **Mount-time configuration** (props intentionally read once, when an effect builds a long-lived object like a CodeMirror `EditorView`) → snapshot them into a ref at first render and read the snapshot inside the effect. Refs are exempt from dep arrays, so `[]` passes honestly:

   ```ts
   // Captured once; the mount effect intentionally uses first-render values.
   const mountConfigRef = useRef({ value, language, autoFocus /* … */ });

   useEffect(() => {
     const cfg = mountConfigRef.current;
     // build the long-lived object from cfg.*
   }, []);   // honest: only refs and module-level helpers are referenced
   ```

   See `CodeMirrorEditor.tsx` for the full pattern. Props that *do* change during the object's lifetime get their own small sync effects instead.
4. **"Latest callback"** (handlers inside a once-created object must call current props) → wrap the call in `useEffectEvent` (React 19.2) instead of mirroring the prop into a ref. An effect event always sees the latest props, is never a dependency, and React swaps it in during commit — so, unlike a ref synced in a passive effect, there's no window where a handler can reach the previous render's callback. The compiler and the `react-hooks` lint rules both understand it.

   ```ts
   const saveEvent = useEffectEvent((): boolean => {
     if (!onSave) return false;
     onSave();
     return true;
   });

   useEffect(() => {
     const view = new EditorView({ /* keymap: { key: 'Ctrl-s', run: () => saveEvent() } */ });
     return () => view.destroy();
   }, []);   // effect events are never listed
   ```

   Effect events may only be **called** from effects (including cleanups) and from the handlers, listeners and timers those effects create. Never call one during render or from a plain JSX event handler, and never pass one as a prop — a handler created in render already closes over the current props, so it can use them directly. Keep refs only for genuinely mutable, non-callback state (e.g. `reviewingRef`, `onChangeDebounceRef`, `FolderGraphView`'s `highlightRef`). See `CodeMirrorEditor.tsx` and `PopupMenu.tsx`.

One companion gotcha: **`react-hooks/set-state-in-effect`** flags *synchronous* `setState` in an effect body. When an effect kicks off async loading, keep the pre-await `setLoading(true)` inside the async function (module-level helper or async IIFE), not directly in the effect body.

### Guard layer 1 — ESLint

`eslint.config.mjs` enables the full `eslint-plugin-react-hooks` v7 compiler-powered rule set as **errors** for `src/**` (scoped there because the typed rules need a TypeScript program, supplied by `parserOptions.projectService`). Beyond the recommended set (`rules-of-hooks`, `exhaustive-deps`, `refs`, `purity`, `set-state-in-effect`, `immutability`, …), two non-default rules act as bailout guards:

- **`react-hooks/todo`** — flags constructs the compiler doesn't support *yet* (try/finally, `this`, global mutation, …). This is the rule that makes an innocent-looking `try/finally` fail lint instead of silently de-memoizing a component.
- **`react-hooks/syntax`** — flags invalid JS the compiler rejects outright.

Lint gives fast, in-editor feedback — but it is **advisory, not authoritative**, for two structural reasons:

1. **Version skew.** The lint plugin bundles its *own* compiler snapshot, released independently of the `babel-plugin-react-compiler` version the build uses. They will essentially never be the same version, in either direction. (Concrete example from the migration: the newer lint compiler accepts conditionals inside try/catch, which the build's 1.0.0 still bails on — lint stayed green while the build silently de-memoized `FolderEntry`.)
2. **Suppressions are invisible to lint.** In lint mode the compiler deliberately ignores `eslint-disable` comments (verified in the plugin source — `react-hooks/rule-suppression` never fires on them), so a suppression-caused bailout can never fail lint. Mitigation: a suppression requires a literal disable comment in the diff, so it can't slip in silently — treat any new `eslint-disable react-hooks/*` in review as a defect.

### Guard layer 2 — `compiler-coverage.mjs` (the source of truth)

The repo-root script **`compiler-coverage.mjs`** runs the *exact* compiler version the renderer build uses over the sources and reports, per component/hook, what compiled and what bailed (and why). It closes both lint gaps above, and it is a **permanent fixture**, not a workaround — no lint configuration can replicate "run the actual build plugin."

- `node compiler-coverage.mjs` — **gate mode**: scans every non-`.d.ts` file under `src/`, prints only problems plus a summary, exits 1 on any bailout (~3 s for the whole tree). Runs as the `prePackage` Forge hook in `forge.config.ts` (with `bundle-fingerprint.mjs` as the `postPackage` hook), so every `npm run package` / `npm run make` is gated and aborts on failure — no packaging path can skip it.
- `node compiler-coverage.mjs <files...>` — **verbose mode**: per-function report including `OK` lines. Use this while working on a specific file.

**Workflow when a bailout appears** (locally or in the build): read the `BAIL` reason, apply the matching fix from the table above (usually: extract to a module-level helper), then re-run the script on the file until every unit reports `OK`. Verify with `npm run lint` and `npx vitest run`.

**Workflow when upgrading the compiler**: check `npm view babel-plugin-react-compiler dist-tags`, upgrade, and re-run the gate — version changes are exactly when new bailouts (or newly-compiling code) appear. Note from the migration: as of 2026-07 even the experimental compiler builds do **not** support try/finally, and the experimental compiler is *stricter* about leftover manual memoization — another reason the "no `useCallback`/`useMemo` at all" end state is the right one.

## The CodeMirror Editor — Bidirectional Store Mirroring

The editor (`src/components/editor/CodeMirrorEditor.tsx`) is the most critical single component in the application, and it contains synchronization code that looks unusual on first read: a debounced `onChange` with explicit *flush* and *cancel* operations, an "echo guard," a suppress flag around external document replacements, and consumers that deliberately re-read the store inside their event handlers instead of using the values their render closed over. None of that is scar tissue or over-engineering. It is the standard, complete price of one specific architectural combination — **an uncontrolled editor whose document is mirrored bidirectionally into the Zustand store, with the store copy debounced** — and that combination is in turn what the editor's advanced feature set requires: the tags panel, calendar front-matter editing, AI rewrite/review, the props toggle, and unsaved edits that survive rename and navigation all read from or write to the same buffer the user is typing into. Nor is the approach idiosyncratic to this codebase: every sufficiently feature-rich React integration of CodeMirror ships the same machinery. `@uiw/react-codemirror` (the dominant CodeMirror 6 wrapper), CodeSandbox's Sandpack editor (`@codesandbox/sandpack-react`), and the long-standing CodeMirror 5-era `react-codemirror2` all maintain exactly this kind of `value`/`onChange` mirror internally, with the same suppress-the-echo and diff-before-replace logic. Each piece of ours exists for a reason this section pins down — read it before touching the editor's sync code, adding a new way to save/exit editing, or adding any new consumer of the edit buffer.

### Why our editor integration is unusual

CodeMirror 6 is deliberately an **uncontrolled** component: the `EditorView` owns the document, and its author explicitly documents that it cannot work as a React-style controlled component (there is no way to synchronously veto/replace the doc on every keystroke the way React does with `<textarea value={...}>`). The *typical* CodeMirror app therefore keeps exactly one source of truth — the view — and reads `view.state.doc.toString()` at the moment it needs the text (e.g. at save time). Those apps have zero sync code and zero sync bugs, because there is nothing to synchronize.

We can't use that pattern, because in MkBrowser the text being edited is **shared, multi-writer application state**, not editor-private state. So we mirror the document into the store (`ItemData.editContent`), and the mirror is **bidirectional**: the editor pushes keystrokes up via `onChange`, and other components push content down via the `value` prop. Two sources of truth means a synchronization protocol between them — that protocol is what this section documents. (The wrappers named in the introduction contain exactly this machinery internally — suppress flags, doc-diffing sync effects — and their issue trackers show exactly this class of bug. We implement it in-house, visibly, because we also need the debounce and the multi-writer semantics below.)

### The shared edit buffer and its writers

`ItemData.editContent` (set via `setItemEditContent`, cleared by `setItemEditing(path, false)`) is the live edit buffer for a file. The editor is only one of its writers/readers:

| Actor | Direction | What it does |
|---|---|---|
| `CodeMirrorEditor` | writes (via `onChange`) / receives (via `value`) | The keystrokes themselves. |
| `useEditMode` | reads / seeds | Seeds the buffer on edit entry (with the external-modification mtime check), and **saves the buffer to disk** — the save path reads `editContent`, not the editor. |
| `TagsPicker` | writes | Toggles hashtags directly in the buffer text. |
| Calendar dialog | writes | Writes `due`/rrule front matter into the buffer during an edit. |
| AI rewrite review (`CodeMirrorEditor` review mode) | writes | On review completion (`onReviewComplete`), replaces the buffer with the accepted rewritten text. While a review is active the editor doc intentionally diverges from the buffer (it holds the proposed text) and both `onChange` and `value` syncs are suspended. |
| `handleToggleShowProps` (`MarkdownEntry`) | writes | Prepends an empty `---` front-matter block when enabling the props panel. |
| `renameItem` (store) | migrates | Moves unsaved edits to the new path on rename, so an in-progress edit survives a rename. |

This is why "just read the doc from the view at save time" is not available to us: the store must remain the source of truth so that all of these writers compose, and so unsaved edits survive things (rename, entry unmount/remount on navigation) that outlive any one `EditorView` instance.

### The mirror: value down, onChange up

The wiring is the semi-controlled pattern:

- **Down (store → editor):** the `value` prop is `edit.editContent`. A sync effect in `CodeMirrorEditor` compares the incoming `value` to the live doc and, when they differ *for a genuine external reason*, dispatches a full-document replacement. `suppressOnChangeRef` is set around that dispatch so the replacement doesn't echo back out through `onChange` as if the user had typed it.
- **Up (editor → store):** an `updateListener` reports `docChanged` transactions and delivers `doc.toString()` to `onChange` (= `setItemEditContent`), **debounced**.

The view itself is built exactly once per mount from a `mountConfigRef` snapshot (see the React Compiler section's "mount-time configuration" pattern) — rebuilding it on prop changes would discard undo history, cursor, scroll position, and the async-loaded spell checker. Everything that changes during an editor's life flows through the small per-prop sync effects, of which the `value` sync is the interesting one.

### The onChange debounce — and the flush obligation it creates

`onChange` is debounced by `ONCHANGE_DEBOUNCE_MS` (50 ms). This is a deliberate performance trade, not an accident: an undebounced `onChange` pays, **per keystroke**, a full `doc.toString()` on a potentially large document, a clone of the store's items `Map`, and a notify of every store subscriber — and bursts (speech-to-text, held keys) multiply that. The debounce collapses a burst into one store update with no perceptible lag.

But a debounce creates a window in which **the store lags the editor** (`pendingDoc` holds text the store hasn't seen). Any consumer that reads the store during that window reads stale text — and the save path reads the store. A debounce without flush semantics at its read/teardown boundaries is not a lighter debounce, it is an *incomplete* one (this is exactly why lodash's `debounce` ships a `.flush()` method). The editor therefore maintains one `OnChangeDebounceState` object (`{ timer, pendingDoc, lastDelivered }`) and two module-level helpers:

- **`flushPendingOnChange`** — synchronously deliver the pending doc through `onChange` now (and record it in `lastDelivered`).
- **`cancelPendingOnChange`** — discard the pending doc without delivering it.

The invariant, in one sentence: **pending keystrokes are flushed at every boundary where someone is about to read the store or the editor is going away, and cancelled only when their content is deliberately superseded or discarded.** A dropped-but-not-cancelled pending doc is a lost-keystrokes bug; a delivered-but-superseded one is a stale-overwrite bug. Every boundary must consciously pick one.

### The flush/cancel boundaries

| Boundary | Action | Why |
|---|---|---|
| **Ctrl-S keybinding** (before `onSave`) | flush | The save reads `editContent` from the store; without the flush, keystrokes from the final 50 ms are silently missing from the file written to disk. |
| **Escape keybinding** (before `onEscape`) | flush | The parents' Escape handlers cancel the edit only if the buffer is *unmodified*. If pending keystrokes aren't flushed first, the check can wrongly conclude "unmodified" and cancel — destroying the keystrokes. |
| **Editor `blur`** (DOM event handler) | flush | This is what covers every *button*: clicking Save / Cancel / Ask-AI / Rewrite blurs the editor on mousedown, **before** the button's click handler runs, so the store is guaranteed current by the time any outside handler reads it. Buttons never pass through the Ctrl-S keybinding — without the blur flush they'd all read stale text. |
| **Mount-effect cleanup** (unmount) | flush | Deliver, never drop: an unmount mid-edit (e.g. navigation away while editing) keeps the final keystrokes in the store's edit buffer, which survives for the next edit session. A bare `clearTimeout` here silently destroys them. |
| **Ctrl-Q keybinding** (before `onForceCancel`) | **cancel** | Force-cancel is an intentional discard of the whole edit. If the pending doc were flushed (or left to be flushed by the unmount cleanup), the abandoned keystrokes would be written back into the store *after* edit mode ended, resurrecting discarded state. |
| **External `value` sync** (the sync effect, on a genuine external change) | **cancel** | The external content (AI rewrite, external-modification re-read, tags/calendar/props write) supersedes whatever was mid-debounce. If the pending timer were left alive, it would fire ~50 ms later and overwrite the fresh external value in the store with pre-sync text — which would then round-trip back into the editor, undoing the external change. |

Note the pleasant property of this table: the "cancel" rows are exactly the *intentional-discard/supersede* semantics, and every other exit is a flush. When adding any new way to leave edit mode, consume the buffer, or push content into the editor, place it in this table first.

### The echo guard (`lastDelivered`)

The sync effect has one more subtlety. When the editor's own debounced `onChange` lands in the store, the store re-renders the entry and the same text comes back down as the `value` prop — an **echo**. Normally the effect sees `value === doc` and does nothing. But React renders asynchronously (its scheduler runs in separate tasks), so a keystroke can land *between* the `onChange` delivery and the effect running with that commit's `value`. At that moment the doc is legitimately **ahead of** the store, not out of sync with it — and a naive "value differs from doc → replace doc" would revert live typing (and, combined with the cancel-on-external-sync rule above, would convert what used to be a transient self-healing glitch into permanent keystroke loss).

`lastDelivered` — the last text handed to `onChange`, or adopted from an external sync — is how the effect tells the two situations apart:

```
value === doc                                → in sync, do nothing
value === lastDelivered && pendingDoc !== null → our own echo while newer keystrokes are
                                               pending; editor is ahead — skip, the pending
                                               flush will reconcile the store shortly
otherwise                                    → genuine external change — cancel pending,
                                               record lastDelivered = value, replace the doc
                                               (with suppressOnChange set)
```

Note that the echo problem is a property of **bidirectional mirroring itself**, not of the debounce — even with instant `onChange` delivery, a keystroke arriving between a store update and the corresponding effect run would put the doc ahead of the committed `value`. Removing the debounce would not remove the need for this guard.

### Stale render closures — consumers read the buffer at call time

Flushing is only half the fix, and this half is easy to re-break when writing new consumers. An event handler created during render **closes over that render's values**. `useEditMode.handleSave` created in render *N* captured render *N*'s `editContent`; when Ctrl-S flushes the pending doc and then invokes `onSave` synchronously, the store is current but **no re-render has happened yet** — the closure the save runs with still holds the pre-flush text. The flush, alone, changes nothing about what gets saved.

Therefore every consumer that acts durably on the edit buffer from an event handler **re-reads the store at call time**:

```ts
const latest = useAS.getState().items.get(path)?.editContent ?? editContent;
```

The `?? editContent` closure fallback is deliberate: if the buffer was already cleared by a concurrent edit-mode exit, falling back to the render's value preserves the old behavior instead of, say, writing an empty string to disk. Current call sites of this pattern:

- `useEditMode.handleSave` — the actual file write (the one that matters most);
- `handleEscape` in both `MarkdownEntry` and `TextEntry` — the "unmodified?" comparison;
- `onAskAI` in `MarkdownEntry` — the prompt content sent to the AI after the save;
- `useAiRewrite.aiRewrite` — the content sent for rewriting (which must also describe the same text as the live selection offsets read from the editor handle).

This is not editor-specific advice — it's the general rule that render-closure state is stale the moment anything updates the store — but the editor is where violating it costs the user their keystrokes. **Any new code that reads `editContent` inside an event handler must use the call-time `getState()` read.** Reading `edit.editContent` in *render* (to display something) is fine and correct; it's the event-handler → durable-action path that must not trust the closure.

### Roads not taken

Design alternatives we considered (or that a future refactor might be tempted by), and why they lose:

- **Uncontrolled editor; read the doc from the view at save time.** The mainstream CodeMirror pattern, and it deletes all the sync code — but it breaks the multi-writer edit buffer. TagsPicker, the calendar dialog, AI rewrite, and rename migration would all have to mutate the document through imperative editor handles instead of the store, coupling every feature to a live `EditorView` and losing the "unsaved edits survive unmount/rename" property. The complexity doesn't disappear; it relocates somewhere with worse ergonomics and no single source of truth.
- **Undebounced `onChange` (store update per keystroke).** Removes the flush/cancel machinery (roughly a third of the protocol) at a real, measured cost class (per-keystroke `toString()` + Map clone + notify-all). Crucially it would *not* remove the echo guard (see above) nor the call-time store reads (closures are stale regardless), so most of the protocol stays. If profiling someday shows the debounce is unnecessary, this is a legitimate simplification — but expect to keep the sync effect, suppress flag, echo guard, and `getState()` reads.
- **A wrapper library (`@uiw/react-codemirror` etc.).** Contains the same suppress-flag/doc-sync machinery internally, minus our debounce and minus the flush-at-boundary semantics our save paths need — we'd be patching around a black box instead of owning ~80 well-commented lines.
- **Making the store update synchronous inside the CodeMirror transaction.** CodeMirror explicitly forbids dispatching/side-effects that re-enter the view from an update listener synchronously in some paths, and per-transaction store writes are the undebounced case above, but worse (transactions can be higher-frequency than keystrokes).

### Editor rules of thumb (the short list)

- **The store (`ItemData.editContent`) is the source of truth for saves** — never "fix" a bug by making the save path read the editor view directly.
- **Every new exit-from-editing or read-the-buffer boundary must flush or cancel the pending onChange** — flush unless the semantics are an intentional discard (Ctrl-Q) or supersede (external value push). Add it to the boundary table in this section.
- **Every event handler that acts durably on `editContent` reads it at call time** via `useAS.getState().items.get(path)?.editContent ?? closureFallback` — never trust the render closure for a write/compare/send.
- **Never dispatch content into the view from outside except through the `value` prop** (or the documented imperative handle methods). The sync effect is the one door for store → editor content, and it's the only place with the suppress/cancel/echo logic.
- **Don't remove the `suppressOnChangeRef` bracket, the `cancelPendingOnChange` call, or the `lastDelivered` skip in the sync effect** without re-reading this section — each one closes a distinct data-loss or stale-overwrite race, and all three failure modes are timing-dependent and invisible in casual testing.
- **Manual smoke test for any change here:** type a few characters and hit Ctrl-S in the same instant (then re-open the file); type and immediately click Save; type and immediately press Escape; accept an AI rewrite mid-typing. In all cases the final characters must never be lost.

## Typed Objects (front matter → card)

A markdown file holds **at most one object**, and it lives in the file's **front matter**: a `type:` naming a user-defined type, plus that type's properties as sibling keys. Such a file shows a card for the object at the top of its rendered view. **What the feature does for users** — the Types Editor, property types, Insert Object, how cards look, the reserved property names — is documented in the User Guide's [Objects and Custom Types](../user_guide/USER_GUIDE.md#objects-and-custom-types) section; this section covers only how it is built.

Types live under `types:` in `config.yaml` and are mirrored in the store as `typeDefs` (see [Type definitions](#type-definitions-config-and-store)). There are no built-in types, and every type renders through the one generic card, `GenericObject`.

Objects used to be fenced ` ```yaml ` blocks anywhere in the body (several per file). That was replaced by front matter: one object per file is simpler, it reuses the front-matter machinery the app already had (pills, the show/hide-properties toggle, the parse/write helpers), and a body YAML fence is now just code again — no special casing in `CustomPre` or the editor.

### What makes front matter an object

The front matter must parse as a mapping (`parseFrontMatter` / `getPropsFromYaml`), its `type` must be a non-empty string, and that string (trimmed) must name a defined type — matched exactly, `Person` is not `person`. Otherwise there is no object and nothing changes. When there is one:

| Outcome | Rendered as |
|---|---|
| Defined type, values fit | The generic card — even with nothing filled in yet ("Untitled person"). |
| Defined type, values don't fit | A small amber hint in place of the card: `Invalid person: address must be text`. |

Every defined property is optional text: a number is stringified, a list or mapping fails with "\<key\> must be text". Front-matter keys the type doesn't define are **not** part of the object — `tags`, `id`, `due`, … are legitimate there — so there is no "unknown property" concept any more; a typo (`nmae`) simply shows as an ordinary pill.

### How it is wired

| File | Role |
|---|---|
| `src/shared/objects/genericObject.ts` | Pure. `resolveFrontMatterObject(props, defs)` returns `{kind: 'object', type, data}`, `{kind: 'invalid', type, error}`, or `null`; `parseGenericObject(def, data)` validates and lays out the data (title, rows); `objectPropertyKeys(props, defs)` is `type` + the type's property keys (empty when there is no object) — the keys the pills leave out. |
| `src/shared/objects/objectBlock.ts` | Pure, React-free helpers: `readTextFields(data, keys)` reads optional text fields off the parsed mapping; `findTopLevelKeys` locates keys in YAML text by line. |
| `src/shared/objects/userTypes.ts` | `objectTypeOptions(defs)` (the Insert Object menu) and `planObjectInsertion(content, defs, type)` (what Insert Object writes — see below). |
| `src/components/objects/ObjectBlock.tsx` | The shared card frame (border, type caption, `ErrorBoundary`), and `InvalidObjectHint`. |
| `src/components/objects/GenericObject.tsx` | The card body for every type. |
| `src/components/entries/MarkdownEntry.tsx` | The one call site: selects `typeDefs`, resolves the object from `meta.props` (the already-parsed front matter, minus `tags`), filters the object's keys out of the pills, and renders the card between `PropsDisplay` and `MarkdownView` in view mode only. |
| `src/main/htmlExport/rehypeObjectCard.ts` | The folder HTML export's static card, prepended to the page's first column (`renderMarkdownPage` resolves the object from the page's front matter). |

**The generic card.** `parseGenericObject` shapes the data the card needs — `title` (the type's first property) and `rows` (the other filled properties, in definition order) — so `GenericObject` only lays it out. **Property types live only in the type definition**, never in the front matter, and are looked up per row; `GenericObject`'s `TYPE_ICONS` and `hrefFor` map each one to its icon and (for `email`, `address`, `url`, `phone`) its link, built from the templates in `src/shared/objects/objectUrls.ts` (shared so the HTML folder export can build the same links). Adding a property type means adding it to `PROPERTY_TYPES` in `shared.ts`, a label in `TypesEditorView`'s `PROPERTY_TYPE_LABELS` (a `Record`, so the compiler insists), and optionally an icon/href in `GenericObject` and `rehypeObjectCard`.

Points worth knowing before changing any of it:

- **The card is rendered by `MarkdownEntry`, not `MarkdownView`.** `MarkdownEntry` already owns the front matter (pills, `clickOnProp`, the show-properties setting), and a card click needs the same "open the editor at this front-matter line with the properties shown" behavior (`openFrontMatterAt`). It also keeps `MarkdownView` (memoized, expensive) free of store subscriptions.
- **Clicks open the editor, except on links.** The card's `onMouseUp` applies the same guards as every other click-to-edit target (`isEditClick` in `blockClickComponents.tsx`: left button only, not on a link/button, not a scrollbar press, not a text selection), then opens the editor at the title property's line. The link values stop `mouseup` (not just `click`) from reaching the entry, as the copy button in `CustomPre` does.
- **Type lookups use `Object.hasOwn`.** The type name comes from the user's file: `type: toString` must not find `Object.prototype.toString`.
- **Validation is hand-written, not zod.** `zod` is deliberately kept out of the renderer bundle (see the note in `src/main/configSchema.ts`). For flat objects `readTextFields` is all that's needed.
- **Field values are untrusted text.** They come from arbitrary markdown files, so render them as React text children — never through `dangerouslySetInnerHTML`. `tests/objectCard.test.ts` pins that markup in a value is escaped.
- **Blank values stay blank.** An inserted object is all `key: ` lines, which parse to null. Every front-matter rewrite (tags, calendar, `setFrontMatterProperty`, …) dumps through `dumpYaml` (`src/shared/yamlUtil.ts`), which writes null as nothing (`name:`) instead of `name: null`.

### Editing objects

Objects are edited as plain YAML front matter in CodeMirror — there is no form editor (see below).

- **Insert Object.** The edit toolbar (`EntryEditToolbar`) shows a cube button just left of the "Editing actions" hamburger when the entry passes `onInsertObject` (only `MarkdownEntry` does; like the hamburger it is hidden during an AI review). It opens `InsertObjectPopupMenu`, which lists `objectTypeOptions(typeDefs)` (the toolbar selects `typeDefs` from the store). Picking a type calls `CodeMirrorEditorHandle.insertObject(type)`, i.e. `useInsertObject`'s `insertObject` inside the editor, which reads `typeDefs` at call time and calls `planObjectInsertion(doc, typeDefs, type)`, a pure string function that returns either a replacement of the front-matter region (`[0, end of closing fence)`; the body is never touched) plus a cursor position, or a user-facing refusal shown in an `AlertDialog`:
  - Only the keys the front matter lacks are added (`type: T`, then each property as `key: `, blank); every key already present is kept verbatim with its value, and the rest of the block is kept as written (comments included). A blank `type:` gets its value in place.
  - Where the added lines go: at the top of the block for a new object (so `type:` comes first), or at the end when the block already has a `type:` line.
  - A `type:` already naming `T` (trimmed) just fills in that object's missing properties; one naming anything else is refused — a second object can never overwrite a first.
  - The cursor goes to the first property (definition order) that is missing or blank, else the first property.
  - Malformed, non-mapping, or flow-style front matter is refused; the new block is re-parsed before it is offered, as `injectCalendarFrontMatter` does.
- **Canonical order on save.** The main process's `write-file` handler runs every `.md` save through `orderObjectFrontMatter(content, config.types)` (`userTypes.ts`), right after `processTOC`: `id`, then `objectPropertyKeys` order (`type` + definition order), then the rest alphabetically. It moves whole top-level key chunks (located with `findTopLevelKeys`) rather than re-dumping, so values are verbatim; it returns the input unchanged when there is no object, the block is already in order, or the parsed keys don't match the located ones. The renderer adopts the reordered text from the save result (`writeFileKeepEditing` re-seeds the buffer). It deliberately does not run when the editor opens: the reordered buffer would differ from the saved content and `isEditUnmodified` would treat an untouched file as modified.
- **Showing the front matter first.** Before dispatching, `insertObject` calls `revealFrontMatter()` (from `CodeMirrorEditor`: reconfigures the `frontMatter` compartment to its visible extensions), then sets `showPropsInEditor` in the store. The order matters: while the hide extensions are installed, `frontMatterCursorGuard` would clamp the new cursor out of the inserted lines. The store prop then round-trips and re-applies the same configuration (idempotent).
- **YAML colours.** Front matter has its own colouring (`frontMatterPlugin`). `markdown({ codeLanguages: fencedCodeLanguage })` (`src/renderer/editor/editorCodeLanguages.ts`) separately colours `yaml`/`yml` fences in the body.

### Type definitions (config and store)

The Types Editor tab (`src/components/views/TypesEditorView.tsx`) edits definitions stored under a top-level `types:` key in `config.yaml`:

```yaml
types:
  person:
    description: A contact        # optional, type-level
    properties:                   # display order = key order
      name:
        description: Full name
        type: text                # text | address | email | url | phone | date (default text)
```

- **Schema.** `TypeDefinitions` / `TypeDefinition` / `PropertyDefinition` in `src/shared/shared.ts`; validated tolerantly on load by `configSchema.ts` (`tolerantRecord` drops a malformed entry and keeps the rest; a missing or unrecognized property `type` reads as `text`).
- **Room to grow.** The `properties:` level and per-property maps leave space for type-level metadata and per-property attributes (e.g. a future `domain`/`range`). Unknown keys at both levels survive a load→save round-trip — the schema is `.loose()` and the editor model (`typesEditorModel.ts`) carries them in an `extra` bag.
- **Names** must match `TYPE_NAME_PATTERN` (`[A-Za-z_][A-Za-z0-9_]*`, which also rules out integer-like keys, so JS key order is always insertion order). Type names are unique, and property names are unique within their type — the same property name may appear in any number of types. The only name a property can't have is `type` (`TYPE_KEY`), since that front-matter key holds the object's type name. Everything else is allowed, including keys the app also gives a meaning to (`id`, `tags`, and the calendar keys `CALENDAR_PROPS` from `calendarUtil.ts`): an object's properties share the front matter with them, so e.g. a `due` property also puts the object on the calendar. Enforced by `validate` in `typesEditorModel.ts` on Save (loading stays tolerant).
- **Store mirror.** `store/objectTypes.ts` holds `typeDefs`: seeded by `loadConfig` (`src/renderer/config.ts`), replaced by `TypesEditorView` after each successful `api.updateConfig({ types })`. Readers: `MarkdownEntry` and `useEditorContextMenu` (reactive selectors), and the main process's HTML export (which reads the config directly). No new IPC — the generic `getConfig`/`updateConfig` handlers carry it.

### Fenced blocks are literal — the preprocessing rule

Before parsing, `MarkdownView` runs three text passes over the raw document (`stripHtmlComments`, `preprocessMathEscapes`, `preprocessWikiLinks` in `src/shared/mkUtil.ts`). All three go through `replaceOutsideFences`, which leaves fenced code blocks byte-for-byte intact. Without that, the wikilink pass turned a YAML nested list `[[1, 2]]` (or a bash `[[ -f foo ]]`) into a markdown link *before* the block was parsed.

**Any new preprocessing pass must also go through `replaceOutsideFences`.** A pass that rewrites the whole string will corrupt code blocks, and nothing downstream can detect it. Inline code spans (single backticks) are *not* protected; only fences are.

### Deliberately not done (yet)

- **More than one object per file.** By design: the front matter holds one object.
- **Migrating old body blocks.** Fenced ` ```yaml ` objects from before the move to front matter now render as plain code; they were not converted automatically.
- **A form editor.** Replacing the YAML with an inline form inside CodeMirror (block widgets) was considered and rejected as too complex for the gain: widget identity across keystrokes, focus and shortcut handling inside the widget, undo routing, and comment loss when rewriting the YAML. Locking the keys while leaving values editable was rejected too — it needs exception rules for every structural edit and still can't guarantee a valid object.
