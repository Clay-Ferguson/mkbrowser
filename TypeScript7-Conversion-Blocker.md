# TypeScript 7 — Why We Haven't Upgraded Yet

**Investigated:** 2026-07-13 · **Re-checked:** 2026-08-06, 2026-09-14, 2026-12-20 (still blocked for a clean
upgrade, but a typescript-eslint-supported side-by-side path now exists — see the 2026-12-20 entry)
**Decision:** Stay on TypeScript 6.0.3. Revisit when `typescript-eslint` supports TS 7.x.
**Blocker:** `typescript-eslint` (all packages) — its `typescript` peer range still excludes TypeScript 7. Its new
experimental TS 7.1 backend *requires* classic TS 6.0 to stay installed alongside it.

---

## TL;DR

TypeScript 7.0.2 is real, released, and is the `latest` tag on npm. Our **code is fully ready for it**:
it typechecks with **zero errors** and roughly **6x faster** than TS 6. Nothing in our source needs to change.

We are blocked purely on **tooling**. TypeScript 7 is the Go-native compiler rewrite, and that rewrite
removed the classic in-process JavaScript compiler API. `typescript-eslint` is built entirely on that API.
Installing TS 7 today does not *degrade* our lint — it **crashes** it, taking `npm run lint` (and therefore
`prebuild`) down with it.

---

## Background: what TypeScript 7 actually is

TypeScript 7 is not an incremental release. It is the **native (Go) port** of the compiler — the project
previously previewed as "Corsa" / `@typescript/native-preview` (the `tsgo` binary).

Consequences visible in the published package:

- The `typescript` npm package is now a **~360 KB JS shim** (`lib/getExePath.js`) that shells out to a
  platform-specific **native Go binary**, delivered via `optionalDependencies`
  (`@typescript/typescript-linux-x64`, `-darwin-arm64`, `-win32-x64`, …).
- The compiler no longer runs *in* your Node process. It runs as a **separate Go process**, reachable over
  **JSON-RPC** (the package vendors `vscode-jsonrpc`).
- The API surface is entirely new and lives under **`./unstable/*`** export subpaths — and is, per its own
  naming, **explicitly unstable**.

### The `exports` map is the whole story

From `typescript@7.0.2`'s `package.json`:

```jsonc
"exports": {
  ".":                "./lib/version.cjs",        // <-- the main entry point is now JUST A VERSION STRING
  "./unstable/sync":  "./dist/api/sync/api.js",   // <-- the real API, marked unstable
  "./unstable/async": "./dist/api/async/api.js",
  "./unstable/ast":   "./dist/ast/index.js",
  // ...
}
```

Importing `typescript` no longer gives you a compiler. It gives you a version number.

---

## Evidence

### 1. TS 7.0.2 is genuinely the current release

```
$ npm view typescript dist-tags
{
  beta:   '6.0.0-beta',
  rc:     '7.0.1-rc',
  latest: '7.0.2',            <-- current
  next:   '7.1.0-dev.20260713.1'
}
```

### 2. The classic compiler API is gone from the main entry

Installed `typescript@7.0.2` in a scratch dir and imported it:

```js
import * as ts from 'typescript';
console.log(Object.keys(ts));
console.log(typeof ts.createProgram, typeof ts.SyntaxKind, typeof ts.createSourceFile);
```

Result:

```
exports:              [ 'default', 'version', 'versionMajorMinor' ]
ts.createProgram    = undefined
ts.SyntaxKind       = undefined
ts.createSourceFile = undefined
```

**This is the blocker in one output block.** Any tool doing `import ts from 'typescript'` and calling
`ts.createProgram(...)` / reading `ts.SyntaxKind` gets `undefined` and throws. It is a hard runtime crash,
not a compatibility warning.

### 3. `typescript-eslint` has no TS 7 support, and says so

```
$ npm view typescript-eslint dist-tags
{ latest: '8.63.0', canary: '8.63.1-alpha.17' }

$ npm view typescript-eslint@latest peerDependencies
{
  eslint:     "^8.57.0 || ^9.0.0 || ^10.0.0",
  typescript: ">=4.8.4 <6.1.0"        <-- upper bound excludes 7.x outright
}
```

Every package in the family carries that same `<6.1.0` ceiling:

| Package | typescript peer range |
|---|---|
| `typescript-eslint` | `>=4.8.4 <6.1.0` |
| `@typescript-eslint/eslint-plugin` | `>=4.8.4 <6.1.0` |
| `@typescript-eslint/parser` | `>=4.8.4 <6.1.0` |
| `@typescript-eslint/typescript-estree` | `>=4.8.4 <6.1.0` |
| `@typescript-eslint/project-service` | `>=4.8.4 <6.1.0` |
| `@typescript-eslint/tsconfig-utils` | `>=4.8.4 <6.1.0` |
| `@typescript-eslint/type-utils` | `>=4.8.4 <6.1.0` |
| `@typescript-eslint/utils` | `>=4.8.4 <6.1.0` |
| `ts-api-utils` | `>=4.8.4` (loose range, but also uses the classic API — would break too) |

### 4. …and it is the ONLY blocker

Scanned every installed package for a `typescript` peer dependency. The **only** hits are the
`typescript-eslint` family plus `ts-api-utils` (which is typescript-eslint's own dependency).

Nothing else in the tree touches the TypeScript JS API:

- **Vite / Vitest** — transpile via esbuild, never load the TS compiler.
- **Electron Forge / plugin-vite** — unaffected.
- **babel-plugin-react-compiler** — runs on Babel, not the TS API.
- **`compiler-coverage.mjs`** — drives the React Compiler, not the TS API.

Also confirmed: **no file in `src/` or at the repo root imports `typescript` directly.** Our own code never
touches the compiler API.

### 5. Our code is already TS 7-clean — and TS 7 is much faster

Ran both compilers against our real, unmodified `tsconfig.json`:

| Compiler | Result | Wall time |
|---|---|---|
| TS 6.0.3 (current) | clean, 0 errors | **3.79s** |
| TS 7.0.2 (native)  | clean, 0 errors | **0.63s** |

**Zero errors on TS 7, ~6x faster.** No source changes, no `tsconfig.json` changes required. The upgrade is
sitting there ready the moment the linter can come along.

---

## Why we can't just eat the lint breakage

`package.json` wires the typecheck and the lint together, and gates the build on both:

```jsonc
"prebuild": "npm run lint",
"lint":     "tsc --noEmit && eslint .",
```

If `eslint .` crashes, we don't just lose style nits. We lose:

- **Type-aware correctness rules** (require a TS Program via `projectService: true` in `eslint.config.mjs`):
  `@typescript-eslint/no-floating-promises`, `no-misused-promises`, `return-await`,
  `switch-exhaustiveness-check`, `no-deprecated`, and the four `no-unsafe-*` rules
  (`no-unsafe-assignment` / `-call` / `-member-access` / `-return`) that catch `any` leaking out of
  third-party libraries.
- **The React Compiler bailout guards** — `react-hooks/todo` and `react-hooks/syntax`, plus the rest of the
  `eslint-plugin-react-hooks@7` set.

That second one is the real reason this is non-negotiable. Per `AGENTS.md`, this codebase **removed all manual
`useCallback`/`useMemo`** in favor of the React Compiler. The compiler **bails out silently** on constructs it
can't handle (`try/finally`, ref writes during render, mutating module globals, `this`), leaving a component
fully de-memoized with **no error and no warning**. Those ESLint rules are what turn a silent perf regression
into a failed lint. Running without them means flying blind on exactly the failure mode we can't otherwise see.

Trading a 3-second typecheck speedup for that is a bad deal.

---

## Options considered

| Option | Verdict |
|---|---|
| **Full TS 7 now** — replace `typescript@6` outright | ❌ Rejected. `eslint .` crashes; loses type-aware rules + React Compiler bailout guards. |
| **Side-by-side** — keep `typescript@6` as the resolved `typescript` (so typescript-eslint works), add TS 7 under an npm alias (e.g. `"typescript7": "npm:typescript@7.0.2"`) and point the typecheck step at its binary by explicit path | ⚠️ Viable, and it's the migration path MS designed the native compiler for. Gets the native typecheck now with lint intact. **Not taken for now** — we opted to keep the toolchain simple rather than run two compilers. Note: both packages declare a `tsc` bin, so `node_modules/.bin/tsc` would collide; the alias must be invoked by full path. |
| **Wait for typescript-eslint** | ✅ **Chosen.** Stay on 6.0.3, upgrade in one clean step later. |

---

## Re-check log

### 2026-08-06 — still blocked, and the reason is deeper than "the linter hasn't caught up"

Ran the same check again:

```
$ npm view typescript-eslint@latest peerDependencies
{ eslint: '^8.57.0 || ^9.0.0 || ^10.0.0', typescript: '>=4.8.4 <6.1.0' }
```

`typescript-eslint` had moved `8.63.0 → 8.66.0` in the intervening weeks, but the `<6.1.0` ceiling is
**byte-for-byte unchanged** (checked `@latest` and `@canary` — same range on both). Our installed tree is
still `typescript@6.0.3` / `typescript-eslint@8.64.0`.

Dug into *why* it hasn't moved, since a plain version bump felt like it should have picked this up by now:

- **TypeScript 7.0 shipped with no programmatic/JS API at all.** Per Microsoft's own announcement:
  "TypeScript 7.0 is here, it does not ship with an API." A stable API is targeted for **7.1**
  (~3-4 months out on their usual cadence). `typescript-eslint` has nothing to bind against yet — this
  isn't a case of the maintainers being slow to bump a peer range, there's no API to consume.
- `typescript-eslint`'s own tracking issue for tsgo/TS7 support,
  [#10940](https://github.com/typescript-eslint/typescript-eslint/issues/10940), is open but labeled
  "blocked by external API." Maintainers also flag a second, independent obstacle: ESLint's parser
  interface is synchronous, but tsgo will be consumed via WASM/native bindings (async by nature) —
  they describe this as "many months away," not a near-term fix.
- A direct ask for TS 7.0.2 support,
  [#12518](https://github.com/typescript-eslint/typescript-eslint/issues/12518), was **closed as
  "not planned."**
- Microsoft has published **`@typescript/typescript6`** — a compat package that re-exports the 6.0 API
  (with a `tsc6` binary to avoid the bin collision) — as the officially sanctioned stopgap for exactly this
  transition. This is the same shape as the "Side-by-side" option we already rejected below; it isn't a new
  workaround to consider, just confirmation that the split-compiler approach is Microsoft's intended bridge,
  not a hack we invented. We're still opting to wait rather than run it.

**Net effect on the decision: unchanged.** If anything the wait is now better justified — this doesn't
resolve until TS 7.1 ships a stable API *and* typescript-eslint builds support against it *and* the
ESLint async-parser problem is solved. None of those have a committed date yet.

### 2026-09-14 — still blocked; no movement on either prerequisite

**npm registry:**

```
$ npm view typescript dist-tags
{ latest: '7.0.2', rc: '7.0.1-rc', beta: '6.0.0-beta', next: '7.1.0-dev.20260913.1', ... }

$ npm view typescript-eslint dist-tags
{ latest: '8.70.0', canary: '8.70.1-alpha.0' }

$ npm view typescript-eslint@latest peerDependencies      # same on @canary
{ eslint: '^8.57.0 || ^9.0.0 || ^10.0.0', typescript: '>=4.8.4 <6.1.0' }
```

- `typescript-eslint` moved `8.66.0 → 8.70.0`; the `<6.1.0` ceiling is **still unchanged** on both
  `latest` and `canary`.
- **TS 7.1 has not shipped** — no beta or RC tag yet, only nightly `7.1.0-dev` builds. Microsoft still
  targets "autumn 2026". The `7.1` milestone on `microsoft/typescript-go` shows ~95% complete (1 open / 21
  closed) with no due date. That repo was **archived on 2026-09-01** (work consolidated back into the main
  TypeScript repo), so that milestone is no longer a useful progress signal going forward.
- The nightly `typescript@next` still exposes its API only under `./unstable/*` subpaths; the main
  entry is still just `./lib/version.cjs`. No stable API yet.
- `typescript-eslint` issue [#10940](https://github.com/typescript-eslint/typescript-eslint/issues/10940)
  is still open; nothing announced about a TS 7 timeline. `@typescript/typescript6` is at `6.0.2`.

**New finding: we already have two TypeScript versions installed — a second obstacle to "one TS
everywhere."** `npm ls typescript` shows:

```
typescript@6.0.3                     <- ours (root devDependency)
typescript@5.4.5                     <- nested, NOT ours:
  @electron-forge/cli@7.11.2
   └ @electron-forge/core@7.11.2
      └ @electron-forge/template-webpack-typescript@7.11.2   (typescript: "~5.4.5")
```

Forge 7's `core` hard-depends on its project-scaffolding templates, and the webpack TS template pins its
own TypeScript. It's only used by `electron-forge init`, never by our build, so it's harmless — but it means
a TS 7 upgrade on Forge 7 would still leave a `5.4.5` copy in `node_modules`. **Forge 8** (currently
`8.0.0-alpha.10`; `latest` is still `7.11.2`) removes the templates from `@electron-forge/core`'s
dependencies, which would eliminate it. So the true "single TS version" upgrade also needs Forge 8 stable
(or an npm `overrides` entry — not recommended, since it would force a version the template wasn't built for).

**Net effect on the decision: unchanged.** Still waiting on TS 7.1 (stable API) → typescript-eslint support,
and now also noting Forge 8 as a prerequisite for a genuinely single-version tree.

### 2026-12-20 — real progress, but a clean one-step upgrade is still blocked

Three months on, most of the prerequisites have landed. The one that matters most hasn't.

**npm registry:**

```
$ npm view typescript dist-tags
{ latest: '7.1.2', rc: '7.1.1-rc', beta: '7.1.0-beta', next: '7.2.0-dev.20261217.1', ... }

$ npm view typescript-eslint dist-tags
{ latest: '8.76.0', canary: '8.76.1-alpha.23' }

$ npm view typescript-eslint@latest peerDependencies      # same on @canary
{ eslint: '^8.57.0 || ^9.0.0 || ^10.0.0', typescript: '>=4.8.4 <6.1.0' }

$ npm view @electron-forge/cli dist-tags
{ alpha: '8.0.0-alpha.10', latest: '8.1.2' }
```

**What changed:**

1. **TS 7.1 is out, and it has an API.** `typescript@7.1.2` became `latest` on 2026-12-17
   ([announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/)). The API entry
   points dropped the `./unstable/` prefix. They are now `typescript/sync`, `typescript/async`, `typescript/ast`,
   `typescript/fs`, and others. Only `typescript/wasm` is labeled experimental. The main `"."` entry is
   **still just `./lib/version.cjs`**, so `import ts from 'typescript'; ts.createProgram(...)` still crashes.
   The new API is a different, IPC-based API, not the classic one restored. The Background section's
   description of the `exports` map is now out of date on the `unstable` naming, but its point still holds.

2. **typescript-eslint now ships an experimental TS 7.1 backend.**
   [PR #12803](https://github.com/typescript-eslint/typescript-eslint/pull/12803) merged to `main` on
   2026-11-10. It added `parserOptions.projectService.EXPERIMENTAL_backend: 'tsgo'`, which can also be set
   with the env var `TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND=tsgo`. I confirmed it is in the published
   `@typescript-eslint/typescript-estree@8.76.0`. That package now declares these peers:

   ```jsonc
   "typescript":         ">=4.8.4 <6.1.0",                                    // still required, still capped
   "@typescript/native": "npm:typescript@>=7.1.0-dev.20261009.1 || ...",       // optional; 7.1.2 satisfies it
   "tsrs":               ">=7.1.0-beta.tsrs2"                                  // optional, another backend
   ```

   The catch is in its source (`createParseSettings.js`). The backend refuses to start unless the classic
   `typescript` it resolves is **6.0.x**. Its error message is "The experimental tsgo backend requires classic
   TypeScript 6.0". So TS 7.1 gets installed **alongside** TS 6, aliased as `@typescript/native`, and does
   not replace it. This is the "Side-by-side" option from the table above, but now typescript-eslint
   supports it officially rather than it being something we wire up ourselves.

   The backend also rejects several options: `parserOptions.project`, `programs`, `extraFileExtensions`,
   `allowDefaultProject`, `defaultProject`, `loadTypeScriptPlugins`, and the max-default-project-file option.
   Our `src/**` block (`projectService: true`) would work. Our `tests/**` + `*.config.ts` block uses
   `parserOptions.project: "./tsconfig.node.json"`, so it would have to stay on the classic backend or be
   restructured. On speed, the lead maintainer (JoshuaKGoldberg, 2026-09-29 in
   [#10940](https://github.com/typescript-eslint/typescript-eslint/issues/10940)) measured the initial IPC
   version as only slightly faster than TS 6. **Lint would get no meaningful speedup yet.**

3. **The tracking issue is still open, but it's now active work.**
   [#10940](https://github.com/typescript-eslint/typescript-eslint/issues/10940) is still open, with labels
   `accepting prs`, `team assigned` and an assignee (JoshuaKGoldberg). It is no longer "blocked by external
   API". No date has been announced for lifting the `<6.1.0` ceiling, and I found no TS 7 statement in the
   TS 7.1 announcement either. The old sync-vs-async parser worry is mostly settled: the tsgo JS API offers a
   synchronous client (`typescript/sync`), and that is what the backend uses.

4. **Forge 8 is stable.** `@electron-forge/cli@8.1.2` is `latest`, and `@electron-forge/core@8.1.2` no
   longer depends on any `template-*` package. The nested `typescript@5.4.5` would go away. The 2026-09-14
   "second obstacle" is therefore resolved upstream, but taking it means a Forge 7 → 8 major upgrade
   (`core@8` requires Node ≥ 22.13; we're on 22.22.3, so that's fine). Our tree still has the 5.4.5 copy
   today, since we're on Forge 7.11.2.

**Our code on TS 7.1.2:** installed `typescript@7.1.2` in a scratch dir and ran it against our unmodified
configs. Nothing in the repo was changed.

| Compiler | `tsconfig.json` | `tsconfig.node.json` | Wall time (`tsconfig.json`) |
|---|---|---|---|
| TS 6.0.3 (current) | clean, 0 errors | clean, 0 errors | ~6.0–6.6s |
| TS 7.1.2 (native)  | clean, 0 errors | clean, 0 errors | **~0.8s** |

That is still **zero errors, now ~8x faster**. TS 7.1's new breaking changes (DOM `lib.d.ts` generation
changes, stricter distributive type-parameter constraint checks) don't affect us. Absolute times are higher
than the July numbers for both compilers, which is machine or load variance, so compare only within a row set.

**Net effect on the decision: still blocked for a clean single-step upgrade, but the picture has shifted.**

- *Clean upgrade* (replace `typescript@6` with `@7`, one compiler): **still blocked.** typescript-eslint
  still requires TS 6.0 to be installed, even when using its TS 7 backend.
- *Side-by-side upgrade* (TS 6 stays as `typescript` for the linter, TS 7.1 added as `@typescript/native`,
  `tsc --noEmit` pointed at TS 7): **now possible, and sanctioned by typescript-eslint.** It would cut the
  typecheck half of `npm run lint` from ~6s to under 1s. Optionally the `src/**` ESLint block could also be
  switched to `EXPERIMENTAL_backend: 'tsgo'`, but that is experimental, gives little speed, and isn't needed
  to get the typecheck speedup. Doing this means adding a new package alias, which needs sign-off per the
  repo's no-new-dependencies-without-approval rule, plus some `package.json` script wiring. The bin-collision
  caveat from the Options table still applies: both packages declare `tsc`.

Recommendation: keep waiting for the clean upgrade unless the ~5s typecheck saving is worth running two
compilers. The next likely milestone is typescript-eslint promoting the tsgo backend out of `EXPERIMENTAL_`
and/or lifting the `<6.1.0` ceiling, probably in a future major version. Re-check in ~2–3 months.

## When to revisit

Re-check periodically:

```bash
npm view typescript-eslint@latest peerDependencies
npm view @typescript-eslint/typescript-estree@latest peerDependencies   # @typescript/native range; is `typescript` still capped?
npm view typescript dist-tags                  # latest 7.x
npm view @electron-forge/cli dist-tags         # Forge 8 is 'latest' as of 2026-12 (drops nested typescript@5.4.5)
npm ls typescript                              # how many TS copies are installed?
```

Also look at [#10940](https://github.com/typescript-eslint/typescript-eslint/issues/10940) to see whether it
has closed, and check whether `EXPERIMENTAL_backend` has been renamed to a non-experimental option.

**The clean upgrade is unblocked when that `typescript` range admits `7.x`** (i.e. the `<6.1.0` ceiling is
lifted, and the tsgo backend no longer requires classic TS 6.0 to be installed). For a truly single-version
tree, we must also move to Forge 8, which is now stable (see the 2026-09-14 and 2026-12-20 entries).

At that point the upgrade should be close to trivial, because we already proved the code compiles clean:

1. `npm install -D typescript@^7 typescript-eslint@<whatever version lands>`
2. Bump the other `@typescript-eslint/*` devDeps to match.
3. `npm run lint` — expect `tsc --noEmit` clean (already verified) and `eslint .` to work again.
4. `npm test` and a `npm run package` smoke test.

No `tsconfig.json` changes are anticipated — TS 7.0.2 and 7.1.2 both accepted our existing configs as-is.
If Forge 8 is taken at the same time, treat that as its own major-version upgrade (check its release notes).

---

## Note for our OTHER TypeScript projects

**Installing TS 7 in one project does not affect any other project.** There is no machine-wide TypeScript
install; it is a per-project `devDependency` resolved out of that project's own `node_modules/typescript`.
Every other repo stays on whatever version its own `package.json` pins. Nothing breaks on its own, and there is
no forced migration.

When upgrading those projects, the triage is the same one that decided this project — and it is **not** about
your source code. It's about whether **anything in the project consumes TypeScript's JS API**.

Quick test in any repo:

```bash
npm ls typescript
grep -rn "from 'typescript'\|require('typescript')" --include=*.ts --include=*.js --include=*.mjs . | grep -v node_modules
```

…and check for any of these usual suspects:

- `typescript-eslint` / `@typescript-eslint/*`  ← the big one
- `ts-node`, `ts-jest`, `ts-patch`, `tsup`, TypeDoc
- anything else that builds a TS Program

**Rule of thumb:**

- Projects with **none** of the above — a plain library, or a Vite/esbuild/SWC app whose lint is *not*
  type-aware — can typically go **straight to TS 7** and just enjoy the speedup.
- Projects with **type-aware ESLint** (like this one) hit the **identical wall** and should wait.
