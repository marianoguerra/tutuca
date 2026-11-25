# Changelog

## Unreleased

### Added

- **pure-tutuca: `why` as an entry.** A message's `why` may be a method with `pre`'s arguments
  giving the words (`why(prev, [by]: [number]): string { ... }`), as well as a string. The
  error of a message refused for its `pre`, and `tutuca.apply`'s ContractError, say them after
  the issue (`Gate.raise: pre (9 + 5 is over 10)`) in tutuca-wasm too, which now knows each
  message's why. The model's `why` is the words, true for an entry, or null.
- **`ctx.preventDefault()`** in a handler: the DOM event's default action is prevented once
  the run is done (a run that fails prevents nothing), so a handler decides from what it reads
  where `+prevent` always prevents. In tutuca JS, pure-tutuca and tutuca-wasm.
- **init's `ctx.now()`**: the time, as the env of the host making the component says it, so a
  Driver's runs repeat; a host runs its tasks and applies with its env, and `withEnv(env, fn)`
  (exported from `tutuca`) makes what fn makes with it, `Date.now()` with none. In pure-tutuca
  (nondeterministic, init's handle only, not a pure message's) and tutuca-wasm (its env's).
- pure-tutuca: `MakeCtx`, the union of a module's handler ctxs (every message's, pure or not,
  every answer's, init's), for helpers given one (`ctx: Readonly<MakeCtx>`), which call `ctx.make`
  on it (pure-js 0.3 calls a method common to a union's members). Helpers that change a draft they're given
  (`stock(next, n)`) are tested in both runtimes, and `tutuca/view` has svg's `foreignObject`
  and `marker`.
- **pure-tutuca: `extends: "Base"`**, a component literal that merges another of its module
  under its own as data: sections (`on`, `queries`, `answers`, `defaults`, `constraints`,
  `views`, `meta`, ...) by name, its own winning, `implements` and `public` both's, `view` and
  `init` the base's when it has none; chains work, examples stay its own. Its type declares the
  base's members (`pure-tutuca::extends` otherwise). tutuca-wasm runs the base's entries and
  views for it (`componentModuleSource` gives `bases` and `inherited`).
- **pure-tutuca: `ctx.path` and `ctx.drag.path`**, the keys from the root to the handling
  component and to the component a drag started in (`["root", "kids", 0]`), which a handler
  compares: a drop into the dragged component's own subtree, a drop of one's own child. In
  tutuca JS they are read from the DispatchPaths of tutuca's ctx; the same in tutuca-wasm.
- **pure-tutuca: `tutuca.applyNamed(child, name, args)`** applies a pure message by a name the
  code computes and gives `{ ok: the child after it }` or `{ err: what its error says }`, never
  throwing and changing nothing it's given (a draft child is applied as it is now). Typed by one
  overload per component, union and interface of the module, and `Component`; the same in
  tutuca-wasm.
- **pure-tutuca: named checks and per-item constraints.** A module's `checks` namespace holds
  checks of a value (`iso(value: string): boolean { ... }`), which its components' constraints
  name (`due: { check: "iso" }`) for fields and message arguments, as tutuca's `component({
  checks })` and type data's `check` do; `items` constrains each item of a list or a map
  (`tags: { items: { minLength: 1, check: "word" } }`). The loader rejects a check name the
  module doesn't have and a check whose parameter isn't the checked type or `unknown`
  (`pure-tutuca::check`). tutuca-wasm runs the checks as the module's entries.
- **pure-js 0.3.0**, in tutuca and tutuca-wasm:
  - Structural recursion: a function may call itself on a strict part of a parameter
    (`p.f`, `p[k]`, an item of a list of it, or what a host member declared a part gives:
    tutuca/data's `get` and `itemsOf`), at most 100 calls deep.
  - A method common to a union's members, with one signature.
  - Optional tuple elements (`[A, B?]`).
  - `[]` and `{}` take the type expected.
  - `Math.sqrt`, `Number.NaN`, `Object.is`, `String(unknown)`, `padStart`/`padEnd`.
  - In the MoonBit port, lone surrogates in strings.
- **A message's trailing args may be optional.** A pure-tutuca handler's `[a, b = 1]: [string,
  number?]` leaves `b` out of a send; a handler spec's `required` says how many args a send must
  give (all, when not said), in both runtimes.
- **The demo shell (`demos/shell/`).** A demo's `main.js` is its components and root:
  `demo(dir, { components, make })` gives it a dev Host, the demo bar made from its entry in
  `demos/demos.js` (its description one line, Show more opens the rest; `help` for what the
  page says beyond the index's blurb, `fullscreen`, `sync: false`), the sync modes, time
  travel, the component tree and the agents on it in the 🌳 drawer (every demo, renders
  too, on each story's host), and, once it starts and there's an inference server, a 🤖 Agent
  link that puts an app saying agent meta in an agent of its own beside it (`?agent`, as the
  canvas had). `demos/boot.js` and `demos/agent-api.js` are gone: `demos/shell/agents.js`,
  `bar.js`, `host.js` and `tree.js` hold what the canvas, workshop, paths tour and renders
  repeated. The canvas's bundles no longer wrap themselves (`withAgent` is gone); `attachTrail`
  returns `stop()`. The skateboard configurator demo (Lume's 3D example) is one of them.
- Every app demo's root says what it is and how an agent drives it: display and agent meta
  (tools on its own messages, a summary query) on the thing tracker, the JSON Schema studio,
  the algebra workbench (`setQuadratic`, `setMatrix`), the AST notations editor, the tree spec
  explorer and the skateboard; data meta (`load` + a data query, samples) on notes, the
  drawing, the studio and the skateboard.
- **pure-tutuca: value imports between component modules.** `import { badge, CARD } from
  "./chrome.tutuca"` gives a module another's exported helpers and constants (view constants
  among them), with what they use there; the loader writes them into the importer's text, so
  both runtimes check and compile them as its own (`src/pure/imports.js`). Components and
  namespaces are still imported for their types.
- tutuca/data: `foldText`, `words`, `compareText` (a total order on strings, not the locale's),
  `matches` and `decodeUriComponent` for text; `dateParts(ms)`, `daysFromCivil` and
  `civilFromDays` for UTC calendar dates; `parseUrl` (WHATWG's fields as a record, or null),
  `parseJsonResult` (`{ ok } | { err }`) and `validateJsonSchema(schema, value)`, the validator
  `components/llm` uses, moved to `src/meta/validate.js` and shared; and `atan2`, `cos` and
  `sin`, the host's `Math` in both runtimes (listed `engineDependent` in the declaration).
  Each defined in `src/pure/data.js` and the pure-tutuca reference. The thing-tracker and todo
  ports use them for their search and dates, and `components/canvas/shapes.tutuca.ts` now
  ports the Arrow, its head the original's to the last digit.
- tutuca/data `nameOf(value)`, `fieldsOf(value)` and `metaOf(value, uri)`: what a held
  component is (the name its scope makes it by, its fields as a record, its meta over the
  scope's schema), null for what isn't one, in queries and handlers, answered by tutuca-wasm's
  runtime on the component.
- **Files as opaque handles:** the send args `targetFiles()` (an `<input type="file">`'s) and
  `droppedFiles()` (a drop's or a paste's) give `FileRef`s (`src/core/model/files.js`) whose
  `name`, `size` and `type` a handler reads and which it can only pass on to an ask: the ask's
  handler gets the `File`. Kept in a field, one is reported by the state checks
  (`holds-file`); in pure-tutuca `FileRef` is a handle type, and a state type naming it is
  rejected (`pure-tutuca::file-in-state`). Lint rejects them outside `change`/`input` and
  `drop`/`paste` events. The same in tutuca-wasm (`event_files`, FileRef handles whose Files
  the glue keeps).
- pure-tutuca: a union of numbers is an enum (`width: 2 | 1 | 4 | 8`), as `t.enum([2, 1, 4, 8])`.
- **Send args that say where the pointer is**, read by the page as the event arrives
  (`src/core/view/geometry.js`, the same in tutuca-wasm), so a handler gets plain values and
  never the DOM: `dropHalf(axis = "y")` (`"before"` or `"after"`: the half of the element with
  the binding), `dropIndex(selector)` (how many of the elements it matches inside are before
  the pointer: where a drop goes in a list) and `svgPoint()` (`[x, y]` in the svg's viewBox
  coordinates, to a tenth, or null). The `+capture` event modifier has the svg the event
  happened in capture the pointer. Lint rejects the three outside mouse, pointer and drag
  events (`position-outside-pointer-event`) and a `dropIndex` with no selector. In
  pure-tutuca's `tutuca/view` too.
- Pure-tutuca ports, next to their JavaScript originals: 40 `*.tutuca.ts` modules (166
  components) across `components/`, `demos/` and `site/examples/`, each checked against the
  original and, by `tutuca-wasm/test/sweep.test.mjs` (which now walks `demos/` and
  `site/examples/` too, with the render targets enabled), in both runtimes.
  `docs/pure-porting-report.md` says what's left and what it needs.
- The paths tour (`demos/paths/`): eighteen examples, one kind of path step at a time and then
  together, each live next to its path tree. Hovering a step outlines what it rendered and
  hovering the app lights its step, a switch outlines what each marker comment covers, and a
  click is held and becomes steps to go through with a pager (first, previous, one per step,
  next, last): the walk up the markers that makes its path, where each message lands (a
  notify's hops, a `sendAt`'s target) and which components the change copied. The app has the
  state from before the click until the step that delivers it, going back included.
  Each place in the tree keeps what went through it, across events: its row counts the
  events that happened there, the ones whose walk went up through it, the notifications that
  passed and what was handled there (`1/0/2/1`, a colour per kind). Clicking a row opens the
  place in an inspector under the tree, a kind lists its entries and an entry opens in full,
  with the message's args, its outcome, where it came from and what caused it.
  Agents can be put on the tree, as many as wanted, each at the place the inspector shows
  and as one of the profiles the page offers (explorer, bug fixer, feature developer, designer,
  style reviewer, and operator, which changes the application where the others study it: a
  prompt each). An agent has a name made of a manner, a material and a tree
  dweller ("Patient Moss Sloth"), which the pencil beside its tab changes (a name to type, taken
  with ✓ or Enter and left with ✕), and the dweller's emoji is its mark on
  the row it's at; a base, the place it was put at, marked with an anchor once it has left it;
  and the place it's at. Its tools read a place, the current one or the base (`here`, `spec`,
  `state`, `entries`, `entry`, `trace`, `busiest`, `agents`), move it (`up`, `down`, `go_to`,
  `home`) and `send` the component there, or at its base, one of its messages, which changes the app and
  leaves its entries in the trail. `tell` sends another agent, by its name, a message: it
  reads it as the user's ("Message from Patient Moss Sloth: …") at once when it's idle, or once
  it's done with what it was doing, and the teller doesn't wait for what it does about it. The
  `Agent` does this for any target with a `mail` query and a pure `takeMail` (`checkMail` tells
  it mail came). An agent on the tour takes up to 50 steps for a prompt, and an `Agent` that
  stopped at its limit has a Continue button beside the error, which says "continue" as the
  user and starts the steps over. The tour asks which models the inference server has as it
  loads (`just app paths`, `?api=`, `?model=`) and new agents start with the first, or the
  last one picked; without a server they use the echo model.
  Under the tour, a Traces panel that opens shows the same entries by what caused what, as
  OpenTelemetry would: a trace per event (or per message an agent sent), a span per task
  under the span of the task that sent it (a notify's hops one under the other), with its
  outcome as its status, what its handler emitted as its events, the place it ran at as its
  resource and the component there as its scope. The picked trace is a waterfall on counted
  ticks, one per place the path was read through and then one per task: each bar goes on
  until everything the task caused was done, the part its own transaction took drawn solid.
  A span points at its place's row and at the app, a click on it shows it in OpenTelemetry's
  names and its place in the inspector, and the pager's step marks the span it's about.
- `tutuca/pure` (experimental, bring your own `pure-js`): handlers and components as checked
  source text (`docs/pure.md`). pure-js (`pure-js/`, its own package) is a subset of JavaScript
  and erasable TypeScript checked to do only what its host allows, deterministically, and to
  end. `enableHandlerSources(pureHandlers())` lets a handler's `run` be pure-js source, compiled
  the first time it runs and checked by lint (`handler-source`); `componentModule(source)` loads
  a whole component written as a pure-tutuca module (`name.tutuca.ts`: a state type and a
  namespace in `component({...})`'s shape, with `tutuca/view` and `tutuca/data` as its host
  modules), the same text tutuca-wasm compiles to WebAssembly. `spec/pure-tutuca/` has the format and the
  corpus both are held to; `components/pure-todo/` is a todo list written both ways.
- `eventProperty(name)`, a send argument that reads a property of the event, like a
  `CustomEvent`'s `detail`: `send("rate", eventProperty("detail"))`.
- Agent meta: `instructions`, a zero-arg query like `summary`, what one instance in
  particular is told to do, which `systemPrompt` adds after the domain's prompt.
  `agentProblems` checks it names a query.
- `tutuca/tui/canvas`: a component's `renders.tui` on a canvas, through the Canvas 2D API, the
  same `Screen` a terminal shows: what's under a pixel is found by its hit test and routed by
  the marker walk, so focus, Tab, inputs (caret, selection, clipboard), scrolling, layers and
  modals work as they do in a terminal. In grid mode it lays out in cells, as the terminal does,
  each a monospace cell in pixels; in text mode in pixels, text measured in its font
  (proportional ones too), its attributes still in cells and scaled to the typeface's, so a tree
  written for a terminal ports unchanged. Box drawing and block elements are drawn as what they
  are (light, heavy, double, dashed and rounded lines; filled parts of cells), so every border
  style draws without the font's glyphs. `startCanvas`, `mirrorCanvas`, `CanvasScreen`,
  `CanvasPainter`, `canvasMetrics`; `<tutuca-canvas>` (`tutuca/tui/canvas-element`, `mode` grid
  or text) shows a host's app on a page, and the Renders demo has a panel for each mode.

### Changed

- **A message that breaks its contract before it runs isn't run.** When its args don't fit
  their types, it arrives from a key its `sourceKey` doesn't admit, or its `pre` doesn't hold,
  its task fails with a `ContractError` naming the issues (on its record, in dev mode or not)
  and nothing changes; before, dev mode reported them and the handler ran anyway. `apply`
  already refused such a call. The same in tutuca-wasm.
- **A pure message's ctx makes components** (`ctx.make(name, fields)`, in the scope its
  component lives in) and does nothing else, as `init`'s does: one `MakeContext` for both
  (was `InitContext`, renamed). `apply`, a sent pure message and tutuca-wasm give it; lint's
  `pure-uses-ctx` allows `ctx.make`; pure-tutuca types a pure message's handle as init's.

- **Morph walks the two renders once and reads the DOM only where they differ**
  (`tutuca/vdom`). It no longer compares a subtree (`isEqualTo`) before morphing it, which
  walked a changed one again at every level; an element is looked up among its parent's
  children when something in it changes. Children that pair by index (the same key, a fragment
  for a fragment) are morphed in order, and only the ones after the first that doesn't are
  matched by key, so an item added at the end of a list leaves the rest alone. A `Shape` takes
  what its children always are, `kids`, when the view fixes them (elements and constants: no
  field, `$if`, loop or render), and `fixedChildren` when none has a key: those are morphed by
  index without looking, and the element is made by cloning a template of it and its children,
  built once (`cloneNode`), in a document whose nodes clone. Static attributes a clone loses
  (a property no attribute reflects, as `indeterminate`) are set again on each one; custom
  elements and `is` are made as before. In Chromium, an update of a 2000-item list with one
  item edited takes 1.2x less with a cache and 1.7x less without, the worst case of
  `docs/render-cache.md` 1.6x less, and a first render 1.1x to 1.2x less; switching between two
  tabs whose lists render equal vnodes takes 0.7 ms more per 2000 items. The benchmark
  (`scripts/bench/render.js`) also times a first render.
- `tutuca/tui` paints through a painter (`paint.js` walks the tree; `paint-cells.js` draws cells,
  `paint-canvas.js` a canvas) and lays out in metrics (`metrics.js`): cells by default, as
  before. `Screen` takes `metrics`, and `layOut()` and `paint(painter)` are its two halves of
  `render()`; `startTui` and `mirrorTui` take a `screen`. `layoutInput(el, metrics)`,
  `calculateLayout(node, width, height, metrics)`, and text.js's fitting and caret functions
  take an optional measure. A layout keeps its `inset` and `border` per side.

- `apiOf`, `modelOf`, `preferModel` and `rememberModel` moved from `demos/canvas/main.js` to
  `demos/agent-api.js`, which the canvas and the paths tour share.
- **Breaking: a component's definition is data, compiled once.** What isn't code in
  `component({...})`, an interface or a meta schema is plain data, and the runtime compiles it
  into the objects it runs with (`Type`, `Interface`, `Selector`) instead of reading the data
  as it runs. `spec.definition` keeps what a component was made from, for another to spread.
  - **Types** are a kind's name (`"string"`) or `{ type, ...options }`:
    `{ type: "number", int: true, min: 0, default: 1, sync: "local", public: true }`. The kinds
    take `of` (option, array, map, oneOf; a component's names), `fields` (record), `values`
    (enum) and `keyOf` (index); constraints are `int`, `min`, `max`, `minLength`,
    `maxLength`, `pattern` (a regular expression's source) and `check`. `t.*` writes the
    same data, checked as it's written: `t.int({ min: 0 })`, `t.array(t.string(), { minLength:
    1 })`, `t.enum(["a", "b"])`, `t.oneOf([a, b])`. The chained modifiers (`.int()`, `.min()`,
    `.default()`, `.len()`, `.match()`, `.sync()`, `.public()`, `.where()`, `.arb()`) are gone,
    as are positional defaults (`t.string("x")`) and function defaults. `compileType`,
    `compileShape`, `checkType`, `typeProblems`, `dataText` and `signatureText` are exported;
    `typeText` writes a type's data.
  - **Named checks** replace `.where(fn)` and `.arb(fn)`: a type says `check: "iso"` and its
    component says `checks: { iso: { test, arb, description } }` (or `iso: fn`). One with no
    test only says how pbt generates the type's values.
  - **Interfaces** are data registered by name (`scope.registerInterfaces({ TodoItem: {
    pure, queries, notifies } })`, `iface(data)` checking it), and `implements` and
    `t.component` name them: an `Interface` object is no longer passed around.
    `implementsIface(value, name)` resolves the name in the value's scope.
  - **Paths** replace selector functions: `ctx.sendAt(name, args, path)`, `ctx.forwardAt(path)`,
    `host.send`/`apply`/`query`'s `to`, stories' `to` and `from` and `provides` take a step or an
    array of steps, each `"f"`, an index, `{ item: "f", key }` or `{ seqItem: "f", keyField:
    "g" }` (`[]` is the component itself; `selectorOfPath` compiles one, `pathProblems` says
    what's wrong with one). `selectorFrom` and `Selector`'s `field`, `item` and `seqItem` are
    gone. A provider's path is static and lint's `bad-provide` checks each step against the
    fields and types it walks.
  - pure-tutuca's constraints are tutuca's options under the same names, its `provides`
    tutuca's paths, and its `ctx.sendAt(name, args, path)` tutuca's, with no adapter between.
- **A handler's ctx is what pure-tutuca declares**, so pure handlers get it as it is, with no
  facade: `ctx.make(name, fields)` makes a component in the handler's scope (`ctx.scope.make`
  still works); `ctx.drag` is the drag as the handler reads it, `{ type, value, node, path,
  key }`, `key` the key of its child the drag came from (**breaking**: it was the host's
  `Drag`, `ctx.drag.sourceKeyIn(ctx.path)` for the key); `ctx.log(value)` notes a value in the
  task's transition (`record.logs`, a draft as it was then), which a test or tool reads.
- `ctx.tryMake(name, fields)` makes a component as a result, `{ ok: component }` or `{ err: {
  error, issues } }`, instead of failing the task, and `ctx.componentNames(walk)` lists the names
  the handler's scope can make (sorted; with `walk`, its parents' too), as tutuca-wax's
  `ctx_try_make` and `ctx_component_names` do; an ask handler's ctx has `componentNames` too.
  `scope.tryMake` and `scope.componentNames` are the same on a scope. pure-tutuca declares and
  tcd lowers both (corpus case `scope-make`, run in both runtimes).
- `component({ init(next, ctx) })`: what finishes an instance made from its fields, run by
  `make` on a draft of it (`this` the fields as made), its `ctx` making the components it holds
  in its scope (`InitContext`), as tutuca-wax's init; kanban starts with three lanes when made
  with none. pure-tutuca declares it (`C.init`) and tcd lowers it to `{c}_init`.
- **Event modifiers** (`"on:keydown+enter+prevent"`), as tutuca-wax's: a key held (`ctrl`,
  `alt`, `shift`, `meta`), the key pressed (`enter`, `escape`, `tab`, `space`, `up`, `down`,
  `left`, `right`, `delete`, `backspace`) and `prevent` and `stop`, which call
  `preventDefault()` and `stopPropagation()` when the binding takes the event. A binding was
  only ever taken by an event whose type was the whole spec, so todo_list's Enter did nothing;
  an unknown modifier throws as the view is built (`eventBinding`, `bindingTakes`).
- tutuca/data's `get(value, key)`: an object's own member or a list's item of a value pure-js
  types `unknown`, for what's dragged and JSON. tcd lowers `typeof` and a module's literal
  constants (negative numbers too), and rejects a send argument that reads the state
  (`pure-tutuca.state-in-send`), as tutuca's lint does: tutuca works a send's arguments out
  from the event alone.
- pure-js: an alias of a union (`type Tag = "a" | "b"`) is its members, so `===` against one of
  them can be true, and a value of an alias of strings or numbers goes to a helper that takes
  one, read-only or not, as it can't change (the MoonBit port too, vendored into tutuca-wax).
- tutuca-wax's kanban is a pure-tutuca module (`kanban.tutuca.ts`): its `.tcd` and `.wax` are
  gone. A card's remove, tag and drop-before buttons send its `sourceKey()`.
- tutuca-wax's json, layout, studio (and the five examples its assistant is shown), the
  micro-agents' kit, shell and labs, and the playground's clicker are pure-tutuca modules: every
  component tutuca-wax ships is one, and no `.tcd` or hand-written `.wax` is left outside tcd's
  own tests. The studio edits one `name.tutuca.ts` (records `{ id, name, source }`, bundle
  version 3), its assistant's `write_component` writes `{ source }` and is told the pure-tutuca
  reference (`studio/assistant/2-module.md`), and the playground lost "Add missing functions".
  Message, field, view and tool names are camelCase everywhere, the micro-agents' tools and
  shared tools (`skillsRead`, `getState`, ...) too; a layout's edit view is `layoutEdit`.
- The handler context's `ctx.metaOf(name, uri)`: what the type the scope makes as name says under
  uri, over its meta schema's defaults (a hole labels its choices with it); an ask handler's
  context has it too. pure-tutuca's `ctx.now()`; an ask handler's last parameter, typed
  `AskCtx`, is the asker's context. An answer's handle is `Ctx_<C>_<ask>Answer`, apart from a
  message of the same name.
- pure-tutuca's types: an `interface` declaration is a component interface (not `<C>Notifies`
  or `<C>Asks`; a `type` is data), so `JsonValue { readonly json: string }` is one; the host's
  `Component` is any component; a union of components is one component type of those names,
  made as the first (`JsonNull | JsonValue`), as `t.component(names)` is. An example's `expect`
  names queries too. tutuca/data gains `toJson`, `parseJson`, `itemsOf` and `keysOf`. A
  component's data may name the module's constants (`constraints: { s: { pattern: ISO } }`)
  and templates of them, in both readers; before, the whole member was silently dropped.
- The micro-agents' engines are typed host modules: `declaration` (specifier, module, members'
  signatures) next to `make`, members answering rather than throwing, defined as
  `Module.member`; the build writes `dist/engines/<name>.host.json` for tcd.
- tcd names a pure-tutuca module's Wax as written (`KanbanLane_on_addCard`, not
  `kanban_lane_on_add_card`) and holds its string unions as strings; it folds a view's strings
  made of constants, reads a negative number in a view, a path held in a constant, a
  `tutuca.errorMessage`, and a string method on a string it holds boxed (a helper's result,
  a record's field), which it lowered as the list method, and makes a component field with no default as the first component its
  type names.
- **Breaking (tutuca-wax): tcd is the pure-tutuca compiler** (`tutuca-wax/pure-tutuca/`, the
  `pure-tutuca` command, `dist/pure-tutuca/pure-tutuca.wasm` exporting `pt_check`, `pt_model`
  and `pt_build`, loaded by `js/pt-web.js`'s `loadPureTutuca`), and the `.tcd` language is gone:
  its parser, its resolver, its conditions, `stub` and the hints on hand-written Wax. The
  compiler builds its model from the checked module (`pure/build.mbt`), views as view nodes,
  and checks it there (`check/validate.mbt`, `check/views.mbt`); its diagnostics are
  `pure-tutuca.*`, point at the module's lines and write types as TypeScript does. Interfaces
  have queries (an interface's method that isn't `Pure` or `Notify`). The model js/pbt.js reads
  is `model --pbt-model` (`*.pbt-model.json`), and an example's `expect` matches the fields it
  names, saying which didn't. The `tutuca` section is format 2 (`source` in place of `tcd` and
  `impls`); a micro-agent's manifest names its engines as `hostModules`.
- **Breaking (tutuca-wax): ABI 19.** One number kind (an f64, -0 and NaN kept; a whole number
  is `vtype_number` with `constraint_int`), no result kind: an outcome (a host call's,
  `tryMake`'s, an ask's, `runtime.make`'s and `host.apply`'s at the JS boundary) is
  `{ ok: value }` or `{ err: error }`. An ask's answer is a message named as the ask with an
  `answer` (`ok`, `error`, `unhandled`), which reports carry next to `message`, not a dotted
  `name.ok`. JS's `undefined` is the `undefined` value going in. lib/author.wax loses its
  `cond_*`, `init_int` and `arg_int`.
- An ask handler's context (`AskCtx` in pure-tutuca, both runtimes) has `log(value)`, which is
  the asked transition's logs, `now()` and `uuid()`; it still sends nothing, which the module's
  check rejects. tutuca-wax's `runtime.query` and `runtime.apply` (and `host.query`) give
  `{ err: { code: "failed", detail } }` when what they ran throws (a host call that fails),
  instead of throwing. tutuca-wax writes types as a module does, in TypeScript (`TodoItem[]`,
  `number | null`, `"a" | "b"`, `{ [key: string]: T }`, `unknown`, `boolean`), in schemas,
  interface gaps and problems; the micro-agents' tools read that.
- **Breaking: a handler that replaces its component says `swap: true`**, as tutuca-wax's and
  pure-tutuca's do: its `run` returns the component its own becomes, or nothing to stay with
  what `next` has. A run that returns anything but nothing (or `next`) without `swap`, or a
  swap's that returns what isn't a component, fails its task, saying so; `apply` throws
  `ContractError` code `returned`. A swap replaces the root too, its draft written or not
  (`leafProduce` holds the root in a record: immer refuses a recipe that writes its draft and
  returns another value). `contractOf` says which messages swap. lang's `clear` and `fill` and
  json's `setTo` say `swap: true`.
- **Breaking: a loop's `enrich` takes `(key, value, prepared)`**, as its `key` and `filter`
  do, instead of `({ key, value }, prepared)`. What it returns is still merged with `value`
  and `key`. pure-tutuca's loops are tutuca's, with no adapter.

### Removed

- The notebook demo (`demos/composition/`); the notebook component (`components/composition/`)
  stays, in the storybook and under the canvas.
- tutuca-wasm's micro-agents (`tutuca-wasm/microagents/`), with their engines' vendor targets
  (`ajv`, `jq`, `jsonpath`, `picomatch`, `vega`, `echarts`) and packages.

### Fixed

- pure-tutuca: an imported module's own imports, value or type, are read from its folder, not the top importer's: `resolve` is given each specifier as the top module would write it (`./lib/a.tutuca` importing `./b.tutuca` asks for `./lib/b.tutuca`), and brought code names other modules that way (`specifierFrom` in `src/pure/imports.js`).
- pure-tutuca: `import type` of a component whose type, or a pure message's args, names a type its module imports from a third one brings that type along, where the load threw "there is no type X".
- pure-tutuca: a value import of a helper whose signature names a component (`fromJson(...): JsonNull | JsonValue`) brings it as an `import type`, not a copy of the component; component interfaces too.
- pure-tutuca: an `import type` of a type that a value import of the same module also brings is that one type, not one declared twice.
- pure-tutuca: a query method without args is read as a field in both runtimes (`this.q`, `field("q")`), so its state member must be `readonly q: T`; one declared as a method (`q(): T`), which type-checked and then failed in tutuca JS, is `pure-tutuca::query-member`, and so is a query with args whose member isn't a method.
- `components/drawing/shapes.tutuca.ts`: a Polyline with no points isn't made, as in JS
  (`points: { minLength: 2 }`, which its default `[]` doesn't meet). One with an odd count or a
  point out of range is still made with a failing invariant, until a field takes a named check.
- tutuca-wasm reports `foreign-write:Owner.field`, as tutuca's dev checks do: a handler that
  writes a descendant's fields instead of applying one of its pure messages. A component's
  class now carries an identity, fresh for each one made and kept by a draft's copies, so a
  child changed is told from a child replaced, and a version of a child put back (an undo) is
  the holder's write.
- tutuca-wasm: `start` and `fits` take components tutuca made, nested or as the fields
  themselves, as `scope.make` does (they were turned into plain records and dropped), and
  `load` says which render targets each component has: its `renders` load, and only the page
  is rendered, by design.
- tutuca-wasm: tutuca/data's `kindOf`, `get` and `keysOf` of a component give `"component"`,
  `undefined` and `[]`, as in tutuca, not what they give for a record of its fields.
- components/http: a header named `constructor` has no doc (`headerDoc` read
  `Object.prototype.constructor`).
- pure-tutuca's loader:
  - **An imported component is a component type.** A module that imports another's component
    state type (`import type { JsonNull } from "./json.tutuca"`) holds that component, made as
    it when the field isn't given. It used to be a plain record of its fields and queries.
  - **Messages apply across modules and through unions.** `tutuca.apply` takes an imported
    component's pure messages. It also takes a message every member of a field's union of
    components and interfaces has (`Box | Node`), and gives the union back. The overloads are
    ordered so that a value typed by an interface, or by a component that merely looks like
    another, gets its own.
  - **Constants in data are read.** A data member that names a module constant
    (`constraints: LIMITS`) is read as the constant. It used to be ignored without a word.
  - **`keyOf` keeps the null.** `keyOf` on a `T | null` field is an index or null.

- tutuca-wasm reports an error thrown inside a handler by its message, as tutuca does, not
  prefixed with its kind ("Error: ...").
- `render(field("x"))` of a null, an option component field with none, renders nothing
  instead of throwing in `getBestViewFor`; the deps walker skips it too.

## 1.0.0-beta.6

`src/` exports less: what nothing outside a module used is gone, each concept has one name
(a `renderTarget` is where a render goes, a `Target` where a message goes, a `binding` what an
`on:` attr is), and two bugs are fixed.

### Added

- `pathTree` and `pathTreeText` are exported from `tutuca/dev`.

### Changed

- `Host`'s `target` option and field, and `RenderContext`'s, are `renderTarget`
  (`new Host({ renderTarget: tuiTarget })`, `RenderContext.root(root, { renderTarget })`):
  a `Target` is where a message goes. A `Host` with a render target throws when it's given a
  `renderCache`, which it used to ignore.
- An element's `on:` attrs are its event bindings, not its handlers: `ElementNode.bindings`,
  `ComponentSpec.eventBindings`, and a `Walker`'s `binding(node, binding)` (was `handler`).
  A handler is what a component's `on` has.
- `Address.of(target, root)` is `Address.ofTarget`. `ctx.ran` is `{ handler, args }` (was
  `{ message, args }`). `Hooks.context`'s third argument, `MessageContext.nextRequest`, is
  `nextId`: it numbers watches too. `NotifyTask`'s constructor takes no `target` (it was always
  null): `new NotifyTask(name, args, from, parent, anyHopHandled, hops)`.
- A `RenderCache`'s `scope` is its `rootLevel`, `childScope` is `childLevel`, and a
  `RenderContext`'s `cacheScope` is `cacheLevel`: a `Scope` is where components are registered.
- `mountTutucaApp` and `startStorybook` take `checks`, as `Host` does
  (`mountTutucaApp(detail, { register, make, checks: DevChecks })`), instead of a `dev` flag,
  and `tutuca/element` no longer imports dev mode. The playground's UI runs with dev checks, as
  the storybook's does.
- `tutuca/automerge` is `tutuca/sync/automerge`.
- `TimeTravel`'s `target` field is `appKey`.
- `JsAstError`, `LlmError` and `ToolCallError` are `SchemaError`s, as the other targets'
  errors are. A tag `llmTools` or `llmContext` doesn't have throws an `LlmError` listing the
  ones it has when it's called, as `md.Foo()` does, instead of a `TypeError`.
- In `tutuca/tui`: `layoutTree` is `layoutInput`. An element's `rect`, `layout`, `viewport`,
  `scrollHeight`, `clientHeight`, `attributes` and `listeners` are read only, so a view's
  attribute of one of those names is an attribute and no longer replaces what layout keeps.
  Setting `innerHTML` throws.
- `src/core/model/component.js` is `src/core/component.js` and `src/core/model/targets.js` is
  `src/core/view/targets.js`: nothing in `src/core/model/` imports the views.
- `deps/immer.js` is immer 11.2.10.

### Removed

- From `tutuca`: `HOST_EVENT_TYPES`, `FAILED_TYPES`, `idSym` (it's in `tutuca/tree`),
  `NoDefaultError`, `SYNC_LEVELS`, `metaProblems`, `toAnswers`, `toMessages`, `toQueries`,
  `argIssues`, `postHolds`, `checkInvariants`, `eventHandlersOf`, and the view node classes
  nothing built on: `FieldNode`, `QueryNode`, `SeqItemNode`, `ProvidedNode`, `LookupBindNode`,
  `RenderNode`, `RenderItNode`, `EachNode`, `PushViewNode`, `WithBindsNode`. `Host.detachSync`
  (`stop` detaches) and `Host.engineName`.
- From `tutuca/dev`: `foreignWrites`.
- From `tutuca/tui`: what only the terminal's own modules use (`editKey`, `insert`, `undo`,
  `redo`, `replace`, `hitTest`, `focusables`, `paint`, `paintScreen`, `parseProp`, `propsOf`,
  `TElement`, `TText`, `TComment`, `TFragment`, `makeEvent`, `osc52`, `parseMouse`,
  `bindScreen`, `drawBuffer`, `detectTerminal` and the like), `columnOf`, `CellBuffer.clear`,
  and a `TElement`'s `firstChild`, `lastChild` and `selectionDirection`.
- From `tutuca/jsast`, `tutuca/mdast`, `tutuca/ps`, `tutuca/pdf`, `tutuca/docx` and
  `tutuca/llm`: `lower` (and `lowerContext`, `lowerTools`), the schema tables and their
  category and operator constants, `ps`'s drawing helpers but `PAGE_SIZE`, `STANDARD_FONTS`,
  `toDocxDocument`, `renderLlmContextAst` and `inputIssues`. `render*`, `print*`, the tags,
  the targets and the errors stay.
- The path tree's text has no `color` option.

### Fixed

- Ctrl+X in a terminal input or textarea copies what it cuts; it copied nothing.
- A type inside `t.array`, `t.map` or `t.record` is checked, and its default made, with the
  component it's a field of, as one inside `t.option` or `t.oneOf` is: `t.array(t.index("items"))`
  takes only keys of `items`, where it took any integer or string.

## 1.0.0-beta.5

A component's render no longer depends on where it is or where its providers are, so the render
cache reuses it wherever the same values are provided, and the path tree shows the steps a
render takes from the root.

### Added

- **The path tree**: the steps a render takes from the root (`.field`, `.seq[.key=value]`,
  `*provided ^up.keys`, `each .seq`, `[key]`, `it`), found without rendering, with the steps on
  a focus path active and the ones they don't take inactive. `src/dev/path-tree.js` walks it,
  `src/dev/path-tree-text.js` prints it as an outline for a terminal or a model's context, and
  the storybook and playground panels have a Tree tab that follows the story's app, focused
  where the last message went.

### Changed

- `CheckCache` and `DepsWalker` are dev tools: they moved to `src/dev/` and are exported from
  `tutuca/dev`, not `tutuca`.
- A component's render no longer depends on its depth or on where its providers are, and is
  reused wherever the same values are provided. A frame whose source is a provided value writes
  only its name (its marker's `p` is `{ v }`), and the component that provides it writes where it
  is (`{ t: "component", p: { name: keys } }`); reading a path finds the nearest provider and
  counts the frames up to it (`Frame.provider` is `{ name, up, keys }`, not the provider's depth).
  The render cache compares provided values by value alone. `WeakMapCache` finds an instance
  moved to another level of a tree.
## 1.0.0-beta.4

A component renders more than a page: a terminal UI, JavaScript, markdown, what a model is
told and the tools it's given, PostScript, PDF and Word, each target opt in. Pages render with
a cache, so an update renders only the components whose instance or provided values changed.
Components say how to show them, what they are as data and how an LLM agent drives them, under
`tutuca/meta`; host reports are `Transition`s and `HostEvent`s; watches add structured
concurrency to messages. `src/` is organized by concept and layer, and names say what things
are, with no aliases kept.

### Added

- **A render cache: a page renders only what changed.** A component renders again only when its
  instance, its place (view, view stack, depth) or a provided value read anywhere below it
  changed; otherwise its last render is reused, and morph skips it by identity. A `Host` takes
  `renderCache`, a `RenderCache`:
  - `CopyCache`, the default, keeps the last render's entries as a tree, as a copying GC keeps
    what's reachable: memory is the current render's.
  - `WeakMapCache` keeps an entry per place for as long as its instance lives, so a tab
    switched back renders nothing, at the cost of memory when old states stay alive (undo).
  - `NullCache` renders every view on every update, as before.
  - `CheckCache(inner)` checks each render against an uncached one, and its recorded deps
    against `DepsWalker`'s, with `console.assert`: for development and tests.

  Other targets render uncached. `TUTUCA_RENDER_CACHE` (`none`, `weakmap`, `copy`,
  `check:weakmap`, `check:copy`) picks a test host's cache. `docs/render-cache.md` has the
  design and the numbers: a one-leaf edit of a 2047-node tree updates 64x faster in a browser,
  a one-item edit of a 2000-item list 2x. `tutuca/vdom` exports `childrenEqual`, and
  `markers.js` has `frameOpen(frame)` and `wrapOpen(opening, node)`.
- **`driver.fire(type, target, init)` and `driver.click(target, init)`** (`tutuca/testing`'s
  `Driver`) dispatch an event on an element, or the first match of a selector in what it
  rendered, as a browser would, and run what it causes.
- **`eventKey()`**, a send arg: the key a key event is for, as `KeyboardEvent.key` says it
  (`"a"`, `"Enter"`, `"ArrowUp"`). Lint errors with `event-key-outside-key-event` when it's used
  outside `keydown`, `keyup` and `keypress`; property tests generate keys for it.
- **`renders`: what a component renders other than a page, by target.** `view`/`views` stay the
  page; `renders: { tui: ..., js: ... }` holds the rest, each target one tree (its main view) or
  a plain object of views by name with a `main`. `component()` doesn't know the target names, so
  a new output (markdown, say) is a new key under `renders`, not a new component option.
  `spec.renders[name]` holds the views, `spec.viewsFor(target)` returns them (the page's for
  `null`), and `RenderContext` and `Host` take a `target`. A view missing by name falls back to
  that target's main. Lint lints every target's views, as `tui main`, `js compact`, ...
  - **Every target is opt in.** A target is a `RenderTarget` (`tutuca`), defined by the module
    that renders it: `tuiTarget`, `jsTarget`, `mdTarget`. `component()` takes `renders.X` only
    after `enableTargets(...)` was given target X, and says which are enabled when it wasn't.
    A target says whether a component without renders for it shows its page views there
    (`fallsBackToViews`, the terminal) or fails to render (JavaScript, markdown).
  - A module that only declares components imports `tutuca/tui/target`, `tutuca/jsast/target`
    or `tutuca/mdast/target` (the target, and `js` or `md`'s tags), not the renderer: the
    landing page's examples declare all three and load none of the terminal, astring or the
    markdown printer. `dist/tutuca.js` and `dist/tutuca.dev.js` carry none of them, which
    `test/core/targets.test.js` checks.
- **Terminal preview on a page: `<tutuca-terminal>` (`tutuca/tui/element`).** It shows an app's
  `renders.tui` as a terminal would, without a terminal emulator: the Screen's cells drawn as
  styled text (`drawBuffer`, `sgrCss`), and the page's keys, mouse, wheel and paste sent to it as
  a terminal's input (`bindScreen`, `keyOf`). `mirrorTui(host)` (`tutuca/tui`) is a Screen on
  another host's state whose events run on that host, so the page's app and its terminal render
  are one app: `el.show(host)` returns it, and `mirror.sync()` after the host renders draws the
  new state. With `app-key`, the element asks its ancestors for the host (`TERMINAL_REQUEST`), as
  `<tutuca-app>` does. The playground has a **Terminal preview** tab for a story whose root
  renders tui (a press there is in the story's timeline, as a click on the page is), and the
  Renders demo shows a terminal next to the JavaScript and markdown.
- **JavaScript from components: `tutuca/jsast`** (experimental). `renders.js` says what a
  component renders as an ESTree; `renderJsAst` renders it and `renderJs` prints it.
- **Markdown from components: `tutuca/mdast`** (experimental). `renders.md` says what a component
  renders as an [mdast](https://github.com/syntax-tree/mdast) tree, as `renders.js` does an
  ESTree: `md.Heading({ depth: 2 }, ...)`, `md.List(each(...))`, `md.ListItem({ checked })`, with
  GFM's tables, strikethrough and task list items. Text in a phrasing parent is a text node.
  What a view says is checked when the tags are built and the tree when it renders, against one
  table (`src/mdast/schema.js`), each issue at its path in an `MdAstError`. `renderMdAst`
  renders it and `renderMd` prints it with mdast-util-to-markdown (vendored as `deps/mdast.js`),
  which escapes text markdown would read as syntax.
- **PostScript from components: `tutuca/ps`** (experimental). `renders.ps` says what a component
  draws on a printed page: a drawing, not PostScript's operators. `ps.Document` > `Page` (size,
  label, background) > graphics: `Group` (moved, rotated, scaled; `stepX`/`stepY` move its nth
  child n steps, so an `each` lays out a row), `Rect`, `Circle`, `Line`, `Polyline`, `Path` (of
  `MoveTo`, `LineTo`, `CurveTo`, `Arc`, `ClosePath`) and `Text` (its children; font, size,
  alignment, a line per newline). Coordinates are PostScript's, in points from the bottom left.
  As with `tutuca/mdast`, what a view says is checked when the tags are built and the drawing
  when it renders, against one table (`src/ps/schema.js`), each issue at its path in a
  `PsError`. `renderPsTree` renders it and `renderPs` prints it as a DSC conforming,
  LanguageLevel 2, 7 bit clean document (`printPs`), which `gs` and `ps2pdf` run. Text is ISO
  Latin-1: fonts are reencoded (but Symbol and ZapfDingbats), typographic quotes, dashes and
  ellipses print as their Latin-1 look-alikes and other characters as `?`. A page is A4
  unless it says otherwise. The counter on the landing page prints a card, and the Renders demo
  shows a story's PostScript next to an SVG preview of it.
- **PDF from components: `tutuca/pdf`** (experimental). `renderPdf(instance)` prints what a
  component's `renders.ps` draws as a PDF, made with [PDFKit](https://pdfkit.org) (vendored as
  `deps/pdfkit.js`: its browser build, the 14 standard fonts registered), in browsers and node:
  one drawing, two printers (`printPs`, `printPdf`), which agree on what a drawing leaves out
  (`src/ps/drawing.js`: page size, default fill or stroke, text lines, arcs). Text is in the
  standard fonts (Windows-1252: typographic quotes, dashes and € print as they are) or in fonts
  given by name as TrueType/OpenType bytes, embedded; another font is an error, as a PDF can't
  ask the printer for one.
- **Word documents from components: `tutuca/docx`** (experimental). `renders.docx` says what a
  component is as a Word document, as `renders.md` does as markdown: `docx.Document` >
  `Section` (A4 or Letter, portrait or landscape) > `Paragraph`, `Heading`, `Title`, `List` of
  `ListItem` (bulleted, or numbered when `ordered`, each list from 1, a `List` in a `List` a
  level deeper; `checked` makes a task, ☒ or ☐), `Code`, `Table` > `TableRow` > `TableCell`
  (fill, span; text and blocks), `PageBreak`; inline `Strong`, `Emphasis`, `Underline`,
  `Strike`, `InlineCode`, `Span` (color, size, font, highlight), `Link`, `Break`, nesting their
  formatting. Checked as md is, each issue at its path in a `DocxError`. `renderDocxTree`
  renders it and `renderDocx` makes the .docx file's bytes with
  [docx](https://docx.js.org) (vendored as `deps/docx.js`).
- **The demo components print.** The counter, the todo list, the cart (an invoice, each line its
  row), the kanban board (its columns side by side, each card under the last) and the JSON tree
  (its text) have a `renders.ps` and a `renders.docx`. The Renders demo shows each as
  PostScript with an SVG preview, as a PDF in a frame and as a Word file to download with an
  HTML preview.
- **Trees checked against a table, once: `src/checked/`.** `tutuca/mdast`, `tutuca/ps` and
  `tutuca/docx` read their tables (`Schema`), build their tags (`checkedTags`) and lower and check
  what they render (`checkedLower`) with the same code; `MdAstError`, `PsError` and `DocxError`
  are `SchemaError`s.
- **Components a model can read and use: `tutuca/llm`** (experimental), two targets.
  `renders.llmContext` is what a model is told about a component, markdown made for a context
  window (lowered to mdast, printed by `tutuca/mdast`'s new `printMd`): `Section` (a heading, a
  level deeper per child component), `Fact` (consecutive ones are one `- **Name:** value` list,
  values printed for reading), `Items`/`Item` (task lists, `max` with "…and N more", `empty`),
  `Hint` (guidance for the model), `Text`, `Data` (a JSON block), `Strong`/`Em`/`Code`.
  `renders.llmTools` is the tools it's given: `Tool(name, send(...), description, ...params)`
  with `Str`, `Num`, `Int`, `Bool`, `Enum`/`Option`, `List` params (required unless `optional`),
  rendered by `renderLlmTools` as Anthropic tool definitions (`input_schema` JSON Schema).
  `toolArg(name)` is a call's param in its send; `callLlmTool(host, { name, input })` checks the
  input against the tool's schema (a `ToolCallError` whose issues are what to tell the model) and
  sends to the component the tool was rendered in, found from the render's markers as a click's
  is (`pathOfMarkers`, from `core/host/events.js`), so child components' and loop items' tools
  work. Tags take positional attrs (`Str("title", "What to do")`) and are checked when built and
  as they render, each issue at its path in an `LlmError`. Both have **`When`, `Unless` and
  `Choose`/`Case`/`Otherwise`**: any number of children, rendered only for the branch that holds,
  testing presence (empty arrays and objects don't count) or comparing (`is`, `not`, `above`,
  `below`, `atLeast`, `atMost`, `in`, values that can be fields). So a tool that can't be used
  isn't offered, an `Enum`'s values are the ones there are, and hints follow the state.
  `tutuca/llm` and `tutuca/llm/target` are package exports and in the site's import map.
- **The landing page's counter and todo list render JavaScript and markdown**: the code that
  makes them (`new TodoList("", [new Task("Read the guide", true)])`) and a description of them
  (`## Todo`, a `- [ ]` per task, how many are left). The **Renders** demo (`demos/renders/`)
  shows a story's component next to them, raw and through `<md-view>`, following as it's used,
  and next to its LLM context and tools, with a form that calls a tool as a model would. The
  counter offers `reset` only away from 0 (a new `reset` message); the todo list offers
  `toggle_task` and `remove_task` only with tasks, their `index` an `Enum` of the tasks there
  are, and its `add` takes an optional title, leaving what's typed when a tool sends it.
  `tutuca/jsast` and `tutuca/mdast` are package exports and in the site's import map.
- **Terminal UIs: `tutuca/tui`.** A component's `renders.tui` is what it renders in a terminal,
  as its `view` is on a page. `Host({ target: "tui" })` renders them.
  - The host renders into a retained terminal DOM (`src/tui/tdom.js`) that `src/vdom`'s morph
    patches and `events.js` walks unchanged. Each paint lays it out (flexbox), draws it into a
    cell buffer and writes only the cells that changed.
  - Elements: `<box>` (flexDirection, gap, padding, margin, borderStyle, borderText, width,
    height, flexGrow, justifyContent, alignItems, overflow, ...), `<text>` (wrap, truncate),
    `<input>` and `<spacer>`; color, backgroundColor, bold, dim, italic, underline, inverse and
    strikethrough style the text in an element and its children. Text from the state has its
    escape sequences and control characters removed.
  - Events: a mouse event goes to the element under the cell; a key to the focused element (an
    `<input>`, or one with `focusable`). Unless a handler prevents it, Tab and Shift+Tab move
    focus and scroll it into view, Enter and space click, and an input edits at its caret
    (`selectionStart`, placed by a click; arrows, Home, End, Ctrl/Alt for words, readline's Ctrl
    keys, paste), scrolls sideways to keep it in view, and sends `input` as it's edited and
    `submit` on Enter.
  - Scroll containers: a box with `overflow` (or `overflowY`) `scroll` or `auto` lays its content
    out as tall as it is and shows it from its `scrollTop` (which a view can set, as on a page),
    with a thumb on its right border or padding. The wheel scrolls the innermost one under it
    that can still scroll that way; the arrows, PageUp, PageDown, Home and End the focused one,
    and PageUp and PageDown the one around what has focus. Each scroll sends `scroll`. What's
    scrolled out of view can't be clicked.
  - Styled spans: inside a `<text>`, elements style the part they hold, nested over outer, kept
    across wrapped and truncated rows; a click on that part reaches the element.
  - Layers: `position: "fixed"` lays an element out against the screen, drawn over everything
    (by `zIndex`, then tree order) and not clipped by its ancestors. With `modal` it traps focus
    (takes it on open, keeps Tab in it, takes the clicks outside it, gives focus back on close).
  - Terminals: `runTui` detects colors (`NO_COLOR`, `FORCE_COLOR`, `COLORTERM`, `TERM`, known
    terminals) and Unicode (`TERM`, CI, the locale); output reduces 24-bit colors to 256, 16 or
    none and draws box drawing as ASCII when needed. `Screen` and `startTui` take `terminal`.
  - Editing: `<textarea>` edits many lines (Up and Down keep the column, Enter starts a line,
    Alt+Enter submits), scrolled to its caret. An input or textarea has a selection
    (`selectionStart`, `selectionEnd`, `selectionDirection`, `setSelectionRange`): Shift with the
    moves selects, Ctrl+A selects all, a drag selects, Shift+click selects to the click, and
    typing, Backspace and Delete replace it. Ctrl+C, Ctrl+X and Ctrl+V copy, cut and paste (Ctrl+C
    only quits with nothing selected; a copy goes to the system clipboard by OSC 52, or the page's
    in `<tutuca-terminal>`), and Ctrl+Z and Ctrl+Y undo and redo, a run of typing as one step.
  - Drawing: all of tuiuiu's border styles; each side's own color and dimming (`borderTopColor`,
    `borderDimLeft`, ...); `<divider>`, a line across a column or down a row, with a title; and
    `split` on a box, a line between its children that joins its border.
  - `runTui({ components, root })` runs an app in the terminal (raw mode, the alternate screen,
    SGR mouse, bracketed paste, resize; Ctrl+C quits). `startTui` makes one without a terminal.
    `node scripts/tui.js counter` and `node scripts/tui.js todo-list` run the landing page's
    counter and todo list, which have a `renders.tui` now.
  - The cell buffer, text widths, flexbox and drawing are ported from tuiuiu.js (MIT; see
    `src/tui/LICENSE.tuiuiu`).
- **Two kinds of report: `Transition` and `Lifecycle`.** `host.listen(fn)` calls `fn(record)`,
  as XState's inspection has `@xstate.transition` and `@xstate.actor`. Every record has `kind`,
  `n` (its place in the order the host reported), `at` (the host's clock), `issues` (what dev
  checks found) and `toJSON()`. `toJSON()` leaves out roots, nodes, tasks, DOM events and vdom,
  which are hidden on the record.
  - A **`Transition`** (`tutuca/tree`, `src/tree/transition.js`) is reported once per task the
    scheduler is done with, and once per `host.apply` (mode `apply`).
    - Its fields are `seq`, `cause`, `origin` (the task's number, its sender's, the chain's
      first), `mode`, `name`, `args`, `from`, `to`, `outcome`, `error`, `emitted`, `unhandled`
      and `scope`.
    - `outcome` is one of `TRANSITION_OUTCOMES`: `handled`, `passed` (a hop without a handler),
      `unhandled`, `failed`, `stale`, `orphaned`, `lost`, `dropped` (its settle scope was
      cancelled, which wasn't reported before) or `asked`.
    - It also has `before` and `after`, the roots, and `instance`.
  - A **`Lifecycle`** (`src/core/lifecycle.js`) is the rest, told apart by `phase`:
    - `started` and `stopped` (both new)
    - `rendered` and `renderFailed`, with `upTo`, the last task rendered
    - `eventFailed`
    - `externalChange`, with its `source` engine
    - `syncFailed` and `syncRejected`
    - `migrated`
    - `scopeOpened` and `scopeSettled` (both new), with the scope's report
    - `settled`: the queue emptied on a new root. It carries the invariants that root breaks.
  - `isProblem(record)` says whether a record is a problem: a failed task, a failed phase, or
    dev-check issues. `problemLines(record)` (`src/core/text.js`) says what's wrong in words.
  - `Driver` keeps records. It has `transitions` and `lifecycle`, and `problems` uses
    `isProblem`.
  - Sync engines can have a `name`, which reports use (`storage`, `automerge`, `remote` and
    `history` do). An engine without one is named by its place.
  - The DevTools formatters show both kinds of record, and the dev panel lists the transitions
    that made a state.

- **Markdown, a builtin canvas kind.** `components/markdown` has a `Markdown` component that
  shows GitHub flavored markdown rendered by markdownrswasm's `<md-view>` element: wasm, raw
  HTML escaped, in a shadow DOM. Its edit view is a textarea next to a live preview. Every
  canvas's holes can become one, as they can a layout, and it says agent meta (`set_text`,
  `append_text`, `replace_text`), so an agent can write it. `just vendor markdownrswasm` copies
  the element and its wasm from a sibling checkout into `components/markdown/vendor/`.
- **Assistant text renders as markdown** in the agent transcript.
- **Data that's a text file.** Data meta takes `file: { type, extensions }` when a component's
  data is text, not JSON (`fileFormatOf`, `JSON_FILE`). A canvas item loads a dropped file of
  that format as is, and ⤓ downloads it with its extension, such as `notes.md`.
  `droppedJsonFile(event)` is now `droppedFile(event, format)`, JSON by default.
- **Settle scopes (structured concurrency).** `ctx.sendAt(name, args, selector, watch)` with
  a watch opens a settle scope (`src/tree/settle.js`). The message and everything it causes are
  in it: what it sends, the notifications it bubbles, its asks and their answers (later ones
  too), recursively. Once none of it is left, the sender gets `settled`, a name or
  `[name, args]`, with a report `{ id, outcome, tasks, failed }` after the args. The outcome is
  `ok`, `failed` (a handler threw), `cancelled` or `timeout`.
  - `progress` tells the sender how far it got, at most one queued at a time.
  - `timeout` (ms) cancels it.
  - `sendAt` returns the scope's id, and `ctx.cancel(id)` cancels it: its queued tasks are
    dropped, its asks' `signal` (in the ask handler's read context) is aborted and their
    answers ignored, and the scopes inside it are cancelled too.
  - A scope inside another counts as one open unit of it.
  - `ask(name, args, { detached: true })` and `sendAt(..., { detached: true })` leave the scope,
    for background work nothing should wait for.
- **The Agent waits for its tools.** A tool that needs a context is sent in a settle scope. Its
  call is answered once everything it caused ran, such as the asks it made or other agents it
  prompted, and the answer says how many of its steps failed. A ■ Stop button cancels what's
  running, stops the agents of a target that holds some (`stopAgents`), and closes the calls
  left without a result. `maxSteps` in agent meta raises the 12 steps. `layout: "side"` puts the
  chat in a narrow column beside a wide target. `lastAnswer` reads what the model said last.
  `status` isn't kept (`sync("none")`), so nothing is running after a reload.
- **An agent uses the model of the agent that prompts it.** `useModel(model)` tells an agent
  (or a target that holds agents, like the canvas) which model the agent driving it uses. The
  canvas's agent passes its model to the canvas on every step, and the canvas passes it to an
  item's agent when it enables or prompts it. `modelFrom` records where an agent's model came
  from: `default` (echo, then the first the server offers), `given` (by `useModel`) or `chosen`
  (picked in its select). A chosen model is kept.
- **The canvas says agent meta.** Its agent lists the kinds it can add (`list_kinds`;
  `componentKinds` now says each kind's `agent` and `samples`) and adds one (`add_component`,
  placed after the others unless given x and y). It moves, resizes, titles and removes items by
  key. It gives an item an agent of its own (`enable_agent`), prompts that agent and waits for
  it (`delegate`, which answers with what that agent said), reads an item's summary and tools,
  and ejects the agent (`eject_agent`). `withAssistant(C, canvas)` puts a canvas in an agent.
  In the canvas demo, `?agent` puts any bundle's canvas in an agent (`?bundle=music&agent`; the
  demo bar's 🤖 Agent link toggles it), and `?bundle=agent` comes in one, with the notebook's
  kinds and a board. Without `?agent`, the root is the canvas, as saved documents expect.
- **Agent meta.** Under `AGENT_META` (`https://tutuca.dev/meta/agent`), a component says how an
  LLM agent drives it:
  - `tools`, each one of its own messages or queries, with `params` naming its positional args
    and a `description`;
  - a `prompt` on its domain;
  - a `summary` query, which goes in every system prompt;
  - `skills`, read-only texts.

  What its whole content is as data is the data meta's (below), which gives the agent
  `get_state`, `set_state` and its samples.

  Register `agentMetaSchemas` in a scope to check its shape. `agentProblems(c)` checks what the
  shape can't express, such as a tool naming a message or query the component doesn't have, or
  `params` that don't match the args. Lint reports these as `agent-meta`.
- **Data meta.** Under `DATA_META` (`https://tutuca.dev/meta/data`, src/data.js), a component
  says what its whole content is as plain JSON:
  - `load`, a pure message of one arg that replaces the content (`"load"` by default);
  - `data`, a zero-arg query whose value `load` takes back;
  - `schema`, the JSON Schema of what `load` takes, for when its arg type can't say it (an any
    with a where check). Without it, `dataSchema(c)` derives the schema from the arg type
    (`typeSchema`, now in src/data.js);
  - `samples` to start from.

  Everything that sets a component from data reads it:
  - an agent's `get_state` and its new `set_state`, whose `value` parameter has that schema;
  - a dropped JSON file;
  - a canvas hole's samples.

  `loadData(c, json)` gives `{ next }` or `{ error }`, in the words `contractErrorText` uses
  for any `ContractError`. `dataProblems(c)` checks that `load` and `data` are a pure one-arg
  message and a zero-arg query, and lint reports these as `data-meta`. The law is that
  `load(data)` reads back as `data`. test/components/data.test.js checks it for every bundle's
  kinds.
  - Who says it: kanban's `Board`, `JsonRoot`, `SchemaRoot`, `JsonSchemaEditor`,
    `HttpRequest`, `HttpResponse`, `ApiOperation`, `HttpExchange` and `Transcript`.
    `ApiOperation` also loads the first operation of a whole OpenAPI document. The HTTP cards
    check what they load against a JSON Schema (`schemaChecked` in
    components/common/data.js), which lists the paths that don't fit.
  - components/common/drop.js: `jsonDrop(load)` is now `dataDrop({ after })`, which loads a
    dropped file through the component's data `load`.
  - On the canvas, an item whose content says its data gets a ⤓ button in its chrome that
    downloads it as JSON, named after its title. A JSON file dropped on its content loads into
    it, and the item shows why when it doesn't fit.
- **The agent's pure core,** for any host:
  - `toolsFor(c)` gives pi-ai tools whose JSON Schema comes from the args' types (`typeSchema`),
    plus the shared tools the meta calls for.
  - `systemPrompt(c)` and `nextAction(transcript)`.
  - `planToolCall(c, call)` runs a query or a pure message at once, and turns a `ContractError`
    into words the model reads. A message that needs a context is checked but not run: the host
    sends it.
  - `withSample(c, name)` and `sampleChoices(spec)` for the data meta's samples.
- **`Agent` (components/agent):** a generic agent for any component that says agent meta.
  - It drives the component through its tools, shown beside a `Transcript` (components/llm).
    In the transcript every message is a card. A tool call and its result are one card, its
    header saying how it went (… running, ✓ done, ✗ failed); collapsed by default, it opens to
    its arguments, a JSON tree, and its result. Consecutive calls are grouped in a collapsible
    `MessageGroup` that says each one's mark.
  - Its model is picked from what the tutuca-wax studio server's `/api/check` offers. That
    server's `/api/infer` now answers local origins (CORS). The echo model, which needs no key
    and runs the tool a prompt names (`/move_card {...}`), is always offered.
  - On its own, the agent starts with a hole that lists only components that say agent meta.
    A Hole takes a `meta` URI to filter by, and then offers their samples or empty.
- **Agents on the canvas.** Once a canvas starts, it asks whether the host has a model
  (`checkInference`, the `inferenceAvailable` ask). If it does, an item whose component says
  agent meta gets a 🤖 button that wraps the component in an agent, and a wrapped one gets ⏏ to
  eject it. Ejecting puts the component back as the agent left it, as wide as it was. The
  kanban `Board` says agent meta: add, move, rename and remove cards, add columns, and a week
  sample. The canvas demo has `?bundle=agent`, and the storybook has an Agent book and a
  Transcript section in the LLM book.
- **More components an agent can drive.** These canvas components now have agent meta, each
  with a summary that has ids and tools that take ids or names (`agentTool` builds one):
  - **TodoApp:** `add_task` (a quick-add line), plus completing, reopening, renaming,
    describing, dating, prioritizing, labelling, moving and removing a task by id, at any depth
    (TodoTask's `applyDeep` and `removeDeep`); `add_project`; `clear_completed`.
  - **Notes:** add, edit, tick off and remove notes by index.
  - **Drawing:** add a rect, ellipse, line or polyline, then move, style, layer and remove it
    by id; undo, redo and clear (now pure).
  - **HTTP:** a request's or response's headers by name and its body (`set_header`,
    `remove_header`, `set_body`, `set_status`); an operation's parameters, request body and
    responses by status; an exchange's request, response and operation, with its checks in the
    summary. Each has an `outline` query for the agent.
  - **JsonSchemaEditor:** `check_value` checks a value against the schema; it's rewritten with
    `set_state`.
  - **InferenceRequest:** the system prompt, messages, tool calls and results, tools by name,
    the output schema and options.
  - **Music:** the chord explorer, interval picker and circle of fifths take note names
    (`parseNoteName`: C, F♯, Bb, E♭4); the piano and guitar neck mark notes by name in the
    palette's colors.
  - **TrackerCell:** log a thing by id.
- **A demo as an app.** `node scripts/app.js <demo> [port]` (`just app canvas`) serves a demo
  without the demos' chrome, with the inference API beside it:
  - `/` redirects to `/demos/<demo>/app.html`, keeping `?sync=`, `?doc=` and `?bundle=`. That
    page is the demo's own `index.html` without its demo bar, its body marked
    `data-chrome="none"`, so `boot` adds no time travel bar or sync log. A
    `<meta name="tutuca-api">` points the canvas's agents at this server.
  - The API is tutuca-wax's, now its own module (`tutuca-wax/scripts/inference-api.mjs`,
    `GET /api/check` and `POST /api/infer`), which the studio server builds on. Keys come from
    `tutuca-wax/.env`.
  - `--no-inference` serves a demo without it, as does a missing tutuca-wax install.

- **The classes meta: the classes a component's views compute.** A `class` that reads a field,
  a query or a bind is built in code no walk of the views sees. A component with one lists every
  class it can be in `meta: { [CLASSES_META]: { classes: "a b c" } }` (`tutuca/meta`), one
  whitespace-separated string for all its views, loops and binds. `classNamesOf` adds them.
  - Lint warns with `undeclared-dynamic-class` at each computed class of a component without
    it, and errors with `classes-meta` when `classes` isn't a string.
  - `classUsesOf(tree)` and `classValueUsesOf(value)` (`tutuca/classes`) return the constant
    classes and the nodes that compute one.
  - A `$if`'s condition is no longer collected as a class when it's a constant string.
  - Every component in `components/`, the dev and story panels and the async site example
    declare theirs.

### Breaking

- **A page's views must be functions of their instance and the provided values they read.** With
  the render cache, a view that reads anything else (a global, the clock, a mutable object
  outside the state) shows what it rendered last until its instance or those values change.
  `new Host({ renderCache: new NullCache() })` renders every view on every update, as before.
- **Names follow their concepts, and `src/` its layers.** No aliases are kept. Entries of this
  release above and below use the names before these renames.
  - **Watches**, not settle scopes, so `scope` only means a registry `Scope`: `SettleScope` →
    `Watch`, `SCOPE_OUTCOMES` → `WATCH_OUTCOMES`, `scheduler.cancelScope` → `cancelWatch`,
    `Transition.scope` → `watch`, `src/tree/settle.js` → `watch.js` (with `Watches`, which
    does the counting the `Scheduler` did).
  - **`HostEvent`**, not `Lifecycle`, told apart by `type`, not `phase`: `kind` is
    `"hostEvent"`, `LIFECYCLE_PHASES` → `HOST_EVENT_TYPES`, `FAILED_PHASES` → `FAILED_TYPES`,
    `scopeOpened`/`scopeSettled` → `watchOpened`/`watchSettled` (their `scope` → `watch`),
    `driver.lifecycle` → `driver.hostEvents`. `isProblem`, `problemLines` and
    `transitionLabel` are exported from `tutuca` (`src/core/host/records.js`), and
    `tutuca/testing` no longer exports `isProblem`.
  - **The tree says node:** `Frame.isComponent` → `isNode`, `asComponent()` → `asNode()`,
    `toComponentPath()` → `toNodePath()`, `toComponentKeyPath()` → `toNodeKeyPath()`.
    `Frame.toMarker`/`fromMarker` are `frameMarker(frame)`/`frameOfMarker(marker)` in
    `src/core/view/markers.js`. `Scheduler({ kinds })` → `{ handlers }`, `componentKinds` →
    `componentHandlers`, `TutucaContext` → `HandlerContext`.
  - **Host:** `host.applyExternal` → `host.applyChange`; `new Host({ publish, schedule })`
    replaces assigning `host.publish` and `host.scheduleNextTaskTick`.
  - **Model:** `supports` → `interfaceGaps`, `findInvalidFields` → `findInvalid`,
    `scope.byName` → `scope.specs`, `scope.lookupByName` → `lookupSpec`. `spec.eventNames` →
    `eventTypes`, without the drag events a drop target adds (the host adds them).
  - **Views:** `AstNode` → `ViewNode`, and its subclasses end in `Node` (`ElementNode`,
    `FieldNode`, `CondNode`, ...); the builders (`h`, `field`, `$if`, ...) are the same.
    `CondNode.source` → `test`, `PushViewNode.viewNameVal` → `source`, an element's handlers
    are `{ type, action }`, and `childs` is `children` everywhere (`toVChilds` →
    `toVChildren`).
  - **Stories and tests:** `stories({...})` → `book({...})`, a story's `pbt` → `stress`,
    `step.send`/`step.answer`'s `at` → `to`, `driver.send(path, name, args, from)` →
    `driver.send(name, args, { to, from })`, `driver.answer(path, ask, outcome, args, request)`
    → `driver.answer(ask, outcome, args, { to, request })`.
  - **Files:** `src/core/` is `model/` (specs, types, contracts, scopes), `view/` and `host/`;
    `core/vdom.js` → `src/vdom/index.js`, `core/schema.js` → `core/model/types.js`,
    `core/optimize.js` → `core/view/element-plan.js`, `core/lifecycle.js` →
    `core/host/host-event.js`, `panels/runner.js` → `stories/live.js`, `dev/panel.js` →
    `panels/ui/dev-panel.js`. The package's exports are the same.
- **`ClassCompiler` compiles what components declare, and no longer scans the DOM.** It used
  to read every `[class]` under the root after each render. Now `watch(style)` takes only the
  `<style>` (and compiles the known classes if it hasn't yet), `add(specs)` adds the classes of
  newly registered components and compiles again only when one is new, and `attach` and `scan`
  are gone. A class a view computes that its component doesn't declare gets no CSS: run lint.
  - `watchPanelHost` takes no `rootNode`.
  - `panelClassNames` (`src/panels/ui/panels.js`) and `devClasses` (`src/dev/panel.js`) are
    gone: `StoryPanel`, `DevNode` and `DevLint` declare those classes in their classes meta.

- **`host.listen(fn)` calls `fn(record)`, not `fn(type, info)`.** The per-task types are now
  the record's outcome or issues:
  - `taskHandled` is a `Transition` whose outcome is `handled`, `passed` or `unhandled`. An
    ask's is `asked`.
  - `taskFailed` is outcome `failed`.
  - `stale`, `orphaned` and `lost` are outcomes too.
  - `unhandled` is a name in a transition's `unhandled`.
  - `messageInvalid` and `stateInvalid` are `issues` on the record that caused them: the task's
    transition, `started`, `externalChange` or `settled`. A state issue is
    `{ check: "state", path, component, field, value, reason }` and a message issue is
    `{ check: "message", message, reason, write? }`.

  The other types are `Lifecycle` phases:
  - `render` is `rendered`.
  - `externalApplied` is `externalChange`, whose `source` is the engine's name.
  - `stateMigrated` is `migrated`.
  - `renderFailed`, `eventFailed`, `syncFailed` and `syncRejected` keep their names. A sync
    report's `engine` is now the engine's name.

  Other API changes:
  - `host.notify(record)` numbers and stamps a record, and `host.publish(record)` tells the
    listeners, so a test that needs reports at once replaces `publish`.
  - `host.report(phase, fields)` reports a lifecycle, as sync engines do.
  - The tree's `Hooks` take `transition(record, ctx)` instead of `committed` and `observe`.
  - `DevChecks` returns what it finds instead of notifying.
  - `applyExternal(producer, { source, info, produceWith, report })` takes options.
  - `Driver`'s `PROBLEMS` is gone: use `isProblem`.
  - `Timeline` entries keep `transitions` and `chain` (the origin `seq`) instead of `tasks` and
    `rootTask`.
  - `describeProblems` says `invalid state: …`, `<message> broke its spec: …` and
    `<call> failed: …`.
- **The meta conventions are `tutuca/meta`, not the core.** What a component says to whoever
  displays it (`DISPLAY_META`, `displayOf`, …), its content as JSON (`DATA_META`, `dataOf`,
  `loadData`, `typeSchema`, …) and what it says to an LLM agent (`AGENT_META`, `agentTool`,
  `planToolCall`, `summaryOf`, …) moved from `src/agent.js`, `src/data.js` and `src/display.js`
  to `src/meta/`, and `tutuca` no longer exports them: import them from `tutuca/meta`. They use
  only the core's public surface, which now exports what they build on: `filledMeta`, `hasMeta`,
  `metaShapeProblems`, `checkCall` and `checkInvariants`. The core bundle (`dist/tutuca.min.js`)
  drops from 105 KB to 91 KB. `src/meta.js`, the render comment markers, is `src/markers.js`.
- **`tutuca/tree` no longer exports `call` or `isNode`**, which only the tree uses.
- **The driver is `tutuca/testing`.** `Driver`, `testEnv`, `snapshot`, `describeProblems` and
  the rest of `src/testing/driver.js` (was `src/test/`) are no longer re-exported by
  `tutuca/pbt`. `dispatchOn(el, type, value)` and `dispatchDrag(from, to)` are gone: use
  `driver.fire(type, el, { value })` and `driver.drag(from, to)`, which drain too.
- `tutuca/history` no longer exports `argsLabel`; it's in `src/text.js` with `truncate`.
- The core exports `eventHandlersOf(views)` instead of the `Collect` walker, and
  `RenderContext.dynBinds` is `provided`. `mountTutucaApp`'s `onNotify` option is `listen`,
  as `host.listen` is.
- **`tutuca/vdom`'s `render` is `morph`**, so `render` is only the view builder.
- **A view's named binds are `withBinds`, not `scope`.** `scope(name, child)` is
  `withBinds(name, child)` (node `WithBinds`, was `XScope`), and the component option
  `scopes: { name: { bind() {} } }` is `binds: { name() {} }`, a function per name as
  `provides` is. Lint's `unknown-scope` is `unknown-binds`. A scope is now only what components
  are registered in; the tree's settle scopes are in `src/tree/settle.js`.
- `historyEngine`'s `travel(i)` is `goto(i)`, as on `Timeline` and the bar's ops.
- **`host.listen(fn)` replaces `host.onNotify`.** Assigning `onNotify` kept one listener, so
  whoever set it last (a `ClassCompiler`, `mountTutucaApp`'s `onNotify` option, a demo) had
  to remember to call the one before. `listen` adds one and returns a function that removes
  it; `ClassCompiler.attach` returns that too.
- **Host's `registrations`, `componentNames` and `registeredEntries()` are gone**: they were
  there for lint. `lintScope(host.scope)` (`tutuca/lint`) lints what a host registered, and
  `registeredIn(scope)` gives `{ specs, names }` for `lint(specs, names)`.
- **Unused parts are gone, and what was written twice is written once.**
  - Removed, as nothing used them: the `links` option of `startStorybook`, `StoryRegistry` and a
    story's runner, with a request's `adoptLink` and `element`; the `tagName` option of
    `defineTutucaApp` and `definePlayground`; `rebuild` and `carry`'s `broken` (call
    `findInvalid(root, null)`); `Scope.allSpecs()` and `Scope.specsByRef()`, which were there
    for tooling (`specsByName(scope)` in `tutuca/testing` is the first); `SyncEngines.length`;
    a remote engine's `clientId` and an Automerge engine's `handle`; a stale transition's
    `found`; `MessageContext.push` and `readOnly`; the exports `engineName` (`tutuca`),
    `componentOf` (`tutuca/sync`), `MAX_STEPS`, `toolCallsOf` and `callArgs` (`tutuca/meta`)
    and `storybookClasses` (`tutuca/storybook`).
  - **A state path prints one way**, as a `KeyPath` does: `.items[0].label`, `·` for the root
    (`pathText(keys)`, `tutuca/tree`). Sync errors, an op's text, a reload's report and
    `invalid state:` lines said it in four other ways.
  - `Transition` and `HostEvent` extend `Record` (`tutuca/tree`); `FAILED_TYPES` comes from the
    table of what each failure says.
  - A sync engine reports through its link: `link.report(type, fields)` names the engine.
    `rootOps(root, level)` (`tutuca/sync`) is the ops that start an engine's copy.
  - The panels' parent has one field for the panel it shows, `panel`, and one message,
    `setPanel`: the playground's `tab` and `setTab` are those. `panelHandlers(onState)` and
    `withPanelQueries(queries)` take no field name; `watchPanelHost` is `logProblems(host)`,
    as the UI's classes were compiled twice.
  - `TimeTravel`'s `show` is a pure message; `MOVES` (`tutuca/history`) lists a timeline's.
  - `markers.js` has `wrapComponent(node)` and `wrapFrame(frame, node)` instead of
    `wrapMarkers`, `componentMarker` and `frameMarker`; `Frame.node(name, item)` makes a node's
    frame.

### Fixed

- **The Stress panel starts with its story's `stress` settings.** It always sent its own
  defaults (100 runs, 20 steps), so a story's `maxCommands`, `numRuns` and `events` only
  applied to `stressStory`. Both read `stressSettings(story)` now, over `STRESS_DEFAULTS`
  (50 runs, as `stressStory` had).
- **The Dev panel says what a transition or a host event is** ("send “toggle” handled", "host
  event settled") instead of how many entries it has: a kind's summary is in the formatters'
  table with its header and rows, so a kind can't have one without the other.
- An op's text no longer throws for an `undefined` value.

## 1.0.0-beta.3

Components have a public interface (pure messages, queries and interfaces), the routing core
is a standalone package, and each core concept now has one name: a view node's class, its
walker kind and its builder match, paths are named after what they hold, and the host hands
drag, sync and dev checks to collaborators.

### Breaking

- **View nodes.** `XEach` → `Each`, `XRender` → `Render`, `XRenderEach` → `RenderEach`,
  `XRenderIt` → `RenderIt`, `XPushView` → `PushView`, `DomNode` → `Element`, `Const` →
  `Constant`, `LookupBindName` → `LookupBind`. `Send`'s kind is `send` (was `action`), so a
  walker overrides `send(node)`. `RenderEach` no longer extends `Each`. `XScope` keeps its name
  for now. `TargetValue`, `SourceKey` and `DragKey` are one `EventArg` node, whose `name` is
  `"targetValue"`, `"sourceKey"` or `"dragKey"`; its kind is `eventArg`, so a walker overrides
  `eventArg(node)` and switches on `node.name`. The `targetValue()`, `sourceKey()` and
  `dragKey()` builders are unchanged.
- **Walkers.** `Walker` only defines `node`, `element`, `attr`, `child` and `handler`. A kind a
  walker doesn't override is visited as a plain node (`renderIt` falls back to `render`,
  `renderEach` to `each`), so `super.field(node)` and the like become `super.node(node)`.
- **Paths.** `UpdatePath` → `KeyPath`. `DispatchPath.resolve()` → `toKeyPath()`,
  `toUpdatePath()` → `toComponentKeyPath()`, `Address.updatePath` → `Address.keyPath`,
  `Drag.keyIn` → `Drag.sourceKeyIn`. `PathBuilder` is gone: a selector function gets a
  `Selector`, which has `field`, `item` and `seqItem`.
- **Types.** `Type` is the base of every field type, and `AnyType` is the one `t.any()` makes,
  so `instanceof AnyType` becomes `instanceof Type`. `UnionType` → `OneOfType`.
- **Handlers.** `MessageSpec` → `HandlerSpec`. `ctx.handled` → `ctx.ran`.
- **Host.** `host.rootComponent` → `host.root`. Drag state lives in `host.drags` (a
  `DragTracker`; `host.drag` still reads the current drag), sync engines in `host.engines` (a
  `SyncEngines`), and dev mode's checks in `host.checks` (a `DevChecks`, null outside dev).
  `startDrag`, `dragOver`, `markDragOver`, `endDrag`, `prepareEngines`, `checkState`,
  `checkSettled`, `reportInvalid` and `checkMessage` are gone from `Host`.
- **Dev mode.** `new Host({ dev: true })` → `new Host({ checks: DevChecks })`, with `DevChecks`
  from `tutuca/dev` (now `src/tutuca.dev.js`), so the core and `dist/tutuca.js` no longer
  carry the checks. On a CDN, `dist/tutuca.dev.js` is the whole core plus dev mode in one file:
  import everything from it instead of `dist/tutuca.js`. `host.dev` is gone. `tutuca/dev` still exports
  the DevTools formatters. `mountTutucaApp` and `startStorybook` keep their `dev` flag.
- **Tasks.** A task's fourth argument is where it goes: a `Target`, fixed by `prepare`, or an
  `Address`. `AnswerTask(ask, outcome, args, request, to, parent)` always comes from the host,
  and `AskTask` takes its request id.
- **Host input.** `EventTask` → `HostTask`, built by `host.send(name, args, { to, now, event,
  node, drag })`, the one way into the tree: a DOM event is routed, its send's args are worked
  out when it arrives (an arg that throws is reported as `eventFailed`, not `taskFailed`), and
  it is sent with `now: true`: ahead of the queue, run before `send` returns. `Task.event` is only on `HostTask`. Build a
  `Task` and call `pushTask` only for a sender other than the host.
- **Names.** A field, a method and a query can't share a name: defining a component where one
  does throws.
- **Environments.** `testEnv` is exported from `tutuca/pbt` instead of `tutuca`; `browserEnv`
  still comes from `tutuca`.
- **pbt.** `EventCommand` and `DragCommand` are no longer exported.

### Added

- **Headless hosts.** `new Host()` needs no `document` or `rootNode`: it renders nothing and
  listens to no events. A component with no views at all renders nothing.
  `host.whenIdle()` resolves once no task is queued and no ask is waiting for its answer
  (`scheduler.pending`, `scheduler.isIdle`).
- **Pure messages.** A handler marked `pure: true` takes no `ctx`: it's sent like any message
  and can also be applied synchronously with `apply(c, name, ...args)`, joining the caller's
  transaction on a draft or returning a new instance. A handler may give `why(self, args)` to
  say why its precondition fails.
- **Queries.** `queries` (getters and functions, installed on the prototype) are
  side-effect-free reads: `query(c, name, ...args)` runs one on a frozen view, and views read
  zero-arg ones with `field()` and others with `$query`. `t.x().public()` publishes a field
  as a query.
- **Interfaces.** `iface(name, operations)` declares pure messages, messages, queries and
  notifies; scopes register them with `registerInterfaces`, and `implements: ["Counter"]` is
  resolved where the component is registered and checked structurally. `t.component` accepts
  interface names and instances. Failures throw `ContractError { code, issues, detail }`;
  `contractOf`, `supports`, `canApply`, `canQuery` and `implementsIface` inspect a component,
  and `host.apply` / `host.query` reach one by selector.
- **Foreign writes.** In dev mode, a handler that writes another component's fields instead of
  applying its pure messages is reported as `messageInvalid` `foreign-write:<Owner>.<field>`.
- **Lint.** New rules: `pure-uses-ctx`, `pure-emits`, `query-mutates-this`, `unknown-query`,
  `query-arity`, `query-arg-type` and `getter-in-methods`.
- **`tutuca/tree`.** The routing core (identities, paths, addresses, the message envelope,
  `MessageContext` and a `Scheduler`) is a standalone package that imports only its siblings.
- **Storybook.** `openStorybook({ document, rootNode, uiStyle, fc, books, compile })` compiles
  the storybook's and the stories' classes and starts it; `ClassCompiler.attach` keeps
  compiling the classes views compute as they render.

### Changes

- A message nobody handled is warned about in one line (its name, the component's and the
  path) instead of with the whole context.
- A task's back references (`parent`, `event`, `node`, `drag`) are non-enumerable, so a failing
  assertion doesn't print the whole DOM.

## 1.0.0-beta.2

Messages are delivered by identity as well as by path, following the tree model in
`spec/tree`: a reply, a `sendAt` or a notification's next hop no longer reaches whatever
component took the path in the meantime. See [`docs/paths.md`](docs/paths.md).

### Breaking

- **Asks are answered in an `answers` section.** `answers: { load: { ok, error, unhandled } }`
  replaces the `xReplyOk` / `xReplyError` / `xHandlerNotFound` messages, and a send can't forge
  one. `ctx.ask` returns a request id, which the answer's handler reads as `ctx.request`.
  Stories answer asks with `step.answer`, tests with `driver.answer`. The lint checks the
  section and warns about an ask a message emits with no answers for it.
- **An ask handler only answers.** It's called with the ask's arguments and `ctx.readOnly()`,
  a frozen view of the asker's scope, path, source key and `now` / `random` / `uuid`, with
  nothing to send with. The ask starts once the task that asked commits, so a failed task
  never starts one, and its answer runs as a task of its own; an answer that throws fails only
  itself.
- **A task made outside a handler is addressed with `task.prepare(root)`.**
  `Host.prepareTask` is gone.
- **A message's context stages what its handler sends** in its own list, which the host
  queues once the task commits.

### Changes

- **Messages carry a sender and a receiver `Address`**, each a path and the identity it
  reached. Every component instance has an identity, fresh when it's made or when a handler
  returns a new one, and kept by updates. `ctx.reply(name, args)` sends to the sender of the
  message being handled; `HOST` is the sender of DOM events and ask answers. A task whose
  receiver was replaced is dropped and reported `stale`; one whose path reaches no component is
  reported `orphaned`.
- **Notifications bubble in one turn.** Their hops are the sender's ancestors when the
  bubble starts and run back to back, ahead of the queue. An ancestor without a handler passes
  one on silently; one that no hop handled is reported `unhandled` once, at the root.
- **A message with no handler is a no-op that's reported** (`Host.notify("unhandled", { task,
  message })`), whatever sent it, a DOM event included: components compose dynamically, so a
  view can send a message its component lacks.
- **The host reports instead of throwing**: a render that throws is `renderFailed`, an event
  the DOM can't route is `eventFailed`, and a stopped host drops late tasks.
- A handler's `emits` contract counts only what that handler emitted.
- `sourceKey` is `null` for a sender in another branch.
- Records and `oneOf` defaults meet the constraints of what they are made of: a record key
  whose default breaks its constraints throws `NoDefaultError` naming the key, and a `oneOf`
  makes its first alternative.

### Fixes

- Morphing matches vnodes only to the nodes render made, so nodes other code puts in a
  rendered element (an extension, a third-party widget, a foreign comment) stay in place.
- Routing and drags read `data-eid`, `data-dragtype` and the drag marks as attributes instead of
  through `dataset`, which MathML elements lack, so a click on a formula reaches its handler.
- The vdom prebuilds constant children and elements once per view, and decides by itself
  which attributes must stay dynamic.

## 1.0.0-beta.1

Tutuca 1.0 is a rewrite. It keeps the core ideas of 0.x, but the API, the view language and the
tooling change a lot, so 0.x apps don't run on it without being ported. The 0.x line ends at
0.15.0.

### What stays the same

- **One immutable state tree.** The app state is a tree of component instances, and every
  update replaces the root with a new value. Views are functions of that state.
- **Handlers mutate a draft.** A handler gets an immer draft and changes it in place.
  Returning a value replaces the component. immer is still vendored, so the core has no npm
  dependencies.
- **Typed fields and named views.** Components declare typed `fields`, a `main` view plus other
  named views, and `methods` that views and handlers can read.
- **Rendering through paths.** The DOM holds no references to instances. Events are routed
  through the dispatch path recorded at render time, and the update goes back in through the
  path to the value that owns it.
- **Messages up, down and across.** A component handles its own events, can send messages to
  components found by a selector, and can raise a message that bubbles up to its parents. A
  request with `Ok` / `Error` replies becomes `ask` with `ReplyOk` / `ReplyError`.
- **Values passed down without threading them through props.** 0.x's `provide` / `lookup` is
  now `provides` / `lookupBind`.
- **Iteration with filters and loop state** (`each` and loops, which were `@each`, `@when` and
  `@loop-with`), **pushed views** for nested components, and **drag and drop**.
- **The checks are part of the library**: a linter, tests that run without a browser, and a
  storybook built from the same component definitions.

### What changes

- **Views are built in JavaScript, not parsed from HTML.** `h(tag, attrs, ...children)`, the
  `tag` / `button` builders and AST helpers (`field`, `send`, `each`, `render`, `$if`,
  `pushView`, `scope`, ...) replace the `html\`...\`` templates, the `@`/`:` directives and the
  value grammar (`.x`, `$x`, `@x`, `^x`, `*x`). Macros are gone; use JavaScript functions that
  return view nodes.
- **Explicit schemas.** Field types come from `t.*` (`t.number()`, `t.string()`, `t.array()`,
  `t.option()`, `t.enum()`, `t.record()`, `t.oneOf()`, `t.map()`, `t.component()`, ...) rather than being inferred
  from default values. They feed validation, the lint, property-based tests and sync.
- **Handlers.** `receive` and `intent` merge into one `on` table. A handler is called as
  `handler(next, args, ctx)`, with `next` being the draft, and can declare a contract (`args`,
  `sourceKey`, `pre`, `post`, `emits`). Components can declare `invariants`. Contracts and
  invariants are checked in development and in tests.
- **The host.** `tutuca("#app")`, `registerComponents` and `app.state.set` are replaced by
  `new Host({ document, rootNode })`, `host.scope.register({...})` and `host.start(instance)`.
  Scopes nest, and they also hold the handlers that answer `ask`.
- **A controlled world.** Handlers read time and randomness through `ctx.now()`,
  `ctx.random()` and `ctx.uuid()`, so test runs and sync replays repeat.
- **Styling.** The scoped `style` / `commonStyle` / `globalStyle` CSS is gone. `tutuca/classes`
  lists the class names a view uses, for CSS tools that need them.
- **Packaging.** The package ships its ES module sources (`src/`) with one export per area
  (`tutuca`, `/vdom`, `/dev`, `/lint`, `/classes`, `/pbt`, `/storybook`, `/element`,
  `/playground`, `/history`, `/sync`, `/sync/remote`, `/automerge`). The CDN bundles are
  `dist/tutuca.js` and `dist/tutuca.min.js`. jsdom, prettier and chai are no longer
  dependencies. `fast-check` and `@automerge/automerge` are optional peers.
- **Removed:** the `tutuca` CLI (`get`, `list`, `show`, `lint`, `render`, `test`,
  `storybook`, `install-skill`, `agent-context`, ...), the bundled agent skill, the
  `tutuca/components` inspector components, the `getTests()` / `getExamples()` module
  conventions and the `.dev.js` auto-discovery. The linter, tests and storybook are now used
  as libraries.

### New

- **Property-based testing** (`tutuca/pbt`): arbitraries generated from field schemas and a
  headless `Driver` that runs message sequences and shrinks failures.
- **Sync** (`tutuca/sync`, `tutuca/sync/remote`, `tutuca/automerge`): a schema-guided diff,
  per-field sync levels and pluggable engines that persist state or share it across tabs and
  devices. State saved by another version of the components is adapted and reported. See
  [`docs/sync.md`](docs/sync.md).
- **History** (`tutuca/history`, `tutuca/history/bar`): step through states one user action
  at a time. Going back is applied as a change, so storage and peers follow.
- **Storybook stress tests**, with a log of each run and its shrink attempts.
- **`<tutuca-app>`** (`tutuca/element`) and **`<tutuca-playground>`**
  (`tutuca/playground`), which edits a book of stories in CodeMirror and runs it live, keeping
  state across edits.
- **DevTools formatters and an inspector panel** (`tutuca/dev`).
- **A formal model** of the semantics in PLT Redex (`spec/`), kept in sync with `src/`.
