# bench/element

A bench in a page: `<tutuca-bench>` and `<tutuca-storybook>`. Imports
`extra/environment`, `porcelain/app`, `porcelain/message`, `porcelain/path`, `bench/app-element`,
`bench/example`, `bench/subject`, `bench/ui` and `util/margaui`.

```html
<tutuca-bench src="examples/counters/stories.js"></tutuca-bench>

<tutuca-storybook>
	<a href="examples/counters/stories.js">Counters</a>
	<a href="examples/kanban/stories.js">Kanban</a>
</tutuca-storybook>
<script type="module">
	import { defineBenchElements } from "./dist/tutuca.playground.js";
	defineBenchElements(window);
</script>
```

A module says an example as a playground's does: `export default { root, specs, book }`
([`example`](bench-example.md)). What it gives decides what the bench has: a root alone gives
the stage, its state and its records; stories, rules and moves each add what they enable.

- **`defineBenchElements(window, { importModule, compileClasses })`** defines both in that
  window, once, and `<tutuca-app>` with them, and gives their classes. `compileClasses(names)`
  gives the css of class names, as margaui's `compile` does: given, the page's views are
  styled by it (below).
- **`ClassSheet(window, compile)`**: that css, one stylesheet for the whole page.
  `read(...examples)` takes the class names of their views, `watch(target)` those of a
  target's and of each it is given later, `ready` resolves once the sheet has the css of every
  name, and `adoptBy(place)` gives a place the sheet.
- **`Stage(window, { tell, live, classes })`**: what joins a [subject](bench-subject.md) to the
  [components](bench-ui.md) that show it. `tell(name, args)` sends a message to the bench's
  component. `stage.asks` is who answers what a bench asks, for `app({ asks })`.
  `stage.put(example, { carry })` puts an example on, `stage.show(place)` shows it in the
  place the bench left for it, and `stage.leave()` ends it. The playground is made with one
  ([`playground/element`](playground-element.md)).
- **`stageElementIn(window)`** gives the class these and `<tutuca-playground>` are made from: it
  shows an app of its own components with a `Stage` for its bench (`showUi({ styles, classes,
  ...options })`, the rest `app`'s), answers the place the bench leaves, and stops both when it
  leaves the page.
- **`pageTheme(window, css)`**: the page's theme over the default the css gives a place (below).
- **`TICK`**: how often the time that passed is told, in milliseconds.

| Attribute | Of | Says |
|---|---|---|
| `src` | `<tutuca-bench>` | the module to import, relative to the page |
| `tab` | `<tutuca-bench>` | the panel it starts on |
| `paused` | both | that time doesn't pass by itself: it is let pass by hand |

A storybook's books are the links inside it: each by what it says and where it leads.

## In a project of your own

The snippets above load the bundles from this repository's `dist/`. With tutuca installed
(`npm install tutuca`), a book imports the package as any module of the app does, and the page
loads `tutuca/playground`. What it needs is that the page and the books import the same
tutuca: the bundles share their chunks, so they do when both name the package.

A book, `stories/counter.js`:

```js
import { component, messages, Schema } from "tutuca";
import { book, byRole, byText, clicks, shows, story } from "tutuca/test";

const Msg = messages({ inc: {} });
export const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: Schema.Number }),
	messages: Msg,
}).make({
	on: { inc: (draft) => { draft.count += 1; } },
	view: (h, m) => h.button({ "on:click": Msg.inc() }, m.count),
});

export default {
	root: counterSpec.make(),
	specs: [counterSpec],
	book: book("Counter", {
		cover: "messages",
		stories: [
			story("a click adds one", {
				make: () => counterSpec.make(),
				acts: [clicks(byRole("button")), shows(byText("1"))],
			}),
		],
	}),
};
```

**With no bundler**, the page says where the package's bundles are in an import map, and the
books are imported as they are written:

```html
<script type="importmap">
	{ "imports": {
		"tutuca": "./node_modules/tutuca/dist/tutuca.full.js",
		"tutuca/test": "./node_modules/tutuca/dist/tutuca.test.js",
		"tutuca/playground": "./node_modules/tutuca/dist/tutuca.playground.js",
		"margaui": "./node_modules/margaui/dist/margaui.min.js"
	} }
</script>
<tutuca-storybook>
	<a href="./stories/counter.js">Counter</a>
</tutuca-storybook>
<script type="module">
	import { compile } from "margaui";
	import { defineBenchElements } from "tutuca/playground";
	defineBenchElements(window, { compileClasses: compile });
</script>
```

**With a bundler**, a book a link leads to isn't in the build: nothing imports it by name. The
page gives `importModule`, which imports a book from the address its link leads to (absolute,
as the page resolves it), from the modules the bundler was told of. With Vite's
`import.meta.glob`, in a `main.js` beside the page, so that the paths it gives and the links
are relative to the same folder:

```js
import { compile } from "margaui";
import { defineBenchElements } from "tutuca/playground";

const books = import.meta.glob("./stories/*.js");
const byUrl = new Map(
	Object.entries(books).map(([path, load]) => [new URL(path, document.baseURI).href, load]),
);
defineBenchElements(window, {
	compileClasses: compile,
	importModule: (url) => byUrl.get(url)?.() ?? Promise.reject(new Error(`No book at ${url}`)),
});
```

The links in the page stay as they are. `margaui` is the page's to install, and only when it
gives `compileClasses`: tutuca doesn't depend on it. Without it, the bench's own controls are
still styled, and an example is shown with its `styles`.

## On a page, the subject is the page's

The run is shown by a `DomTarget` in the place's own shadow root (an
[environment](extra-environment.md) of level `dom`), with the example's styles. What is done
there is real: an event on it arrives at the driver, and is the next act of the run. Going
back shows the run again from its start, in the same place.

Time passes with the world's while something waits for it and every act is taken. A page
with nothing waiting has no timer pending.

## One stylesheet of the views' class names

With `compileClasses`, the examples on a page are taken to be of one project: a class name
means the same in all of them. A storybook imports every book it lists when it starts, reads
the class names of all their views at once, and compiles them once, into one
`CSSStyleSheet` that every place adopts. A bench alone does the same with its one example. An
example is shown once its css is made, so it is never seen unstyled.

The views of what is shown are watched too: one defined later with names the sheet hasn't
compiles it again, and every place has the new css. The theme the css reads (margaui's
`--color-*` properties) is the page's. margaui's css gives each shadow root its own default,
the light theme, on `:host`; **`pageTheme(window, css)`** is what the sheet adds after it: each
custom property the css gives that the page says too, inherited from the page. So a page that
is dark when the system prefers it has its examples dark too, and they follow it when it
changes. What the page doesn't say keeps margaui's default.

```js
import { compile } from "margaui";
import { defineBenchElements } from "./dist/tutuca.playground.js";
defineBenchElements(window, { compileClasses: compile });
```

## What it doesn't do

- **Going back makes the page again.** What is typed in a box and not yet in the state is
  lost, and so is the focus.
- **A storybook imports a book when it is opened**, and keeps none: opening one again starts
  it again. With `compileClasses`, every book is also imported once at the start, for its
  class names.
- **Examples of different projects don't share a page.** One stylesheet has every class
  name's css: two design systems with the same names would clash.
- **What a module imports is trusted.** It runs in the page.

## Its types

`StageOptions`, `StageElement` (`ui`, `stage`, `ready`, `showUi`, `leave`), `BenchHolder` (the
elements: a `StageElement` with `collected` and `load`), `BenchElementOptions`, `CompileClasses`.
