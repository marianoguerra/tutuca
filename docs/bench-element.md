# bench/element

A bench in a page: `<tutuca-bench>` and `<tutuca-storybook>`. Imports `target/dom`,
`extra/environment`, `extra/lowering`, `extra/tree-cache`, `porcelain/app`,
`porcelain/component`, `porcelain/message`, `porcelain/path`, `bench/app-element`,
`bench/example`, `bench/subject` and `bench/ui`.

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

- **`defineBenchElements(window, { importModule })`** defines both in that window, once, and
  `<tutuca-app>` with them, and gives their classes.
- **`Stage(window, { tell, live })`**: what joins a [subject](bench-subject.md) to the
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

## What it doesn't do

- **Going back makes the page again.** What is typed in a box and not yet in the state is
  lost, and so is the focus.
- **A storybook imports a book when it is opened**, and keeps none: opening one again starts
  it again.
- **What a module imports is trusted.** It runs in the page.

## Its types

`StageOptions`, `BenchHolder` (the elements: `ui`, `stage`, `ready`, `load`, `leave`),
`BenchElementOptions`.
