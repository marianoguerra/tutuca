# Tutuca

A framework for live component systems.

> Write components that do one thing and do it well.\
> Write components to work together.\
> Write components to handle messages, because that is the universal interface.
>
> — Inspired by [Peter Salus](https://en.wikipedia.org/wiki/Unix_philosophy#Origin)

> Components to me means only messaging, local retention and protection and hiding of
> state-process, and extreme late-binding of all things.
>
> — Inspired by [Alan Kay](https://userpage.fu-berlin.de/~ram/pub/pub_jf47ht81Ht/doc_kay_oop_en)

> The problem with current components is they’ve got all this implicit environment that they
> carry around with them. You wanted a banana component but what you got was a gorilla component
> holding the banana component and the entire jungle component.
>
> — Inspired by [Joe Armstrong](https://www.johndcook.com/blog/2011/07/19/you-wanted-banana/)

## The Core Model

A tutuca system is a **tree of immutable components**.

**A component is self-contained**: nothing in it depends on where it sits in the tree, and it
never assumes or requires the presence of anything else. Because nothing outside can reach in, a
component can be understood by reading it alone.

**The only way to change the tree is to deliver a message** [to a component via a path](docs/deliver.md). If the
component has a [handler](docs/handler.md) for that message, it can:

- **Do nothing:** Leave the component unchanged.
- **Update:** Return an updated version of itself.
- **Swap:** Return a component of another type.

In all cases, it can also send messages.

## Small by Design

The core of tutuca is **~2,000 lines of JavaScript** that you can [read](src/).

## An Open, Dynamic World

**Most UI libraries assume a closed, static world**: the whole application shares a lexical
scope, and its parts are composed in source code that names them ahead of time.

**Tutuca is designed for an open, dynamic world**. Components are self-contained units that are
registered, instantiated, and composed while the system runs. They live in a dynamic [scope tree](docs/scope.md)
that can be manipulated at runtime, enabling live systems.

The only thing a component shares with others is the scope it is registered in. This is the main
constraint that guides tutuca's design.

**In an open world, there is no place to put glue**—nothing written ahead of time can know what
will be composed. So composition requires none, even when everything _is_ known ahead of time.
That constraint makes tutuca a good fit for closed-world applications too: **with no glue to
write, most of the code is essential complexity**.

## Messaging

**Components only interact by sending messages**:

- **[SendAt](docs/tasks.md):** Send a message down the component tree using a path relative to the current
  component.
- **[Notify](docs/tasks.md):** Bubble a message up the component tree to the root, and then to the host.
- **[Ask](docs/ask.md):** Send a message up the scope tree.
- **[Reply](docs/tasks.md):** Send a reply to the source of a `SendAt` or `Notify`.

**The outside world interacts with the component tree the same way**—by sending messages like
`SendAt`. If a component replies to one of these messages, the [host](docs/host.md) may handle it.

## Execution & Task Groups

**All messages are added to a [queue](docs/queue.md), and the host dispatches them one at a time**.

Each message keeps its provenance. **All messages derived from a single origin form a
[task group](docs/task-group.md)**, which can be observed for completion, progress, or timeout—and canceled as a whole.

## Views & Targets

**A component can be displayed in a target by providing one or more views for it**. A [view](docs/view.md) has a
name and a tree of nodes and expressions describing how the component turns into a concrete tree.

Views can influence how components further down the tree are rendered, either by specifying a
view for the next component only or by pushing it onto a [view stack](docs/target.md). Each component selects the
best matching view from the stack in order, defaulting to its main view if none matches.

**The component tree is transformed into a target tree, which the target then displays**. If the
target is interactive, interactions at the tree level become messages sent by the host to the
path where they happened. Unlike queued messages, interactive messages are dispatched
immediately.

**Tutuca ships with three targets**—DOM, TUI, and Markdown—**and you can [implement your own](docs/target.md).** A
component can support as many targets as it wants, or none. **Target views are independent from
the component**, though tutuca provides convenience syntax to declare them together across
different tutuca flavors—combinations of [core](docs/component.md),
[porcelain](docs/porcelain-component.md), and [effect](docs/effect-component.md) paired with
[DOM](docs/target-dom.md), [TUI](docs/target-tui.md), [Markdown](docs/target-md.md), or
[any other target](docs/target.md).

The [landing page](https://marianoguerra.github.io/tutuca/) shows each of these as an example
that runs and can be edited. The smallest one, a counter:

```js
import { app, component, messages, Schema } from "./dist/tutuca.full.js";

const Msg = messages({ inc: {}, dec: {} });

const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: Schema.Number }),
	messages: Msg,
}).make({
	on: {
		inc: (draft) => {
			draft.count += 1;
		},
		dec: (draft) => {
			draft.count -= 1;
		},
	},
	view: (h, m) =>
		h.div(
			h.button({ "on:click": Msg.dec() }, "-"),
			h.span(m.count),
			h.button({ "on:click": Msg.inc() }, "+"),
		),
});

app({
	root: counterSpec.make(),
	container: document.getElementById("app"),
	specs: [counterSpec],
});
```

## Contents

- [What is in it](#what-is-in-it)
- [Getting started](#getting-started)
- [For app authors](#for-app-authors)
- [For readers of the code](#for-readers-of-the-code)
- [For contributors](#for-contributors)
- [Concepts](#concepts)
- [Module reference](#module-reference)
- [Good to know](#good-to-know)
- [License](#license)

## What is in it

| Layer | Where | What it is |
|---|---|---|
| Modules | `src/*.js` | The 19 concepts of the core: types, records, paths, messages, nodes, views, components, targets, delivery, tasks and the host. |
| Targets | `src/target/` | Where a tree is shown: the DOM (through a small virtual DOM), a terminal, markdown. |
| Utilities | `src/util/` | Built on the modules: walking a view without evaluating it, a stylesheet from the class names views use, locators for finding things in a tree. |
| Extras | `src/extra/` | What an app may want and the core doesn't need: a complete schema, contracts and invariants, sync (local storage, a relay, Automerge), history, linting, caches, and a test driver with stories, rules and exploring. |
| Porcelain | `src/porcelain/` | The short syntax: `Schema.String`, `send("add")`, `html.tags`, `component({ name, model }).make({ on, view })`, `app(...)`. Each view, path and type function gives exactly what the matching class gives with `new`. |
| Bench | `src/bench/` | Components that host an example live: `<tutuca-app>`, a place that asks for an app, `<tutuca-bench>`, the example with its stories stepped through, its state, its asks and its time by hand, exploring and lint, and `<tutuca-storybook>`, one of many. It runs in memory too, with no page. |
| Playground | `src/playground/` | `<tutuca-playground>`: a bench, and an editor of its source beside it. |
| Effect | `src/effect/` | The same components written with [Effect](https://effect.website/)'s schemas, and asks answered by Effect services: `toType`, `component`, `messages`, `ask`, `uses`, `answer`, `app`. Tutuca's own types are written as Effect's are, so this layer is thin, and it is the only one that imports something that isn't Tutuca's. |

Its properties:

- **Plain JavaScript.** Every module is an ES module that runs as written, in a browser or in
  Node. Types are in a `.d.ts` beside each module.
- **One runtime dependency.** [Immer](https://immerjs.github.io/immer/), vendored in
  `deps/immer.js`. The Effect layer (`src/effect/`) needs Effect 4 besides, which whoever uses
  it provides: nothing else imports it.
- **Immutable state.** Instances are frozen and hold strings, numbers, booleans, arrays, plain
  objects and other components. A change gives the next instance with the same id.
- **Explicit underneath.** Modules and extras take everything written out
  (`new StringType()`, `new Send("add", { text: new EventArg("value") })`). The convenient
  syntax is a separate layer that adds no concept.
- **Nothing global.** Time, randomness, who answers an ask and the document are all given, so
  a run is reproducible and a test needs no browser.
- **Understandable before fast.** The modules keep no caches. Caching is opt-in through extras
  (`extra/tree-cache`, `extra/lowering`), which `app()` turns on by default.
- **Layered.** Each module imports only the modules its concept needs, and nine of the core
  modules import nothing at all. A test enforces what each may import.
- **Documented and tested per module.** Every module has a worked example in `docs/` and its
  own test file in `tests/`.

## Getting started

### In an app

```sh
npm install tutuca
```

```js
import { app, component, Schema } from "tutuca"; // the full bundle
import { Driver, story } from "tutuca/test"; // beside it, in tests
import { Host } from "tutuca/src/host.js"; // or one module, with its types
```

`tutuca` is the full bundle; `tutuca/core`, `tutuca/tui`, `tutuca/dev`, `tutuca/lint`,
`tutuca/test`, `tutuca/playground` and `tutuca/effect` are the others ([Bundles](#bundles) says
what each is for), and `tutuca/dist/*` their files, the `.min.js` among them, for a page with
no bundler. Bundles share their chunks, so any of them together load one copy of each module.
`tutuca/src/<module>.js` is a module as it is written, with its types beside it. A bundle has
its types too (`dist/tutuca.<name>.d.ts`), which are those of the modules it exports
([Types](docs/types.md#the-bundles) says which names it leaves out). Import from the bundles
or from `src/`, not from both: each has its own copy of every class. A type alone
(`import type`) may come from either.

### A storybook

A book is a module that says an example: `export default { root, specs, book }`, the book's
stories and rules written with `tutuca/test`. A page shows the books it links to, each on a
bench where its stories are stepped through, what is done by hand is recorded, and its rules are
explored:

```html
<tutuca-storybook>
	<a href="./stories/counter.js">Counter</a>
</tutuca-storybook>
<script type="module">
	import { defineBenchElements } from "tutuca/playground";
	defineBenchElements(window);
</script>
```

[`bench/element`](docs/bench-element.md#in-a-project-of-your-own) says how, with an import
map or with a bundler, and how the views' class names are made one stylesheet.

### In this repository

Requirements: Node.js 22.18 or later (the test suite runs a `.ts` file directly).
[`just`](https://github.com/casey/just) is optional, and graphviz only for `just graph`.

```sh
npm install
npm test          # builds dist/, then runs every test
just example app  # builds dist/, serves the repo and prints the page's URL
just tui app      # the same app in the terminal
```

Without `just`: `npm run dist`, then `npm run serve` and open `examples/app/index.html`, or
`node examples/app/tui.js`.

## For app authors

### Bundles

`npm run dist` writes ES module bundles to `dist/`, each also as `.min.js` with a source map,
with immer included, and each with its types beside it (`.d.ts`). `dist/` is not checked in.

| Bundle | Contains | Use it |
|---|---|---|
| `tutuca.core.js` | every core module and the DOM target | for the explicit API only |
| `tutuca.full.js` | the core, plus the utilities, extras and porcelain an app runs with, and the markdown target | for a page |
| `tutuca.tui.js` | the full bundle with the terminal target in place of the DOM target, and without what is of use only with the DOM's (`extra/lowering`, `porcelain/app`) | for a terminal app |
| `tutuca.dev.js` | checks, the checking cache, the path tree | beside full or tui, while developing |
| `tutuca.lint.js` | `lint` | beside full or tui |
| `tutuca.test.js` | the driver, stories, rules and exploring, a seeded world, locators | beside full or tui, in tests |
| `tutuca.playground.js` | `<tutuca-app>`, `<tutuca-bench>`, `<tutuca-storybook>` and `<tutuca-playground>`, and what they are made of: the bench and what stories and exploring need | beside full, in a page that shows an example live, with or without its source |
| `tutuca.effect.js` | components written with Effect's schemas and asks answered by Effect services | beside full, in a page that uses Effect. Effect isn't in it: it imports `"effect"`, which the page provides (an import map, or a bundler), so the schemas and layers the page writes are made with the same one. The landing page names `dist/effect.js`, which `npm run dist` bundles for the examples, in its import map |

Code shared by two bundles is in `dist/chunks/`, so any combination loads one copy of each
module. A bundle is its file plus the chunks beside it. `entries/` says what each one exports.

In the full and tui bundles, `StringType` and the other schema types, `ComponentSpec`, `ComponentType`,
`AnyComponentType`, `query` and `Host` are the complete versions from the extras (`extra/schema`, `extra/component`,
`extra/host`). In the core bundle they are the core modules' own.

You can also import any module directly from `src/`: nothing needs compiling.

### Writing an app

- [docs/porcelain-component.md](docs/porcelain-component.md): a component, its handlers and
  its views.
- [docs/porcelain-view.md](docs/porcelain-view.md) and
  [docs/porcelain-tags.md](docs/porcelain-tags.md): what goes in a view.
- [docs/porcelain-schema.md](docs/porcelain-schema.md): field types.
- [docs/porcelain-app.md](docs/porcelain-app.md): joining a host and a DOM target, and the
  lines `app()` stands for when you join them yourself.

`app()` joins a host and a DOM target. Written out, for any target:

```js
const host = new Host(root, { requestTurn: (run) => setTimeout(run, 0), budget: 16 });
target.render(host.root);
host.afterTurn((root) => target.render(root));
target.onMessage = (path, message) => host.arrive(path, message);
```

### With Effect

A component is written the same way with Tutuca's own `Schema` or with
[Effect](https://effect.website/)'s. Tutuca's types have Effect's names (`Schema.Struct`,
`Schema.Array`, `check`, `annotate`), so only the imports differ:

```js
import { Schema } from "effect";
import { component, messages } from "./dist/tutuca.effect.js";
```

A schema is made the Tutuca type of the same kind, with its checks and what is said about it,
and what comes of it is a component like any other. What Effect adds is by the types: brands and
refinements, and asks as services. An ask a component uses is something an Effect `Layer`
provides, and `app` doesn't compile until its layer provides every one.

- [docs/effect-component.md](docs/effect-component.md): a component written with Effect's
  schemas, and what Effect adds over Tutuca's own.
- [docs/effect-schema.md](docs/effect-schema.md): what each schema is to Tutuca, and what it
  has no type for.
- [docs/effect-app.md](docs/effect-app.md): asks answered by services, and what comes of them.

### Testing an app

A story says where something starts, what is done to it and what holds, as data. A book holds
stories and the rules that hold over every run. It runs with no browser and no DOM, against
any target's views:

```js
import { defineViews, TextTarget } from "./dist/tutuca.full.js";
import {
	always, book, byRole, byText, check, clicks, holds, shows, story,
} from "./dist/tutuca.test.js";

const counterBook = book("Counter", {
	target: () => defineViews(new TextTarget("dom"), counterSpec),
	stories: [
		story("plus adds one", {
			make: () => counterSpec.make(),
			acts: [clicks(byRole("button", "+")), shows(byText("1"))],
		}),
	],
	rules: [always(holds("it is never below zero", (root) => root.count >= 0))],
});

const report = check(counterBook, { explore: { random: true, exhaustive: true } });
console.log(String(report));
// Counter: broken, at tree
//   ✓ plus adds one
//   random: 14 runs, then
//   Counter › explored
//     1. fires click on the text "-": failed: always holds: it is never below zero: it doesn't hold
//   exhaustive: 2 states, then
//   Counter › explored
//     1. fires click on the text "-": failed: always holds: it is never below zero: it doesn't hold
```

The stories are runs somebody wrote. Exploring makes others from what is shown (what can be
clicked, typed and answered), at random and every way, and checks them by the same rules:
what it finds is the shortest run that breaks one, written as a story. What needs a page
(focus, layout) is said by the act that needs it, and is left out, saying so, where there is
none.

See [docs/porcelain-story.md](docs/porcelain-story.md) for writing stories,
[docs/extra-story.md](docs/extra-story.md) for acts, claims and rules,
[docs/extra-explore.md](docs/extra-explore.md) for exploring a book and what is covered,
[docs/extra-driver.md](docs/extra-driver.md) for driving a host by hand, and
[docs/extra-lint.md](docs/extra-lint.md) for finding mistakes in components and views without
running them.

### Examples

Each example keeps its components and views in files that touch no DOM. `main.js` joins a host and a
target and supplies what is outside (time, storage, the address bar): written out in `counters`, and
through `styledPage` in the others (`examples/margaui/page.js`: `app()` once the styles are ready, with `readSaved` and `writeSaved` for what a page keeps in storage). The
terminal ones are run by `runTerminal` (`examples/sync/terminal.js`). Where there is a
`tui-views.js` (counters, app, kanban), it has the same components' views for a terminal and `tui.js` runs
them there. Where there is a `stories.js` (counters, app, drawing, kanban), it has the example's
stories, run by the `stories.test.js` beside it (app's are of its Todos tab alone); the tour's are
in each file. One runner lints and runs them all (`examples/run-stories.js`), and one list names
the tour's examples (`examples/playground/tour.js`).

| Example | Run | What it is |
|---|---|---|
| playground | `just example playground` | the examples of the landing page (`examples/tour/`), each beside its source in an editor, on a bench: its stories stepped through, its state, exploring and what lint finds |
| storybook | `just example storybook` | the books of the examples, each on a bench when it is opened |
| compare | `just example compare` | the same examples three ways, side by side: with the core alone, with the extras, and with Effect |
| counters | `just example counters`, `just tui counters`, `just gtk counters`, `just gpui counters` | a list of counters; the same components in a page, a terminal, a GTK window and a GPUI window |
| margaui | `just example margaui` | the counters with other views, styled by the CSS margaui generates for the class names in them |
| app | `just example app`, `just tui app` | tabs holding the counters, TodoMVC, a picker that becomes any other example, two shops in two scopes, searches that ask as you type, a filtered, sorted and paged list of books, a JSON viewer and editor, and a tracker whose sections show what it provides |
| drawing | `just example drawing` | an SVG sketchpad: shapes drawn with the pointer, moved, layered, restyled, undone and redone, saved as an `.svg` file |
| kanban | `just example kanban`, `just tui kanban`, `just gtk kanban`, `just gpui kanban` | a board with lists and cards, composers, renaming in place and drag and drop, kept in the page's storage; the same components in a page, a terminal, a GTK window and a GPUI window |

What each one demonstrates:

| Example | Shows |
|---|---|
| playground | `<tutuca-playground>` given CodeMirror as its editor; an example as a module that says what `app()` takes |
| storybook | `<tutuca-storybook>` with a link for each book; what is done on the stage recorded as acts, asks answered by hand, exploring |
| tour | one thing each, in the order `index.html` tells them: a component; a component becomes another; components in a component; events as messages; a reply; drag and drop; an ask; a task group; two views of one component; contracts. Each is written three ways: `<name>.js` with the extras and the short syntax, `<name>.core.js` with the core's classes alone (its views given to the target with `views`; its stories are written with the test bundle, and the board's make the full bundle's `Drag`), and `<name>.effect.js` with Effect's schemas, the same but for its imports (and the search's ask answered by an Effect service) |
| compare | the tour's three ways side by side, each in a playground |
| counters | `notify`, `sourceStep`, `RenderEach` |
| margaui | views read without being evaluated (`util/walk`), the same components with other views |
| todos | inputs that keep their focus, a filtered list (`Loop`), `blur`, the `focused` attr, messages from outside the tree (the hash), reactions (`On`: Enter and Escape of one input), drag and drop (`stepTo`, `DropHalf`), attrs set as properties (`indeterminate`, `className`, `htmlFor`) |
| tabs | a generic holder (`AnyComponentType`), an abstract path (`SelectedItemStep`), a custom view expression |
| picker | `Replace` as the answer to an ask: what it offers is data, and the component it becomes is made when picked, by whoever answers in its scope |
| shops | `sendAt`, `forwardAt`, `reply`, `ask` and its answers, two scopes, the host as parent, turns, `init`, refs (`refFor`, `makeRef`) |
| books | one `Loop` with every hook: `prepare`, `iter`, `identity`, `enrich`; `locals` and `WithLocals` |
| json | the view stack (`PushView`), `RenderItem`, `Replace`, a loop's `prepare` and `enrich` |
| tracker | `provides` and `Provided`, a notification going up the way a thing was reached, `context.provided` in a handler |
| search | `cancelAsk`, an ask's time limit, answers checked by id, a `ComponentType` default made in a scope |
| drawing | an `Interface` (`Shape`) held in a list and changed by `apply`, pointer positions in canvas coordinates (`svgPoint`, `+capture`), keys as reactions (`held: ["ctrl"]`), undo as a `Replace`, an ask the page answers |
| kanban | one drop handler per list (`eventDrag`, `dropIndex`, `dropHalf("x")`), a card moved between lists by pure messages (`apply`), composers (`focused`, Enter and Escape as reactions); in the terminal, an argument that reads where a drop landed from what the target laid out (`TuiEventContext`'s `laid`) |

### Syncing

Each example page of an app (counters, margaui, app, drawing, kanban) reads `sync` from its query string and keeps its root accordingly
(`examples/sync`). A bar in a corner of the page switches between them.

| Query | The root is kept |
|---|---|
| none | nowhere by sync: `app` and `kanban` keep theirs in the page's storage by hand |
| `?sync=local` | in this browser's storage |
| `?sync=tabs` | the same in every tab, through a relay in a SharedWorker; the first change wins |
| `?sync=automerge` | the same in every tab, through an Automerge document (its URL goes in `&doc=`); concurrent changes merge |
| `?sync=relay` | as `automerge`, through the Automerge community's relay, so other browsers on the same address join in |

The terminal examples take `--sync local` (a file) and `--sync relay [--doc automerge:…]`
(`just tui app --sync local`), and so do the kanban's GTK and GPUI windows
(`examples/sync/node.js` is what they all read their arguments with).
Given the `doc` of a page's address, the terminal and the page show the same root. With no
`--doc`, the terminal makes a document and prints the query to open it with.

#### One board, four ways

The kanban shows one board in a page, a terminal, a GTK window and a GPUI window at once, the
same through the relay: a change in any of them is in the others.

1. `just example kanban`, then open the page with `?sync=relay`. The address gets a `&doc=automerge:…`.
2. `just tui kanban --sync relay --doc automerge:…`, with that document.
3. `just gtk kanban --sync relay --doc automerge:…`, with it too (Node 26.7 or later).
4. `just gpui kanban --sync relay --doc automerge:…`, with it too (once `cd gpui && npm install`).

The GPUI window's shell runs no WebAssembly, so no Automerge: the process that starts it holds
the document, and the window's host is kept the same as that one over a socket of the machine
(`examples/sync/pipe.js`).

What each shares is `examples/kanban/kanban.js`: the components, their state and messages,
what each composer types into and commits with, and what a drop on a list says. What each
has of its own is its views (`web-views.js`, `tui-views.js`, `gtk-views.js`, `gpui-views.js`)
and how it starts (`main.js` with `index.html`, `tui.js`, `gtk.js`, `gpui.js` with `gpui-app.js`). `node examples/kanban/lines.js` counts them.
Sync is none of them: it is `examples/sync`, the same for every example.

What is being typed or dragged is not synced, and what belongs to one person (a tab, a filter,
a tool) stays local: each such field says so where it is declared
(`Schema.String.annotate({ "tutuca/sync": "local" })`). The examples load Automerge from `dist/automerge.js`, which
`npm run dist` bundles for them. It is not part of any Tutuca bundle: `extra/sync-automerge`
is given Automerge.

## For readers of the code

Read the core modules in this order. Each one's doc in `docs/` is a worked example, and each
uses only modules that come before it.

1. **What is held, and where:** [`schema`](docs/schema.md), [`record`](docs/record.md),
   [`path`](docs/path.md)
2. **A tree from a value:** [`message`](docs/message.md), [`node`](docs/node.md),
   [`loop`](docs/loop.md), [`view`](docs/view.md)
3. **Components:** [`scope`](docs/scope.md), [`handler`](docs/handler.md),
   [`ask`](docs/ask.md), [`component`](docs/component.md)
4. **A tree of components on a target:** [`provide`](docs/provide.md),
   [`target`](docs/target.md)
5. **A message changing the root:** [`deliver`](docs/deliver.md)
6. **Running:** [`state`](docs/state.md), [`task-group`](docs/task-group.md),
   [`queue`](docs/queue.md), [`tasks`](docs/tasks.md), [`host`](docs/host.md)

Within a module, definitions follow the same order: a definition comes after what it names.

Nine modules import nothing and can be lifted out and used alone: `schema`, `path`, `message`,
`loop`, `scope`, `ask`, `state`, `task-group`, `queue`. So can `target/vdom`, `target/drag` and
`target/cells`.

Then pick a target ([`target/dom`](docs/target-dom.md), [`target/tui`](docs/target-tui.md),
[`target/md`](docs/target-md.md)) and whichever extras interest you. The
[Concepts](#concepts) section below summarizes the ideas, and the
[Module reference](#module-reference) lists every module with what it defines and imports.

`just graph` writes the import graph as `graph.dot` (and `graph.svg` with graphviz).
`just graph extra/lint` draws one module and what it stands on. `just loc` prints the line
counts of each layer's code, types, docs and tests.

## For contributors

### Layout

| Path | Contents |
|---|---|
| `src/<module>.js`, `.d.ts` | a core module and its types |
| `src/target/`, `src/util/`, `src/extra/`, `src/porcelain/`, `src/bench/`, `src/playground/`, `src/effect/` | the other layers, one file per module, each with its `.d.ts` |
| `docs/<module>.md` | a module's worked example; other layers are prefixed: `target-`, `util-`, `extra-`, `porcelain-`, `bench-`, `playground-`, `effect-` |
| `tests/<module>.test.js` | a module's tests, prefixed the same way |
| `entries/` | what each bundle exports |
| `examples/` | the example apps and their tests |
| `scripts/` | `dist`, `site`, `vendor`, `loc`, `graph` and the cache benchmark |
| `.github/workflows/` | `test` (lint, types, tests) on every push and pull request, `pages` (the site, once `test` passes on main) and `release` (a GitHub release for a `v*` tag) |
| `deps/immer.js` | immer, vendored |
| `dist/` | the bundles (generated, gitignored) |

### Tasks

`just` lists every task. The main ones:

| `just` | `npm run` | Does |
|---|---|---|
| `check` | | lint, check the types, then test: run it before a commit |
| `test` | `test` | build `dist/`, then run the tests in `tests/` and `examples/` |
| `test-file record` | | build `dist/`, then one module's tests (`.test.js` or `.test.ts`) |
| `test-only "Swap"` | | the tests whose names match |
| `watch` | | rerun the tests on every change; `dist/` is built once, as it starts |
| `lint` | `lint` | biome's lint and format check |
| `fmt` | `fmt` | format and apply safe fixes |
| `ts` | `check:ts` | build `dist/`, then `tsc` over every `.d.ts` and the tests written in TypeScript (`tests/usage*.test.ts`) |
| `dist` | `dist` | write the bundles |
| `site` | `site` | build `dist/` and the site GitHub Pages serves (the landing page, the examples, the docs) into `_site/`; `just site` serves it too |
| `vendor` | `vendor` | rebuild `deps/immer.js` |
| `publish-dry`, `publish` | | what `npm publish` would pack, and publishing it as `latest` |
| `release patch` | | `npm version`, then push the commit and its tag |
| `bench 2000 10` | `bench` | time updates with no cache, cached trees, and cached trees and vnodes |

To update immer: bump it in `package.json`, then `just vendor` (or `npm install`,
`npm run vendor`, `npm test`).

To release: say what changed in `CHANGELOG.md`, then `just release <version>` (`npm version`
and a push with its tag, which `.github/workflows/release.yml` makes a GitHub release of) and
`just publish` (`npm publish`), which lints, checks the types and tests first
(`prepublishOnly`), so `dist/` is built from what is published. The package is `src/`, `deps/`, `entries/`, `docs/` and the
bundles of `dist/` (`files`), and what it is imported by is `exports`:
`tests/entries.test.js` holds each path it names to a file.

### Conventions the tests enforce

- **Imports.** `tests/imports.test.js` holds the table of what each module imports, and holds
  to it the [Module reference](#module-reference) and the "Imports" sentence of each module's
  doc: a new import is added in the three. No module imports a utility or an extra, and nothing
  before `src/porcelain/` imports porcelain: the bench and the playground, which come after
  it, are written as apps and do. Tests may use any earlier module, any extra and
  the porcelain. The tables are about what runs: a `.d.ts` may name a type from any module.
- **Types.** `tests/declarations.test.js` checks that each `.js` exports exactly what its
  `.d.ts` declares and that classes have the declared members, and set the declared fields. `tests/usage.test.ts` checks
  what the types infer and refuse. A signature change is followed in the `.d.ts` by hand. See
  [docs/types.md](docs/types.md).
- **Entries.** `tests/entries.test.js` checks that every module is exported by a bundle, but
  what a target stands on (`target/vdom`, `target/cells`). A new module gets a line in
  `entries/`.

### Conventions of the code

- A domain concept is a class named for it, with its behaviour as methods. A new kind of thing
  is a subclass of the base that exists for it (`Type`, `ViewExpression`, `Task`, `Target`,
  `Scope`), not a `kind` key or a registry entry.
- A module imports another exactly where it needs it and calls it directly.
- A module comes as late in the order as its concept allows: a record knows nothing of
  messages, a view nothing of components, a host nothing of targets.
- Modules and extras take their arguments written out. Short forms go in `src/porcelain/`.
- State holds no `Map` or `Set`.
- Nothing reaches for a global: time, ids, randomness and the document are passed in.
- The modules and the virtual DOM keep no caches or precomputed shapes. A module has only the
  place where one is asked for (`target.cache`, `target.lowering`), and what fills it is an
  extra.

## Concepts

### Data

- **A type** says which values are valid and what a field starts with. An invalid value is
  replaced by the default, never converted.
- **A record** is a spec (a name, typed fields, methods) and its instances. An instance is a
  plain object: its methods on the prototype, its fields as its own keys, and one symbol,
  `tutucaSym`, holding its `RecordInfo`: an `id`, its `spec` and the `scope` it was made in.
- **Instances are frozen**, and so are the lists and maps they are made with. `update(instance, change)` gives the next one with the same
  `RecordInfo`, so the same id: the same thing, later. A change that changes nothing gives
  back the very same object, and everything downstream relies on that to do nothing.

### Paths

- **A `Path`** is concrete. It says where something is, in steps of `FieldStep`, `IndexStep`
  and `KeyStep`. It is what reads and writes, and what a message is delivered at.
- **An `AbstractPath`** is written by a person, relative to a component, and may say how to
  find something rather than where it is (`SelectedItemStep`: the item another field names
  now). It is resolved against the component into a `Path` at the moment of use.

### Messages

- **A `Message`** is a name and named arguments. The name is what its handler is found by.
  What its args look like is a shape, said apart from the name: `message("Took", Count, args)`
  checks the args against it, and `messages({ Took: Count, Baked: Count })` gives a function
  for each name (`Msg.Took(args)`). Sending never names the receiver's type: two components
  that share no declaration agree on a name and each says the shape it expects.
- **An `AbstractMessage`** has arguments still to be resolved, in a context that exists only
  when it is about to go. `EventArg("value")` is read from the event.
- **One tree becomes another in one way:** a `Message` is delivered at a `Path`
  (`deliverMessage`).

### Components

- **A component spec** is a record spec plus named sections: `on` (message handlers), `answers`
  (what to do with the answers to its asks), `queries` (what others may read of it), `loops`
  (how a view goes over one of its collections), `locals` (values a view names), `provides`,
  `meta` (what it says about itself to whoever hosts it) and `init`, which finishes a new
  instance. An instance is a record instance and nothing more.
- **What a component is, is said apart from how it does it** (`porcelain/component`):
  `component(declaration).make(written)`. The declaration says its `model` (what it holds),
  the `messages` it takes and those it `notifies` with, each with the shape of its args, and
  the types of its `queries`. `make` is given the handlers, the queries' functions and the
  views. What the declaration says is kept to: the messages said are exactly those handled,
  and the args of each are checked as it is delivered. A declaration is an interface another
  component may say it implements.
- **A handler** is a function `(draft, args, context)` that changes an immer draft. If it
  returns something, that takes the component's place, and it must be a component.
- **The kinds of handler** (`extra/component`) say what one may do. A `Change` only changes
  the draft. A `Replace` only returns the component that takes this one's place. A
  `PureChange` sends and asks nothing, so `apply(component, name, args)` runs it with no host,
  on an instance or on the draft of a component held by another. With
  `query(component, name)`, that is how a component is read and changed by name without
  knowing its fields.
- **A scope** is where components are registered and made, and where it is said who answers an
  ask. The same spec made in two scopes asks the same thing and gets different answers.
- **A ref** (`"editor/Item"`) names a component and the scope it is made in. A scope's children
  have names, so a ref is what it takes to write an instance down and make it again in its
  scope (`makeRef`, or `remakeRef` when every field was written down and `init` shouldn't run).

### Causing more messages

A handler uses its `context`. Nothing happens while the handler runs: each call adds tasks.

| Call | Goes | Found by |
|---|---|---|
| `sendAt(abstractPath, message)` | down, to a component this one holds | an `AbstractPath`, resolved when the message is about to be delivered |
| `forwardAt(abstractPath, message)` | the same, keeping the original sender | the same |
| `notify(message)` | up, to every component this one is in, then the host | the ancestors of its `Path` |
| `reply(message)` | back to whoever sent the message being handled | the task's `from`, an `Address` |
| `ask(ask, args, { timeout })` | to whoever answers | the scopes the component was made in, not the tree it is in |
| `now()`, `uuid()`, `random()` | nowhere: read at once | what the host was given for them |

- **Notifications.** `stopNotification()` ends one: its hops are in a `TaskGroup` of their own,
  which it cancels. What the hops' handlers asked for is not in that group and goes on.
- **Task groups.** Every task is in the group of the task that caused it.
  `sendAt(abstractPath, message, { settled, progress, timeout })` puts the message in a group of
  its own and returns its id. The component is told, by those messages, as the group
  progresses and when it is over, and `cancelGroup(id)` gives it up. `host.send` and
  `host.cancelGroup` do the same from outside. A message sent or asked `detached` is in no
  group: nobody watching the cause waits for it, and cancelling the cause doesn't cancel it.
- **Asks.** An `Ask` is a name. The same one is written where it is asked, where a scope says
  who answers it, and where the component says what to do with the answer (`AnswerHandler`).
  The answer is `ok`, `error`, `timeout` or `unhandled`, at once or when a promise settles. An
  ask is answered once: anything after is dropped. `cancelAsk(ask)` gives up this component's
  waiting asks of that `Ask`, and whoever answers is told through an `AbortSignal`.
- **Addresses.** An `Address` is a path and an id. A reply goes to the sender's address and an
  answer to the asker's. If by then the path leads to another component, or to none, the task
  doesn't run: the path says where, and only the id says it is still the same one.
- **Siblings.** Two components that can't see each other talk through what holds them both:
  one notifies up, the holder forwards down, the other replies.
- **What a component needs from others** it says (`uses`, in `extra/uses`): a message it sends
  to someone it may not know, an ask it asks, a component its scope has under a name, a value
  it is provided, each by name and with the shape it expects. It is found in the scope when
  the component runs, so components loaded at different times need not import each other. A
  handler reads each as `context.uses.<key>`, and what isn't met is something to ask about
  (`unmetUses`) and show, not something thrown as the app loads.

### Views and trees

- **A view** is a tree with expressions in it (`Field`, `If`, `Each`, `Send`, ...). Evaluating
  it against a component gives a **static tree** of `Text`, `Element` and `PathNode`. That is
  all rendering is. The tree says what to show, not how, and knows nothing of any virtual DOM.
- **A view may be written as a function of what it reads** (`porcelain/view`):
  `(h, m) => h.p(m.count)`. It is called once, as the component is made, and what it gives is
  that tree: `m` stands for the component, and reading it gives the expression that reads it.
  A view stays data, and a name the component doesn't have is found before anything runs.
- **`PathNode`s** record where each piece of a tree came from (path steps) and which thing it
  is (a key: the component's id, or what a loop's `key` says). `Each`, `Render`, `RenderEach`
  and `RenderItem` leave them.
- **A loop** says which collection of a component a view goes over (`of`) and how: what is
  shared (`prepare`), which items and in which order (`iter` or `filter`), what each is known
  by (`identity`) and what else its view gets (`enrich`). However it reorders or pages, each
  item keeps the step of where it really is.
- **Provided values** come down the tree. A component's `provides` names values in it, and
  anything rendered below reads them with `Provided(name)`, from the nearest provider above.
  A thing rendered from a provided value is still where it really is, and the path to it says
  how it was reached (`ProvidedStep`): a message goes where it is, a notification goes up the
  way it came.
- **What a view inherits** from above is one value, `Inherited`: the view stack and the
  provided values. A component's tree depends on that, the component and the view, and nothing
  else, so trees can be kept and given again. A target asks its `cache` for each: `TreeCache`
  keeps nothing, and `extra/tree-cache` keeps the last tree of each component.
- **The view stack** says, from above, which view a component is shown with.
  `PushView("edit", ...)` makes everything below it, at any depth, show its edit view if it
  has one and its main view if not. A newer push wins. A view asked for by name is exact.
- **A `Send` is filled in at two moments:** the view's own parts when the view is evaluated,
  the event's when the event happens and its `AbstractMessage` is resolved.
- **A reaction** (`On` in a view) is a send for only some events of a type (a key, the keys
  held). It also says what is done to the event as it happens (`prevent`, `stop`), which a
  handler would run too late to do.
- **A view can be read without being evaluated:** every expression says its `parts()`.
- **Views belong to a target, not to the component.** A `Target` holds each component's views
  for it and shows trees. The same component is shown on another target by defining its views
  there, and with no target it still runs.

### Targets

- **The DOM target** turns the tree into vnodes and has `target/vdom` change the DOM that is
  there. After `morph(old, new)` the DOM is what `mount(new)` would give, and a node that
  wasn't touched keeps its focus, caret and scroll. A vnode holds no DOM, and the very same
  vnode given again is left as it is.
- It keeps each `PathNode` as a pair of comments and, for an event, reads the path back from
  them.
- **An event is a message like any other.** The target maps it to a `Message` and a `Path`,
  and a component can't tell it from one another component sent. The path is where it
  happened, which may be an item of plain data, and `host.arrive` delivers it to the component
  that place belongs to.
- `focused` and `key` are the DOM target's own attrs, which it doesn't write to the page:
  `focused` says which element gets the focus, and `key` which element it is among its
  siblings.
- **The terminal target** adds each `PathNode`'s steps to the path of what it lays out. It has
  a focus and a pointer, a key press is a `keydown` from the focused node, and a drag is the
  same `Drag` the page uses. It writes only the cells that changed.
- **The markdown target** gives a tree of mdast nodes (`toMdast`) or its text (`toMarkdown`).
- **A drag** is the target's: it keeps what is being dragged and says where a drop may happen.
  The tree hears of it when something is dropped, as arguments of a message.

### The host, and time

- **The host is what the root is in.** It holds the `State` (the root) and the `TaskQueue`,
  has handlers of its own for what is outside the tree (it gets the notifications nobody
  stopped and the replies to what it sent), and decides when tasks run. It knows nothing of
  targets.
- **What a handler reads of the world is given to the host:** `context.now()`,
  `context.uuid()`, `context.random()`. A test gives a host its own (`extra/seeded`) and gets
  the same run every time.
- **Tasks run one at a time, each with all it caused before the next.** What a handler asks
  for runs before anything that was waiting when its message came, so a change and the
  messages it causes to keep others in step are one change to whoever comes next. A task
  that became pointless while it waited says so (`shouldRun`) and is skipped.
- **A turn** is some waiting tasks run together, with something done once at the end. The same
  tasks give the same root in one turn or in many: what changes is how often the tree is
  shown.
- **An event doesn't wait.** `host.arrive` delivers it at once, on the root as it is, and shows
  the result before returning, with all it caused done: the next event finds it so.
- **A stopped host** gives up what waits, tells whoever answers its asks, and takes and runs
  nothing more.

## Module reference

The Imports column is what each module imports at run time.

### Core modules

In reading order.

| Module | Concepts | Imports |
|---|---|---|
| [`schema`](docs/schema.md) | `Type` and its `kind`: `StringType`, `NumberType`, `BooleanType`, `ArrayType`, `RecordType`; `isPlainObject` | none |
| [`record`](docs/record.md) | `RecordSpec`, instances, `RecordInfo` behind `tutucaSym`, `infoOf`, `update` | immer |
| [`path`](docs/path.md) | `PlaceStep`: `FieldStep`, `IndexStep`, `KeyStep`, `EntryStep`; `SelectedItemStep`, `stepOf`; `Path` (concrete), `AbstractPath` (abstract), `Walk` | none |
| [`message`](docs/message.md) | `Message`, `AbstractMessage`, `EventArg`, `EventContext`, `Reaction`, `reactionTo` | none |
| [`node`](docs/node.md) | `Text`, `Element`, `PathNode`; `textOf`, `nodeAt`, `pathAt`, `messageAt` | `path`, `message` |
| [`loop`](docs/loop.md) | `Loop` | none |
| [`view`](docs/view.md) | `ViewExpression`: `Field`, `Local`, `Property`, `Call`, `If`, `Each`, `WithLocals`, `Send`, `On`; `LoopOf`; `ViewContext`, `evalView`, `evalNodes`, `loopEntries`, `sourceEntries` | `node`, `path`, `message`, `loop` |
| [`scope`](docs/scope.md) | `Scope` | none |
| [`handler`](docs/handler.md) | `MessageHandler` | `record` |
| [`ask`](docs/ask.md) | `Ask`, `Answer`, `AnswerHandler` | none |
| [`component`](docs/component.md) | `ComponentSpec`, `query`, `canQuery`, `ComponentType`, `AnyComponentType`, `ComponentScope`, `isComponent` | `record`, `schema`, `scope`, `ask` |
| [`provide`](docs/provide.md) | `ProvidedStep`, `Provided`, `providedAlong`, `providedAt` | `component`, `path`, `record`, `view` |
| [`target`](docs/target.md) | `Target`, `TreeCache`, `TargetViewContext`, `Inherited`, `Render`, `RenderEach`, `RenderItem`, `PushView`; what every target shares: `join`, `itemsOf` and `TreeItem`, `focusedIn`, `Drag`, `TARGET_ATTRS` | `view`, `node`, `path`, `record`, `provide` |
| [`deliver`](docs/deliver.md) | `deliverMessage`, `deliverAnswer`, `Delivery`, `componentPathAt`, `Address` | `component`, `path`, `record` |
| [`state`](docs/state.md) | `State` | none |
| [`task-group`](docs/task-group.md) | `TaskGroup`, `TaskGroups`, `Watcher` | none |
| [`queue`](docs/queue.md) | `Task`, `TaskQueue` | none |
| [`tasks`](docs/tasks.md) | `HandlerContext`; `DeliveryTask`, `SendTask`, `SendAtTask`, `NotifyTask`, `ReplyTask`, `AskTask`, `CancelAskTask`, `AnswerTask`, `HostReceiveTask`, `HostReplyTask`, `HostNotifyTask`, `SettledTask`, `ProgressTask`; `Notification`, `PendingAsk`, `ComponentWatcher` | `ask`, `deliver`, `message`, `path`, `provide`, `queue`, `record`, `task-group` |
| [`host`](docs/host.md) | `Host`, `HostWatcher` | `state`, `queue`, `task-group`, `tasks`, `deliver` |

### Targets

| Module | What it is | Imports |
|---|---|---|
| [`target/vdom`](docs/target-vdom.md) | a virtual DOM: `VText`, `VComment`, `VElement`, `VFragment`; `mount`, `morph` | none |
| [`target/drag`](docs/target-drag.md) | a drag on a page: `DragTracker`, `DRAG_EVENTS`, `DROP_EVENTS` | none |
| [`target/dom`](docs/target-dom.md) | `DomTarget`: a page, through the two above. `DomEventContext`, `Lowering`, `pathOfDomNode` | `target`, `node`, `path`, `message`, `provide`, `target/vdom`, `target/drag` |
| [`target/cells`](docs/target-cells.md) | text as a terminal shows it: `graphemesOf`, `widthOf`, `fit`, `cut`, `wrap` | none |
| [`target/tui`](docs/target-tui.md) | `TuiTarget`: a terminal. `TuiEventContext`, `Laid` and its subclasses, `Screen`, `Region`, `Style`; `Mouse` and its subclasses, `eventsOf`, `attachTerminal` | `target`, `node`, `path`, `message`, `target/cells` |
| [`target/md`](docs/target-md.md) | `MdTarget`: markdown. A tree of mdast nodes (`toMdast`), printed as text (`toMarkdown`); `MdKind` and its subclasses, `MdLowering`, `MdPrinter`, `MdError` | `target`, `node` |

### Utilities

| Utility | What it is | Imports |
|---|---|---|
| [`util/walk`](docs/util-walk.md) | `Walker`, `walkViews`: going over a view without evaluating it; `Among`: an expression with what it may give said beside it | `node`, `view` |
| [`util/margaui`](docs/util-margaui.md) | `ClassNames`, `isClassAttr`, `classNamesOf`, `MargauiStyles`: a stylesheet from the class names the views use, including those defined later | `util/walk`, `view` |
| [`util/find`](docs/util-find.md) | `Locator`: `ByRole`, `ByLabel`, `ByText`, `ByPlaceholder`, `ByAttr`, `ByTag`, `Within`, `Nth`; `Found`, `shown`, `isSaid`, `quoted`, `elementsIn`, `disabledAt`: finding things in a static tree as whoever uses it would name them | `node` |

### Extras

**Events and files**

| Extra | What it is | Imports |
|---|---|---|
| [`extra/event-args`](docs/extra-event-args.md) | `DropHalf`, `EventProperty`, `DropIndex`, `SvgPoint`, `Capture`: message arguments for what the event as plain data leaves out: the side of an item a drop landed on, and the DOM's own event and element | `message`, `view` |
| [`extra/files`](docs/extra-files.md) | `FileRef`, `fileOf`, `TargetFiles`, `DroppedFiles`: files as handles a message carries | none |

**Text output**

| Extra | What it is | Imports |
|---|---|---|
| [`extra/to-html`](docs/extra-to-html.md) | `toHTML`, `TextTarget`: a tree as HTML text, for looking at one and comparing two, and the plainest target, keeping the tree so; the target the tests and docs use | `node`, `target` |

**Complete schema, component and host**

| Extra | What it is | Imports |
|---|---|---|
| [`extra/schema`](docs/extra-schema.md) | the complete schema: `schema`'s types under the same names, each with `checks` and `annotations` (a `default`); `StructType`, `AnyType`, `LiteralsType`, `NullOrType`, `UnionType`; `Check` and the checks (`MinLength`, `Int`, `Between`, `Filter`, ...); `NoDefaultError`, `signatureOf` | `schema` |
| [`extra/meta`](docs/extra-meta.md) | `MetaSchema`: what components may say under a key of their `meta`, read with its defaults and checked | `record`, `schema`, `extra/schema` |
| [`extra/uses`](docs/extra-uses.md) | `Use`: `MessageUse`, `AskUse`, `ComponentUse`, `ProvidedUse`: what a component needs from others, by name and by the shape it expects; `unmetUses`, `messageMaker` | `message`, `view`, `extra/schema` |
| [`extra/component`](docs/extra-component.md) | the complete component: `ComponentSpec` under the same name, with `invariants`, `implements` and typed queries; the kinds of handler, `Change`, `Replace` and `PureChange` (`MakeContext`, `apply`, `canApply`); `ComponentType` and `AnyComponentType` under the same names, checked and annotated as every type is, and `NamedComponentType`; the `messages` it takes and those it `notifies` with, each with the type of its args, what it `uses` and the asks it knows; `Contract` (`pre`, `post`, `emits`), `Query`; `query`, checked; `canSend`; `brokenInvariants`, `ContractError`; `watch`: what a host's handlers did and broke, told to whoever checks it; `applyAt` | `component`, `handler`, `record`, `tasks`, `extra/schema`, `extra/uses`, immer |
| [`extra/describe`](docs/extra-describe.md) | `describe`: everything a spec says of itself, as data (its model, messages, notifications, queries, uses, invariants, annotations); `fingerprintOf`: whether two versions of a component hold and take the same | `extra/schema` |
| [`extra/interface`](docs/extra-interface.md) | `Interface`, `ImplementsType`: what a component offers others, said apart from any component | `component`, `record`, `extra/describe`, `extra/schema` |
| [`extra/host`](docs/extra-host.md) | the complete host: `Host` under the same name, with `listen`, `apply` and `query`; a `Transition` for each task (handled, unhandled, failed, stale, orphaned, lost, dropped), `HostEvent`s, `ReportingQueue`, `ReportingTaskGroups` | `component`, `deliver`, `host`, `queue`, `task-group`, `tasks`, `extra/component` |

**Sync and history**

| Extra | What it is | Imports |
|---|---|---|
| [`extra/sync-ops`](docs/extra-sync-ops.md) | `SetOp`, `DeleteOp`, `InsertOp`, `RemoveOp`, `TextOp`, `applyOps`, `opFromData`, `textSplice`: changes to plain data, each at a path | none |
| [`extra/sync-plain`](docs/extra-sync-plain.md) | `Plain`, `Levels`, `SYNC`, `hydrate`, `overlay`, `typedAt`, `typeAt`: a tree of components as plain data, each with its ref, and back; how far a field goes is said on its type (`"tutuca/sync"`), or apart | `record`, `schema`, `extra/sync-ops` |
| [`extra/sync-diff`](docs/extra-sync-diff.md) | `diff`: the ops that turn one tree into another | `record`, `extra/sync-ops` |
| [`extra/sync`](docs/extra-sync.md) | `Sync`, `Engine`, `Link`, `SyncChange`, `loadRoot`, `StorageEngine`: a host's root kept the same as what is kept elsewhere | `extra/sync-plain`, `extra/sync-diff` |
| [`extra/sync-remote`](docs/extra-sync-remote.md) | `RemoteEngine`, `Relay`, `MemoryRemote`: the root kept the same as other clients', the first change winning | `extra/sync`, `extra/sync-ops` |
| [`extra/sync-versions`](docs/extra-sync-versions.md) | `Migration`, `rebuild`, `carry`, `loadFitted`, `FittingPlain`, `fittingPlain`, `UnknownComponent`: what another version of the app stored or sent, made to fit this one | `component`, `record`, `schema`, `extra/schema`, `extra/sync`, `extra/sync-ops`, `extra/sync-plain` |
| [`extra/sync-automerge`](docs/extra-sync-automerge.md) | `AutomergeEngine`, `DocHandle`, `DocPlain`: the root kept in an Automerge document (Automerge is passed in), so concurrent changes merge | `record`, `extra/sync`, `extra/sync-diff`, `extra/sync-ops`, `extra/sync-plain` |
| [`extra/history`](docs/extra-history.md) | `HistoryEngine`, `Timeline`, `Entry`: the roots a root has been, kept as it changes; going back and forth is a change from elsewhere, so the other engines follow | `extra/sync` |

**Checking and inspecting**

| Extra | What it is | Imports |
|---|---|---|
| [`extra/checks`](docs/extra-checks.md) | `findInvalid`, `findForeignWrites`, `Issue`, `Checks`: a tree checked against what its components say, and whose change each change was, alone or as a host runs | `component`, `path`, `record`, `schema`, `extra/component` |
| [`extra/lint-source`](docs/extra-lint-source.md) | `worldReadsIn`, `assignsToThis`, `contextUsedBy`: what the text of a function says of what it does | none |
| [`extra/lint-types`](docs/extra-lint-types.md) | `SpecTypes`: where a path leads from a component, and what is there, as its fields' types say | `path`, `component` |
| [`extra/lint-spec`](docs/extra-lint-spec.md) | `SpecLint`: what is wrong in what a component says of itself, whatever views it has | `path`, `loop`, `extra/schema`, `extra/uses`, `extra/component`, `extra/lint-source`, `extra/lint-types` |
| [`extra/lint`](docs/extra-lint.md) | `lint`, `Lint`, `LintIssue`: what is wrong in the components a target has views for and in those views, found without running them | `message`, `node`, `view`, `provide`, `target`, `util/walk`, `util/margaui`, `extra/event-args`, `extra/files`, `extra/schema`, `extra/lint-types`, `extra/lint-spec` |
| [`extra/path-tree`](docs/extra-path-tree.md) | `pathTree`, `PathTree`: the places a tree shows, each under the one it is shown from, as an outline | `component`, `node`, `path`, `record` |

**Testing**

| Extra | What it is | Imports |
|---|---|---|
| [`extra/seeded`](docs/extra-seeded.md) | `Seeded`: a clock, ids and numbers that are the same every run | none |
| [`extra/choice`](docs/extra-choice.md) | `Choices`: what a run chose, as a list of numbers, from a seed or from a list. `trial` (many runs, the first failure made simple), `mustHold`, `shrink`, `every` (every way a body can choose), `Discard`, `Failure` | `extra/seeded` |
| [`extra/values`](docs/extra-values.md) | `Values`: a value of a type and an instance of a spec, made from choices as the components say what they take; `"small"` to go through every one, `"wide"` at random | `extra/choice`, `extra/component` |
| [`extra/vocabulary`](docs/extra-vocabulary.md) | `Vocabulary`, `Kind`: classes said once (a name, the type of each field) go to plain data and back, and to a component that shows and edits them and back. `isA`, `listOf`, `orNull`, `DATA` | `component`, `record`, `schema`, `extra/component`, `extra/schema`, `extra/sync-plain` |
| [`extra/environment`](docs/extra-environment.md) | `Memory`, `Tree`, `Dom`, `Browser`: what a run is shown on, as one level; `LEVELS`, `reaches` | none |
| [`extra/driver`](docs/extra-driver.md) | `Driver`: a host and what it is given, joined for a test. Nothing runs later, time passes when told, asks are held until answered, events are fired through the tree, and what goes wrong is kept. `signature()` tells its state from another. `DrivenHost`, `HeldAskTask`, `nameOfAsk` | `message`, `node`, `path`, `record`, `schema`, `target`, `tasks`, `util/find`, `extra/component`, `extra/checks`, `extra/environment`, `extra/host`, `extra/lint`, `extra/seeded` |
| [`extra/story-acts`](docs/extra-story-acts.md) | `Names`, `Start`, `Makes`, `NamedStart`; actions (`Sends`, `Applies`, `Fires`, `Answers`, `Elapses`), claims (`Shows`, `ShowsNo`, `Has`, `Queries`, `Holds`, `Changes`, `Receives`, `Asks`, `Arrives`) and `Inside`: what is done to something and what holds of it, as data | `record`, `path`, `node`, `util/find`, `extra/sync-plain`, `extra/host`, `extra/vocabulary`, `extra/driver` |
| [`extra/story-rules`](docs/extra-story-rules.md) | `Always`, `Never`, `LeadsTo`, `OnlyAfter`, `CanAlways`, `Agrees`, `Handled`, `EndsClean`: what holds over a whole run, as data | `util/find`, `extra/host`, `extra/vocabulary`, `extra/environment`, `extra/story-acts` |
| [`extra/story`](docs/extra-story.md) | `Story`, `Book`, `Run`, `Session`, `ActResult`, `Move`: where something starts, what is done to it and what holds of it, run on a driver; all of it data (`STORY_KINDS`) | `path`, `message`, `target`, `util/find`, `extra/schema`, `extra/vocabulary`, `extra/environment`, `extra/driver`, `extra/story-acts`, `extra/story-rules` |
| [`extra/moves`](docs/extra-moves.md) | What can be done next from where a driver is, chosen with choices: `Messages`, `Events` (on what is shown), `Answering`, `Time`, `Weighted`, `When`, `NamedMove`; `movesAt`, `componentPaths` | `record`, `path`, `message`, `node`, `util/find`, `extra/schema`, `extra/describe`, `extra/vocabulary`, `extra/story-acts`, `extra/story` |
| [`extra/explore`](docs/extra-explore.md) | `check(book)` and `Explorer`: a book's rules tried on runs nobody wrote, at random (the first failure made simple), every way (the nearest failure first) and from anywhere; `Exploration`, `Coverage`, `Report`, `VOCABULARY` | `record`, `extra/schema`, `extra/host`, `extra/choice`, `extra/values`, `extra/vocabulary`, `extra/environment`, `extra/story-acts`, `extra/story-rules`, `extra/story`, `extra/moves` |

**Caches**

| Extra | What it is | Imports |
|---|---|---|
| [`extra/tree-cache`](docs/extra-tree-cache.md) | `IdentityCache`, `KeptTree`, `TrackingInherited`: the last tree of each component, given again while the instance, the view and the provided values it read are the same | `record`, `target` |
| [`extra/check-cache`](docs/extra-check-cache.md) | `CheckCache`, `differenceOf`: a cache checked at every render against the tree made again | `target` |
| [`extra/lowering`](docs/extra-lowering.md) | `MemoLowering`: the vnode of each tree node kept, so a page is left alone where its tree is unchanged | `target/dom` |

### Porcelain

No porcelain name collides with a module's or an extra's.

| Porcelain | What it is | Imports |
|---|---|---|
| [`porcelain/tags`](docs/porcelain-tags.md) | `Dialect`, `html`, `svg`, `mathml`, `tui`, `md`, `dialectOf(ns)`: a function for each tag, attrs optional, `"on:keydown+enter"`; a message under `on` or `"on:type"` is a send of it | `message`, `node`, `view`, `extra/event-args` |
| [`porcelain/message`](docs/porcelain-message.md) | `message`: a name and a shape; `messages`: a function for each message of a side (`Msg.Took(args)`, `Msg.Took.with(args)` for a view); `shapeOf`, `shapesOf`; `ask`, with the types of what it is asked with and of what comes of it | `ask`, `message`, `schema`, `extra/schema`, `extra/uses` |
| [`porcelain/uses`](docs/porcelain-uses.md) | `uses`: `uses.message(...)`, `uses.ask(...)`, `uses.component(...)`, `uses.provided(...)`; `toUse` | `ask`, `extra/uses`, `porcelain/message` |
| [`porcelain/view`](docs/porcelain-view.md) | `field`, `local`, `property`, `call`, `provided`, `among`, `$if`, `each`, `loopOf`, `withLocals`, `render`, `renderEach`, `renderItem`, `pushView`, `send`, `on`, `capture`, and the event args; a view as a function of what it reads: `viewOf`, `modelOf` (`m`), `makerOf` (`h`), `typeOfExpression` | `message`, `path`, `view`, `provide`, `target`, `util/walk`, `extra/event-args`, `extra/files`, `extra/uses`, `porcelain/tags` |
| [`porcelain/component`](docs/porcelain-component.md) | `component(declaration).make(written)`: what a component is (`Declaration`: its model, the messages it takes and notifies with, its queries' types, what it uses), then how it does it (functions as handlers, answers by name, plain loops, its views beside it); `declarationOf`, `defineViews`, `viewsOf` | `ask`, `loop`, `path`, `schema`, `extra/component`, `extra/interface`, `extra/schema`, `extra/uses`, `porcelain/message`, `porcelain/uses`, `porcelain/path`, `porcelain/tags`, `porcelain/view` |
| [`porcelain/path`](docs/porcelain-path.md) | `path`, `abstractPath`, `index`, `key`, `selectedItem` | `path` |
| [`porcelain/schema`](docs/porcelain-schema.md) | `Schema`: `Schema.String`, `Schema.Array(of)`, `Schema.Int.check(Schema.isGreaterThan(0))`, `Schema.Component("Name")`, ... | `extra/schema`, `extra/component`, `extra/interface` |
| [`porcelain/app`](docs/porcelain-app.md) | `app`: a host and a DOM target, joined, with both caches on unless `cache: false`, and `stop()`; `answer(ask, handler)`: who answers an ask, said in the scope the root was made in; `pageTarget`, `waitWithTimeout` | `ask`, `record`, `target`, `target/dom`, `extra/host`, `extra/tree-cache`, `extra/lowering`, `porcelain/component` |
| [`porcelain/story`](docs/porcelain-story.md) | `story`, `book`, `start`; `byRole`, `byLabel`, `byText`, ..., `within`, `nth`; `sends`, `clicks`, `types`, `presses`, `checks`, `answers(ask).ok(value)`, `shows`, `has`, `holds`, `receives`, ...; `always`, `never`, `leadsTo`, `onlyAfter`, `canAlways`, `agrees`; `anyMessage`, `anyEvent`, `weighted`, `when`; `sourceOf` | `schema`, `path`, `message`, `target`, `util/find`, `extra/story-acts`, `extra/story-rules`, `extra/story`, `extra/moves` |

### Playground

A page that shows an app and its source. It comes after porcelain and is written with it, as
an app is.

| Module | What it is | Imports |
|---|---|---|
| [`bench/app-element`](docs/bench-app-element.md) | `defineAppElement`, `AppPlace`, `APP_WANTED`: `<tutuca-app>`, a place in a page that asks for an app; `placeElementIn`: what an element that shows an app in its own shadow root is made from | none |
| [`bench/example`](docs/bench-example.md) | `Example`, `exampleOf`, `APP_TITLE`: what an example says, shown in a place, linted and its stories run | `record`, `component`, `extra/environment`, `extra/lint`, `extra/sync-versions`, `extra/to-html`, `porcelain/app`, `porcelain/component` |
| [`bench/subject`](docs/bench-subject.md) | `Subject`, `Given`, `runSaid`, `issueSaid`: an example live on one driver, its acts stepped through, what is done by hand recorded as acts, its book checked and explored; all of it said as data | `record`, `message`, `deliver`, `extra/to-html`, `extra/environment`, `extra/story-acts`, `extra/story`, `extra/explore`, `porcelain/app`, `porcelain/story`, `bench/example` |
| [`bench/ui`](docs/bench-ui.md) | `benchSpec`, `storyRunSpec`, `storybookSpec`, `benchSpecs`, `benchScope`, `BenchAsk`, `BENCH_TABS`, `benchStyles`, `placeStyles`: a bench as components, whose state is what a subject says and which asks for what is done to it | `component`, `porcelain/component`, `porcelain/message`, `porcelain/tags`, `porcelain/schema` |
| [`bench/element`](docs/bench-element.md) | `defineBenchElements`, `stageElementIn`, `Stage`, `ClassSheet`, `pageTheme`, `TICK`: `<tutuca-bench>` and `<tutuca-storybook>`, a bench in a page | `extra/environment`, `porcelain/app`, `porcelain/message`, `porcelain/path`, `bench/app-element`, `bench/example`, `bench/subject`, `bench/ui`, `util/margaui` |
| [`playground/sources`](docs/playground-sources.md) | `loadSources`, `linkSources`, `Sources`, `Linked`: the files a module is made of, and the same files as modules to import after an edit | none |
| [`playground/ui`](docs/playground-ui.md) | `playgroundSpec`, `playgroundSpecs`, `playgroundStyles`: the files of an example beside a bench, as components | `porcelain/component`, `porcelain/message`, `porcelain/schema`, `bench/ui` |
| [`playground/element`](docs/playground-element.md) | `definePlaygroundElement`, `TextareaEditor`: `<tutuca-playground>`, an editor beside a bench with what its source says on it | `porcelain/message`, `porcelain/path`, `bench/app-element`, `bench/example`, `bench/ui`, `bench/element`, `playground/sources`, `playground/ui` |

### Effect

The same components written with Effect's schemas. It is the one layer that imports something
that isn't Tutuca's.

| Module | What it is | Imports |
|---|---|---|
| [`effect/schema`](docs/effect-schema.md) | `toType`: an Effect `Schema` as the type Tutuca has for it, with its checks and annotations; `SchemaType`, for what Tutuca has no type for; `schemaOf`, `asType`; `Component`, `Implements`: a component, as a schema | `effect`, `extra/component`, `extra/interface`, `extra/schema` |
| [`effect/component`](docs/effect-component.md) | `component`, `messages`, `message`, `ask`, `uses`: `porcelain`'s of the same names, of schemas; an ask is also a service a `Layer` provides; `typeOfShape` | `effect`, `schema`, `extra/schema`, `extra/uses`, `porcelain/component`, `porcelain/message`, `porcelain/uses`, `effect/schema` |
| [`effect/app`](docs/effect-app.md) | `answer`: who answers an ask, as a `Layer`; `app`: `porcelain/app` given a layer, with a runtime of it and `stop`; `answererOf`, `askedBy` | `effect`, `record`, `porcelain/app` |

## Good to know

Things that surprise when writing a component:

- **A value put into a draft is not itself a draft.** Change `line` before
  `draft.lines.push(line)`, not after: by then it is frozen.
- **A notification's hops are all queued when `notify` is called.** What an early hop's handler
  asks for runs after the remaining hops, not before the next one.
- **A `ComponentType`'s default is made in the scope its holder is made in.** Made with
  `spec.make()`, in no scope, it has no one to ask.
- **Cancelling a group doesn't interrupt a handler** or take its tasks out of the queue. They
  are skipped at their turn and the group settles after. A watcher removed meanwhile isn't
  told.
- **A handler that throws leaves the turn as it was.** With the core `Host` it is not an
  outcome. The complete host (`extra/host`) reports it as a `failed` transition to whoever
  listens.
- **An answer finds who asked.** An item that moved while it waited (others left its list, or it
  was sorted, or went to another) gets its answer where it is now.
- **A removed component doesn't cancel its asks.** They go on and their answers are dropped on
  arrival. Call `cancelAsk` first if whoever answers should stop.
- **A handler that changes nothing causes no display,** and a key nobody has a reaction for
  isn't even a message.
- **Inside an `Each`, `value` is the item and stays the item.** It is the only local a path
  step leads to, so it is the one `RenderItem` renders and the one `WithLocals` can't rename.
  A component kept in any other local can't be rendered.
- **With `app()`'s caches on, an input whose component didn't change keeps what was typed in
  it.** A page that needs every display to write the state back passes `cache: false`.

## License

MIT: see [LICENSE](LICENSE). `deps/immer.js` is immer, also MIT, with its own notice.
