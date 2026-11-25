# Porting tutuca JS components to pure-tutuca: status and gaps

Survey of 2026-11-24 over `components/`, `demos/` and `site/examples/`: 94 JS modules, 54 of
them ported whole, 19 in part, 21 blocked (see the update below for what changed since). 40 `*.tutuca.ts` files hold 166
components. Each
port sits next to its JS original, which is unchanged; no story, demo or storybook is wired to
the ports yet. Every port was checked two ways:

- **Parity** against its JS original in tutuca JS. The same state and HTML from defaults and
  from the stories' or fixtures' states, then 40–300 fuzzed events, plus driven drags, sends
  and ask answers where the unit has them.
- **Both runtimes**: `tutuca-wasm/test/sweep.test.mjs`, which now also walks `demos/` and
  `site/examples/` (66/66 pass).

## Update: A7, A8 (checks), A5 (applyNamed), A11, A12 and A14 implemented

In tutuca JS, the loader and tutuca-wasm, each with a conformance module
(`spec/pure-tutuca/conformance/accept/{why,checks,named,paths,extends,handles}.tutuca.ts`) and a
walk in `tutuca-wasm/test/parity.test.mjs`; the ports aren't changed to use them yet:
- **A7:** `why(prev, args): string` is an entry; a refused message's error and `tutuca.apply`'s
  ContractError say its words (`Gate.raise: pre (9 + 5 is over 10)`) in both runtimes.
- **A8:** a module's `checks` namespace (`iso(value: string): boolean`), named by constraints
  (`{ check: "iso" }`) of fields and args; `items` constrains a list's or map's items.
  Module-wide, not per component: checks are functions of a value, and the JS ports share one
  `checks` object between components.
- **A5 (the message half):** `tutuca.applyNamed(child, name, args)` → `{ ok } | { err }`.
- **A11:** `ctx.path` and `ctx.drag.path` are key lists (`["root", "kids", 0]`): lang's
  "not into its own subtree" is `startsWith(ctx.path, ctx.drag.path)`, composition's "my own
  cell" `drag.path` being `ctx.path` plus `"entries", key`.
- **A12:** `extends: "Probe"` merges Probe under the component as data (own wins, by section
  member); the extending type redeclares Probe's members. Probe's agent meta isn't deep-merged
  (a meta URI is replaced whole), so CheckingProbe's appended tools need its own meta.
- **A14:** `ctx.preventDefault()` after the run, init's `ctx.now()` (the host's env),
  `foreignObject`/`marker`, draft-taking helpers (already allowed by pure-js, now tested in both
  runtimes). `MakeCtx` is the union of a module's handler ctxs: a helper takes `ctx:
  Readonly<MakeCtx>`, and calls `ctx.make` on it (pure-js 0.3 calls a method common to a
  union's members, A13).

## Update: A9, A5's reads, A10, W2 and W4

In tutuca JS and tutuca-wasm alike (tests: `test/pure/data.test.js`, the parity walks
"data-more", "files", "foreign" and "starts from", the corpus modules `data-more`, `files`,
`foreign` and the reject `file-in-state`):

- **A9, tutuca/data** (`src/pure/data.js` defines each):
  - text: `foldText`, `words`, `compareText`, `matches`, `decodeUriComponent`;
  - dates: `dateParts(ms)`, `daysFromCivil`, `civilFromDays`;
  - parsing: `parseUrl`, `parseJsonResult`;
  - `validateJsonSchema`, which is llm's validator, moved to `src/meta/validate.js`;
  - `atan2`, `cos`, `sin`: the host's `Math`, in tutuca-wasm too, on the raw numbers.
  - The emoji picker, tag editor, event editor and todo ports use them instead of their
    hand-written folds and civil-date code.
  - `split`, `padStart` and the std host additions are pure-js's, not here.
- **Arrow ported** (`components/canvas/shapes.tutuca.ts`). Its head is the original's on 50,000
  random shapes, 2,000 of them also in tutuca-wasm, and its events and HTML match.
- **A5's reads:** `nameOf`, `fieldsOf` and `metaOf(value, uri)`, in queries and handlers.
  tutuca-wasm's runtime answers them on the component.
  - Found along the way: `kindOf`, `get` and `keysOf` of a component disagreed in tutuca-wasm
    (it read the component as a record). Fixed.
- **A10:** `targetFiles()` and `droppedFiles()` give `FileRef` handles (`name`, `size`,
  `type`), which a handler can only pass on to an ask. The page's ask handler gets the `File`.
  - A state type naming `FileRef` is rejected.
  - pure-js doesn't stop a handle being stored in an `unknown` field, so the state checks
    report it (`holds-file`).
- **W2 fixed:** tutuca-wasm reports `foreign-write`. Its components now carry an identity, as
  tutuca's do. The math Workbench port still goes through `ctx.make` (it doesn't have to now).
- **W4:**
  - `start` and `fits` take components tutuca made, nested or whole: they were serialized to
    plain records, which both runtimes drop.
  - Plain records for component fields are dropped by tutuca's `scope.make` too, so the two
    already agreed there.
  - `renders` load. `load` lists each component's targets, and only the page renders, by
    design.
- **Polyline:** one with no points isn't made (`minLength: 2`), as in JS. One with an odd count
  or a point out of range is still made with a failing invariant: an even length and item
  ranges need named checks or per-item constraints (A8).
- **todo's `set_priority` with a bad priority:** since 96cfc47 it agrees in all three (the JS
  original, the port, tutuca-wasm): it fails as `arg:1` and runs nothing.
  - A failing `pre`'s error text still differs. tutuca-wasm leaves out the why and the
    `ContractError:` prefix, and the JS original's why depends on the args (A7).

## Update: A1 and A3 implemented

Two of the gaps are now filled, in tutuca JS and in tutuca-wasm (tests: `test/core/contract.test.js`,
`test/lint/lint.test.js`, `tutuca-wasm/test/parity.test.mjs` "reads where the pointer is", the
conformance module `spec/pure-tutuca/conformance/accept/pointer.tutuca.ts`):

- **A1: a pure message's ctx makes components.** `run(next, args, ctx)` with `ctx.make(name, fields)`,
  in the scope its component lives in, and nothing else: the `MakeContext` init already had
  (was `InitContext`). The same handle in `apply`, in a sent pure message, through
  `planToolCall`, and in tutuca-wasm (`making` pushed with the component's scope, as init does).
- **A3: where the pointer is, as send args.** `dropHalf(axis)`, `dropIndex(selector)`,
  `svgPoint()` and the `+capture` modifier, computed by `src/core/view/geometry.js`, which
  tutuca-wasm's page glue imports too (`event_geometry`/`event_capture`). Lint rejects them in
  events with no position.
- **L1 fixed:** a string `why` is the same words whatever the state and args (`HandlerSpec`).

What that unblocked:
- **notes:** `add_notes` is pure again.
- **drag-and-drop:** drops after a planet on its lower half. That example is now fully ported.
- **kanban:**
  - `rename_card`, `add_column` and `load` are pure again; their agent tools run as pure
    through `planToolCall`.
  - A drop on a card goes before or after it (`dropHalf`), and a drop on a column goes at its
    index (`dropIndex`).
  - Only the non-HTML renders are left.
- **lang:** `moveStatement` drops on the lower half. Drag-into-hole still needs `ctx.path`.
- **New ports:**
  - `components/drawing/shapes.tutuca.ts`: Rect, Ellipse, Line, Polyline.
  - `components/canvas/shapes.tutuca.ts`: Text.
  - Their pointer messages take `svgPoint()` with `+capture`.
  - Arrow stays out: without exact `atan2`/`cos`/`sin`, 23.7% of its head point strings differ
    from the JS output, by up to 1.1e-13.

Each port was checked against its original with stubbed element boxes (`parity-geo.mjs`).

Still differing in those shape ports (gap A8):
- **Stroke width (since fixed, see below):** an invalid width was kept, with a failing
  invariant, where JS falls back to the default.
- **Polyline:** one with odd or no points is made, with a failing invariant, where JS throws.

New loader findings:
- **L4 (fixed).** `constraints: C`, where `C` is a module const, is ignored silently. Only constraints
  written inline are enforced. Repro: `scratchpad/shapes/ctest.tutuca.ts`.
- **L5 (fixed).** A holder in another module can't `tutuca.apply` on components typed by
  `import type` of their state types, or as `Component[]`: "the module tutuca has no apply".

Drawing (Drawing) is closer, but still needs:
- `nameOf`/`fieldsOf` for a held shape (A5), or a Shape interface the shapes implement.
- Helpers that take a draft (A14).
- A conditional `preventDefault` (A14).
- A `why` computed from the args (A7).

## Update: the loader bugs and the small type gaps

Fixed in the loader (`src/pure/module.js`); the corpus holds each one
(`spec/pure-tutuca/conformance/accept/parts.tutuca.ts` and `holder.tutuca.ts`), and the parity
test walks the holder in both runtimes:
- **L2:** an imported component's state type is that component's type, so a field of it is
  made as it.
- **L5:** `tutuca.apply` takes an imported component's pure messages.
- **L3:** it also takes a message every member of a field's union of components and interfaces
  has, giving the union back. Overloads are ordered so that interface-typed values, and
  look-alike components, get their own.
- **L4:** a data member naming a module constant is read as the constant.
- **A8:**
  - number-literal unions are enums;
  - `keyOf` on `T | null` keeps the null;
  - types an imported type names, of its own module, come along (`Todo`'s `tags: Tag[]`, an
    alias `W = 1 | 2`).

Still open:
- **L3's other half:** a component's type isn't assignable to the interface it implements in
  pure-js's types: read through the union, or type the field by the interface.
- **A8's pure-js rules:** `[]` defaults for `unknown` fields, and optional message args.

Ports simplified with these:
- **json-schema:** its fields are the natural `SchemaObject | SchemaNode`, and `SchemaConst`'s
  value is `JsonNull | JsonValue`, made as `JsonNull` when not given.
- **thing-tracker:** the tag and thing editors hold an `EmojiPicker` made by default, as JS
  does. Their stand-in interface and its `init` are gone.
- **paths workspace:** it imports the 6 components it used to copy.
- **The shapes:** `width: 2 | 1 | 4 | 8`. An invalid width falls back to 2, and `setStyle`
  with width 3 fails as `arg:2`, both as in JS.
- **todo:**
  - `priority: 4 | 1 | 2 | 3` and `moveTask`'s `-1 | 1`;
  - `labelIndex` is an index or null: an out-of-range one on make falls back to null, and
    `openLabel(9)` reports it, both as in JS.

Still differing in todo: `set_priority` with a bad priority reports `arg:1`, where JS reports
the arg and then fails when the child's `apply` throws.

## Ported

| Module(s) | Port | Components |
|---|---|---|
| site/examples/{counter,async,composed,mistakes,todo-list,web-component}.js | site/examples/*.tutuca.ts | 7 |
| site/examples/drag-and-drop.js (partial: see A3) | site/examples/drag-and-drop.tutuca.ts | 1 |
| demos/paths/examples.js | demos/paths/examples.tutuca.ts + examples-workspace.tutuca.ts | 34 (two `Page`s, so two modules) |
| demos/workshop/shelf.js | demos/workshop/shelf.tutuca.ts | 2 |
| demos/renders/examples/{counter,composed,todo-list}.js | demos/renders/examples/*.tutuca.ts | 4, all 7 targets via `h(...)` |
| components/todo/* (6 files) | components/todo/todo.tutuca.ts | 4 |
| components/notes (add_notes made non-pure) | components/notes/notes.tutuca.ts | 2 |
| components/kanban (HTML only) | components/kanban/kanban.tutuca.ts | 3 |
| components/math/* | components/math/workbench.tutuca.ts | 4 |
| components/music/* (6 files) | components/music/index.tutuca.ts | 9 |
| components/canvas/layout.js | components/canvas/layout.tutuca.ts | 5 |
| components/thing-tracker: prompt, rows, emoji-picker, 5 panels | next to each, `*.tutuca.ts` | 12 |
| components/json/index.js (no load/renders) | components/json/index.tutuca.ts | 10 |
| components/json-schema/index.js (no load) | components/json-schema/index.tutuca.ts | 20 |
| components/data-views (JsonView, DataTable) | components/data-views/index.tutuca.ts | 2 |
| components/http (HttpHeader), components/llm (3 messages) | index.tutuca.ts in each | 4 |
| components/lang (no drag-into-hole) | components/lang/index.tutuca.ts | 13 |
| components/markdown, tree-spec, tutuca-dev/path-tree-app | index / path-tree-app .tutuca.ts | 17 |
| components/trail/tree.js, traces.js | tree.tutuca.ts, traces.tutuca.ts | 3 |

Rewrites that were needed to port faithfully, in many modules:
- `ctx.event` reads became send args.
- Recursion became queries that compose their children's answers, or explicit stacks.
- Regex and Date became string and civil-date code, fuzzed against the originals (dates on
  11k–50k inputs, lang on 6000 programs).
- Helper files were folded into the module that uses them.

Behaviour that still differs is listed per unit in the agents' JSON reports (see the end).

## Not ported, closest first

| Closeness | Module | Components | What's missing |
|---|---|---|---|
| 95 | components/drawing/tools.js | helpers | value imports between modules (A6) |
| 85 | components/todo (index, task, common) | TodoApp, TodoTask | named checks, number enums, apply by computed name, a clock default (A8, A5) |
| 85 | components/lang (drag a node into a hole) | Hole, Editor | `ctx.path`/`ctx.drag.path` (A11), method on a union (A13) |
| 75 | components/json, json-schema (load) | JsonRoot, SchemaRoot | make in pure (A1), recursion (A2), render targets (A4) |
| 70 | components/data-views/index.js | List | computed notify names, drop geometry, a pager mixin (A3, A6) |
| 70 | components/canvas/shapes.js | Arrow | exact `atan2/cos/sin`: a vector rewrite differs by up to 1e-13 |
| 65 | components/thing-tracker/index.js | TrackerApp | file handles (A10), a structural MakeCtx for shared helpers (A14), text and date helpers (A9) |
| 55 | components/drawing/index.js | Drawing | `svgPoint`, conditional `preventDefault`, `nameOf`/`fieldsOf` (A3, A5, A14) |
| 50 | components/canvas/editor.js | ComponentEditor | reading a held component's agent meta and outline (A5) |
| 60 | components/kanban (renders) | Board, Column, Card | render targets (A4) |
| 45 | components/llm/transcript.js | Transcript, MessageGroup, TranscriptEntry | make in pure (A1); JsonRoot is now ported |
| 40 | components/canvas/item.js | Item | `svgPoint`, meta and data-meta reads, focus, `foreignObject` (A3, A5) |
| 40 | components/http/index.js | 5 of 6 | make in pure (A1), URL parsing (A9), card mixins (A6) |
| 40 | components/trail/trail.js | Probe, Trail | `why` as an entry (A7), `extends` (A12), Agent unported |
| 35 | components/composition | Notebook, Cell, Picker, TrackerCell | type name and meta of a held value, also in queries (A5) |
| 35 | components/json-schema/{editor,infer}.js | JsonSchemaEditor | recursion (A2), validate as a shared member (A9) |
| 35 | components/canvas/index.js | Canvas | everything item.js needs, plus a viewport/zoom ask and a loop `view` option |
| 35 | components/llm/index.js | 6 of 9 | make in pure (A1), a part interface instead of `specOf`, validateJsonSchema (A9) |
| 30 | components/json-schema/studio.js | Studio | recursion (A2), draft-taking helpers (A14) |
| 30 | components/trail/check.js | CheckingProbe | `extends` (A12) |
| 20 | components/agent/index.js | Agent | reflective dispatch on model-chosen names, `sendAt` settled/progress, `cancel` |
| ≤25 | common/{data,drop,files}.js, json/renders.js, markdown/element.js | helpers, host side | host by design (files, custom element), or A1+A2, A4, A10 |

## Gaps and proposals, by how much they unblock

**A1. Let pure messages make components.** Add `tutuca.make(name, fields)` (and `tryMake`)
next to `tutuca.apply`. It is deterministic and touches nothing but the draft. It would let
agent tools and data loads stay pure, as they are in JS.
Unblocks: notes, kanban (rename/add/load), JsonRoot/SchemaRoot.load, every llm and http tool,
Transcript, common/data.

**A2. Structural recursion in module helpers.** Today only components can recurse, through
queries. Allow a helper to call itself on a strict part of its own `unknown` (JSON) argument:
`get`, `itemsOf` and `keysOf` results. That terminates on finite data.
Unblocks: fromJson, fromSchema, inferSchema/merge, validate, tree-spec layout. It would also
undo the workarounds in todo and trail/traces.

**A3. Pointer and drop geometry as send args,** computed by the host like `targetValue()`:
- `dropHalf()`: "before" or "after".
- `dropIndex(selector)`.
- `svgPoint()`: the event's point in viewBox coordinates.
- A `+capture` event modifier.

Unblocks: drag-and-drop, kanban, lang, data-views List, common/drop, all shapes, drawing, and
most of canvas.

**A4. Render targets in pure-tutuca.**
- Add tag modules `tutuca/view/{tui,md,js,ps,docx,llm}`, including llm `When`/`Unless` and
  `toolArg`.
- Document `renders` as a namespace member.
- Enable targets per module (a `componentModule({ targets })` option) instead of a
  process-wide `enableTargets`.
- tutuca-wasm keeps rendering HTML only.

The renders demos are already ported with `h(...)`, so this is about checked builders and a
documented member. Unblocks: kanban, json/renders.js and every json component's renders.

**A5. Read what a held component is.**
- tutuca/data `nameOf(value)` and `fieldsOf(value)`.
- A `metaOf(value, uri)` usable in queries.
- A declared `tutuca/meta` host module for agent tools, outlines and data meta.
- `applyNamed(child, name, args)` → `{ ok } | { err }`.

Unblocks: composition, drawing duplicate/labels, canvas editor/assistant/item/index, llm part
dispatch, and todo's computed apply. The agent component needs this plus a design decision on
dynamic dispatch.

**A6. Share code between modules.** Allow value imports of exported helpers and view
constants from another `.tutuca` module (or `includes` mixins as data). These are copied
today:
- demos/workshop: about 150 lines of `src/pure/define-text.js`.
- thing-tracker: panel chrome, ×5.
- common/card.js.
- the data-views pager.
- drawing/tools.

They also forced single-file ports (todo, music: 2.8k lines).

**A7. `why` as an entry.** Make `why` an entry with `pre`'s signature returning a string, and
fix the literal case (loader bug L1). Unblocks: Probe's 8 refusals, plus messages in notes,
kanban, music and drawing.

**A8. Types and checks.**
- Named `checks` as module helpers referenced from constraints (`{ check: "iso" }`).
- Per-item constraints (`{ items: { minLength: 1 } }`).
- Unions of number literals as enums (done).
- `keyOf` on `T | null` keeping the null (done).
- `[]`/`{}` defaults taking the field's type (a pure-js typing rule).
- An interface-typed field defaulting by making that name in scope. Covered for components:
  import the component's type instead (done, with L2).
- Optional message args (a pure-js typing rule).

**A9. tutuca/data and std additions,** deterministic and shared by both runtimes:
- Text: `split`/`matches` (no regex values), `foldText`/`words`/`compareText`, `padStart`.
- Dates: civil-date helpers (`dateParts(ms)`, days↔civil).
- Std host: exact `Math.sqrt`, `Number.NaN`, `Object.is`, `String(unknown)`.
- Parsing: `parseUrl`, and a `parseJson` that says why.
- `validateJsonSchema(schema, value)`.

**A10. Files as opaque handles.** Add `targetFiles()`/`droppedFiles()` send args whose items a
handler can only pass on to a host ask (`readText`). Unblocks thing-tracker, json and schema
file drops, common/drop and studio.

**A11. Paths on the handle:** `ctx.path` and `ctx.drag.path`. Unblocks lang's drag into a
hole and composition's own-cell check.

**A12. `extends: "Probe"`,** a data-driven definition merge. Unblocks trail's `probeWith` and
check.js.

**A13. pure-js: call a method on a union** when every member has the same signature. Makes
lang's `evaluate(env)` a direct port.

**A14. Handle ergonomics.**
- A structural `MakeCtx` type that every handler's ctx fits.
- Helpers that take a `draft(C)` parameter.
- `ctx.preventDefault()`, applied after the run like `stopNext`.
- `foreignObject` and `marker` in tutuca/view.
- `init`'s ctx gets `now()`.

## Bugs found

Loader (src/pure):
- **L1 (fixed).** A literal `why: "..."` is passed on unchanged, and tutuca calls it, so a failing
  `pre` throws `handler.why?.call is not a function`. A `why` method is rejected instead.
  Repro: `scratchpad/repro/why.tutuca.ts`.
- **L2 (fixed).** `import type { JsonNull } from "...tutuca"` of a *component* is accepted but typed
  as a plain record: a field's default becomes a data object. Make it a component type, or
  reject it.
- **L3 (fixed in part).** A union field `SchemaObject | SchemaNode` (the component implements the interface)
  isn't assignable to `SchemaNode`. `tutuca.apply` on it picks another component's overload.
  Repro: `scratchpad/B/r1.tutuca.ts`.

tutuca-wasm:
- **W1.** An error thrown by a host call inside an entry was reported with its kind
  ("TagEditor.init: Error: Component … not registered"). **Fixed here** in
  `js/tutuca-wasm.js`; it now reports the message only, as tutuca JS does.
- **W2.** tutuca-wasm never reports `foreign-write`, so math's Workbench was ported through
  `ctx.make` to avoid it.
- **W3.** A lone surrogate escape in a string literal breaks loading: `"\ud800"` fails
  `WebAssembly.compile`, and `"\udfff"` traps in `PureJs.analyze`.
- **W4.** `renders` are ignored. `wasm.start` drops child components given as plain records.

tutuca JS (observations to confirm as intended):
- A failing `pre` reports but doesn't stop the handler.
- A message rejected for a bad argument still runs (`setPriorityLevel(5)`).
- http's `HEADER_DOCS[name]` reads `Object.prototype.constructor` for "constructor".

## Changes outside the ports
- `tutuca-wasm/test/sweep.test.mjs` also walks `demos/` and `site/examples/`, and enables the
  render targets so modules with `renders` load (it compares HTML only).
- `tutuca-wasm/js/tutuca-wasm.js`: the W1 fix. The browser bundle `tutuca-wasm/dist` isn't
  rebuilt.
- `biome.json`: the `*.tutuca.ts` override turns off `noUnusedImports` (imports that exist
  only for `implements`), and `useLiteralKeys`/`useOptionalChain` (pure-js requires
  `out["k"]` on dictionaries and explicit narrowing).

All checks pass:
- `node --test test/*/*.test.js`: 1477 pass.
- `node --test tutuca-wasm/test/`: 80 pass.
- `npx biome check .`: clean.

The per-unit JSON reports and repros named above (`scratchpad/...`) were kept in the
session's scratchpad, not the repository. The per-unit JSON reports (blockers with examples, parity notes, the asks each page must
answer) and the parity scripts are in the session's scratchpad: `reports/{A..F}.json`,
`parity.mjs`, and the group variants under `A/`, `B/`, `d/`, `e/`.
