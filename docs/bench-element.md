# bench/element

A bench in a page: `<tutuca-bench>` and `<tutuca-storybook>`. Imports `target/dom`,
`extra/environment`, `extra/lowering`, `extra/tree-cache`, `porcelain/app`,
`porcelain/component`, `porcelain/message`, `porcelain/path`, `bench/app-element`,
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
- **`TICK`**: how often the time that passed is told, in milliseconds.

| Attribute | Of | Says |
|---|---|---|
| `src` | `<tutuca-bench>` | the module to import, relative to the page |
| `tab` | `<tutuca-bench>` | the panel it starts on |
| `paused` | both | that time doesn't pass by itself: it is let pass by hand |

A storybook's books are the links inside it: each by what it says and where it leads.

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
`--color-*` properties) is the page's: they reach into every shadow root.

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

`StageOptions`, `BenchHolder` (the elements: `ui`, `stage`, `ready`, `collected`, `load`,
`leave`), `BenchElementOptions`, `CompileClasses`.
