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

## Status as of 2026-11-25

Done since the survey, each in tutuca JS and tutuca-wasm with corpus cases and parity walks:
A1, A2, A3, A5, A6, A7, A8, A9, A10, A11, A12, A13, A14; loader bugs L1–L10; tutuca-wasm bugs
W1–W4. A message with a bad arg, a wrong sourceKey or a failing `pre` is no longer run (it was
reported and run). The ports and their JS originals are both kept: `test/pure/parity.test.js`
checks every port against its original, so drift fails the suite.

Ported since the last update: Drawing (`components/drawing/index.tutuca.ts`, with its tools as a
helpers module); Polyline refuses an odd or out-of-range point list on make through a named
check, as JS does; composition's drawing cell holds the port. Loader fixes L6–L10 (below) removed
the ports' type-import workarounds, and json-schema uses json's `fromJson`.

Left:
- Not ported (table below): data-views List (computed notify names), canvas Item,
  ComponentEditor and Canvas, trail's Trail and Agent, and the non-HTML renders (A4, not taken
  up).
- Small loader rough edges found porting Drawing, each with a workaround in the port:
  `tutuca.apply` finds no overload for a field typed through an alias (`Shape[]`, written out
  in full instead), and an empty `[]` in a meta literal is `empty-array-type` (a typed constant
  instead).
- Known differences, each a named exclusion in the parity table: todo's explicit `today: ""`,
  json-schema's `merge` of two anyOf-less same-kind schemas (JS overflows the stack), a tool
  call's JSON key `arguments` (reserved in pure-js), composition's UTC day and constant picker
  labels.

## Update: the ports use A2, A6, A13 and the rest

The ports now use what the earlier updates added. Each change below keeps its unit's parity, and
every module passes `tutuca-wasm/test/sweep.test.mjs`.

**Shared modules (A6).** Code that was copied between modules is now in helpers-only modules,
imported for its values:
- `components/common/card.tutuca.ts`, card.js's view parts. `cardHeader` and `titled` take the
  rest as an array. `titled` sends the click's ctrlKey, metaKey and altKey. Music, http and llm
  use it.
- thing-tracker: `panel.tutuca.ts` (the panel chrome copied ×5), `common`, `measure` and
  `search`.
- `demos/workshop/define-text.tutuca.ts`, the shelf's copy of `src/pure/define-text.js`.
- `components/data-views/pager.tutuca.ts`: the pager bar and its arithmetic.
- A component still declares its own handlers and queries, because a spec is data, not a
  helper's result.

**Ports split as the JS is:**
- todo: `dates`, `quickadd` and `common` (helpers), `project`, `task` and `index`.
  `todo.tutuca.ts` is gone.
- music: `theory` and `ui` (helpers), `piano`, `guitar`, `select` and `index`.

**Recursion (A2).** The workarounds are gone wherever the recursion is structural:
- todo's `rows` query: `allTasks`, `hasTaskId` and `taskLine` recurse as common.js does.
- tree-spec's `find` queries are now one helper.
- data-views' JsonView walk has no explicit stack now.
- trail/traces keeps its explicit stack. spans.js recurses through a parent-id search, which
  isn't structural.

**New and completed ports:**
- **json and json-schema.**
  - JsonRoot's `load` is `fromJson`, a recursive helper on `Readonly<MakeCtx>`. SchemaRoot's
    `load` is read.js's `fromSchema`, its arg checked by `checks.schema`.
  - The number keywords have the `finiteText` check.
  - Both drop boxes take `droppedFiles()` and ask `readText`.
  - New: JsonSchemaEditor (`editor.tutuca.ts`), `infer.tutuca.ts` (recursive
    `inferSchema`/`merge`) and Studio (`studio.tutuca.ts`).
  - json-schema's node fields are the union of its 17 node components, as JS's
    `t.component(SCHEMA_NAMES)`.
  - One difference is left. `merge` on two same-kind schemas without anyOf that no earlier case
    handles: JS recurses until the stack overflows, the port returns their union.
    `inferSchema` never makes such a pair.
- **todo.**
  - Calls by name go through `tutuca.applyNamed`.
  - The dates are the original's checks, `iso` and `isoOrEmpty`.
  - Messages with computed words say the original's words (A7).
  - `today` is the day the task is made (init's `ctx.now()`), so TodoTask matches from its
    defaults.
  - Left: the field's check is `isoOrEmpty`, so an explicit `""` is filled in, where JS refuses
    it.
- **tree-spec:** model.js is `model.tutuca.ts`: layout, routes and curves, with V8's `hypot`
  written out exactly. `World.load` and `Explorer.load` match model.js on the 13 demo scenarios,
  under 4 policies (681 cases), in both runtimes.
- **lang.**
  - `evaluate(env)` is a direct port (A13: a query called on `Hole | Expr`); the postfix
    compiler is gone.
  - Dragging a node into a hole uses `ctx.path`/`ctx.drag.path` (A11). On every node,
    `nodeAt(keys)` and `placeAt` stand in for JS's reflection.
- **music.**
  - `set_chord` says why from its args (A7).
  - An agent's note names are checked per item (`{ items: { check: "noteName" } }`), and roots
    by `rootName`, as in JS. A bad note used to mark nothing.
- **math:** Workbench's `openProblem` writes into the child again, as JS does. Both runtimes
  report the foreign write (W2), so its normalisation is gone.
- **thing-tracker:** TrackerApp is ported, in `index.tutuca.ts` with the `model`, `time` and
  `bundle-defs` modules.
  - Its refresh, toasts and ids are helpers that take the draft and `Readonly<MakeCtx>`.
  - Its file input sends `targetFiles()`, and it reads the entry list with
    `nameOf`/`applyNamed`.
  - The header lists the differences on malformed input.
- **http and llm:** all 6 and all 9 cards, plus `components/http/check.tutuca.ts` and
  `components/llm/transcript.tutuca.ts`.
  - JSON values and schemas are made through JsonRoot's and JsonSchemaEditor's pure loads.
  - JS's `specOf`, `canApply` and `apply` become `nameOf`, `fieldsOf` and `applyNamed`.
  - Left: a tool call's JSON holds pi-ai's `arguments` under another key, because pure-js
    reserves the name; the summary text is JS's.
  - ToolDefinition and StructuredOutput made from defaults render in the port, where JS throws.
- **data-views:** JsonView shows JSON.parse's own message (`parseJsonResult`). DataTable's
  cells recurse into nested lists as `String` does; the port used to print them as JSON.
- **trail:** Probe and CheckingProbe are in one module, `trail.tutuca.ts`, because `extends`
  needs a base of the same module.
  - Every refusal is a `pre` with a `why`.
  - The agent tools' queries with arguments are ported.
- **composition:** Notebook, Cell, Picker and TrackerCell (`index.tutuca.ts`).
  - Cell labels read the content with `nameOf`, `metaOf` and `fieldsOf` in a query.
  - The notebook checks a dragged cell is its own with `ctx.drag.path`/`ctx.path`.
  - Left: there's no drawing cell, because Drawing isn't ported. The picker's labels are
    constants. A todos cell's day is UTC, where JS's is local.
- **canvas:** Arrow has a parity unit now.

**Parity table changes:**
- Exclusions removed:
  - the json and json-schema drop skips, `NO_DROP`;
  - todo's TodoTask `noDefaults`;
  - lang's skipped sequence and its drag-into-hole divergence;
  - math's foreign-write normalisation;
  - data-views' "Not JSON" html normalisation;
  - http's and llm's `onlyStories`;
  - the todos of Arrow, JsonRoot/SchemaRoot load, the http cards, the llm cards and TrackerApp.
- New units: the JSON Schema editor and studio, `todo/task.js`, `todo/project.js`, music's
  piano, guitar and select, thing-tracker's index, `llm/transcript.js`, `trail/trail.js`,
  `trail/check.js` and composition.
- Exclusions added, each named:
  - `portArgs.dropFile`: the files as an arg;
  - `portArgs.fold`: data-views' modifier keys as args;
  - llm `noDefaults` for ToolDefinition and StructuredOutput;
  - composition's drawing cell: `bookOnly` JS Drawing, `NO_DRAWING`, and one divergence.
- A json renders todo.
- `parity-helpers.js` has a `dropFiles` op, and `parity-fixtures.js` has `ProbeTools`.

**Still blocked:**
- **List (data-views):** its notifies are named by its `name` field (`move_<name>`), and a
  pure-tutuca notify's name is literal. Repro: `scratchpad/f5/notify-name.tutuca.ts`.
- **Drawing:** not attempted this round. Its remaining gaps (conditional preventDefault, a
  `why` per message, nameOf/fieldsOf) are filled now, so it is next. Polyline's odd count via a
  named check is still to do in `drawing/shapes.tutuca.ts`.
- **canvas Item, ComponentEditor and Canvas.**
  - Item needs:
    - `viewsOf` or `hasView(value, name)` of a held component;
    - `queryNamed(value, name)`, the read twin of `applyNamed`;
    - send args about the pressed element (`targetMatches(selector)`, a closest box's height);
    - a focus-after-render effect;
    - Agent.
  - ComponentEditor needs a `tutuca/meta` host module (planToolCall, toolsFor, settledText,
    pageOutline on a held component), `ctx.scope.path` and a held component as plain data.
  - Canvas needs what Item needs. Repros: `scratchpad/f8/`.
- **Trail and Agent:** Trail holds Agents and writes into their Probes, and Agent isn't ported.
- **Renders (A4):** json and kanban.

**Loader findings (`src/pure`, not changed):**
- **L6.** `flattenValueImports` resolves a value import inside an imported module against the
  top importer's folder. Repro: `scratchpad/tt/nested/repro.mjs`.
- **L7.** `import type` of a component whose type names a type its own module imported from a
  third module throws "there is no type X" in pure-js's `host.js`, where it should bring the
  type along. The same happens for an imported component's pure-message arg types (piano's
  `Paint`), JsonSchemaEditor's `SchemaRoot` and TodoApp's `TodoTask`. The ports import the type
  themselves as a workaround. Repros: `scratchpad/tt/l7/`, `scratchpad/f3/repro/a,b,c`,
  `scratchpad/f10/`.
- **L8.** A value import of a helper whose signature names a component (`fromJson():
  JsonNull | JsonValue`) copies that component into the importer, which then lists it as its
  own. An `import type` beside it is rejected as declared twice. That is why json-schema makes
  JSON values through a JsonRoot's load rather than importing `fromJson`. Repro:
  `scratchpad/exp/repro-a6-brings-component.tutuca.ts`.
- **L9.** An `import type` of a type that a value import also brings is rejected as declared
  twice, though it is the same declaration. Repro: `scratchpad/f3/repro/t1,t2`.
- **L10.** A zero-argument query method (`toJson(): number`) type-checks, but tutuca JS can't
  call it ("this.toJson is not a function"). Repro: `scratchpad/f6-repro-query-method.tutuca.ts`.
- Also found:
  - A brought helper's private names enter the importer's namespace and can clash with its
    locals.
  - `extends` takes only a base of the same module.
  - `${x}` of a string-literal union is a `template-type` error.
  - `Readonly<A> | null` as a helper param is `immutable-argument`; write `Readonly<A | null>`.
  - A view constant used by two components is one node, so they share data-eids. The http
    ports write such parts as functions.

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
| components/todo/* (6 files) | components/todo/{index,task,project,common,dates,quickadd}.tutuca.ts | 4 |
| components/notes (add_notes made non-pure) | components/notes/notes.tutuca.ts | 2 |
| components/kanban (HTML only) | components/kanban/kanban.tutuca.ts | 3 |
| components/math/* | components/math/workbench.tutuca.ts | 4 |
| components/music/* (6 files) | components/music/{index,theory,ui,piano,guitar,select}.tutuca.ts | 9 |
| components/canvas/layout.js, shapes.js (Text, Arrow) | layout.tutuca.ts, shapes.tutuca.ts | 7 |
| components/thing-tracker (all) | next to each, `*.tutuca.ts`, plus panel/common/measure/search/model/time/bundle-defs | 13 |
| components/json/index.js (no renders) | components/json/index.tutuca.ts | 10 |
| components/json-schema/{index,read,editor,infer,studio}.js | index, editor, infer, studio .tutuca.ts | 22 |
| components/data-views (JsonView, DataTable) | components/data-views/index.tutuca.ts + pager.tutuca.ts | 2 |
| components/http (all), components/llm (all, transcript) | index.tutuca.ts in each, http/check, llm/transcript | 18 |
| components/lang | components/lang/index.tutuca.ts | 13 |
| components/markdown, tree-spec (with model.js), tutuca-dev/path-tree-app | index / model / path-tree-app .tutuca.ts | 17 |
| components/trail/tree.js, traces.js, trail.js (Probe), check.js | tree, traces, trail .tutuca.ts | 5 |
| components/composition | components/composition/index.tutuca.ts | 4 |
| components/common/card.js (view parts) | components/common/card.tutuca.ts | helpers |

Rewrites that were needed to port faithfully, in many modules:
- `ctx.event` reads became send args.
- Recursion became queries that compose their children's answers, or explicit stacks (since
  undone where it is structural: see the latest update).
- Regex and Date became string and civil-date code, fuzzed against the originals (dates on
  11k–50k inputs, lang on 6000 programs).
- Helper files were folded into the module that uses them (since split back out with value
  imports, A6).

Behaviour that still differs is listed per unit in the agents' JSON reports (see the end).

## Not ported, closest first

| Closeness | Module | Components | What's missing |
|---|---|---|---|
| 70 | components/data-views/index.js | List | notify names computed from its `name` field |
| 60 | components/kanban, json (renders) | Board, Column, Card, the JSON values | render targets (A4) |
| 40 | components/canvas/item.js | Item | `viewsOf`, `queryNamed`, pressed-element send args, focus after render, Agent |
| 35 | components/canvas/editor.js | ComponentEditor | a `tutuca/meta` host module, `ctx.scope.path`, a held component as plain data |
| 35 | components/canvas/index.js | Canvas | everything item.js needs, plus a viewport/zoom ask |
| 30 | components/trail/trail.js | Trail | holds and writes into Agents, which aren't ported |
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
