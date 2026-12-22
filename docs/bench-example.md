# bench/example

What an example says, and what a page that shows it does with it. Imports `record`,
`component`, `extra/environment`, `extra/lint`, `extra/sync-versions`, `extra/to-html`,
`porcelain/app` and `porcelain/component`.

An example is a module whose default export is what [`app()`](porcelain-app.md) takes, except
where:

```js
export default { root: counterSpec.make(), specs: [counterSpec], book: counterBook };
```

The place is the page's to give. So the same file is an example in a playground, and an app in
a page that adds a container.

What a page shows of an example is one of its stories, as its acts leave it: the first unless
another is picked. So each story is a state to look at and go on from, the counter at 1 after a
plus, the todo already added. An example with no stories is shown from its `root`, under the title `App`
(`APP_TITLE`). One with stories may leave `root` out, as a page that shows it doesn't read it.

- **`exampleOf(module)`** gives the `Example` a module says. One that says none throws, and
  says how one is said: `The module says no example: export default { root, specs }`. A
  `book` with stories says one too, without a `root`.
- **`Example({ root, specs, views, book, styles, ...hostOptions })`**
  - `root` and `specs`: the component it starts with, and those whose views it is shown with.
    `specs` is also where a component is found by its name when a story is carried, so it
    names every component the state may hold.
  - `views(target)`: gives a target the views of specs written without them, the core's
    (`target.define(spec, views)`), as `app()` takes it. Every target the example makes is
    given them: the page's, and the one its stories run and lint reads.
  - `book`: the stories about it ([`extra/story`](extra-story.md)), when it has any.
  - `styles`: the text of a stylesheet for where it is shown.
  - What is left is the host's: `on`, `wait`, `budget`.
- **`example.titles`** is what can be shown of it, by name: the title of each story, or
  `["App"]`. **`example.make(title)`** gives what a title starts with: where its story's
  acts leave what it makes, or the root. A story that fails is left where it failed.
- **`example.start(title, from)`** gives what a title is shown from, `{ root, changes }`. See
  [Carrying](#carrying).
- **`example.show(place, { title, root })`** shows a title in a place
  ([`bench/app-element`](bench-app-element.md)), with the example's styles, and gives
  what `app()` gave. It starts from `root` when one is given, and from `make(title)` when not.
  The `on` of the story, or of its book, is the host's too, over the example's own.
- **`example.target()`** gives a target with the views the specs were written with for a page,
  which shows nothing a page does (a [`TextTarget`](extra-to-html.md) named `"dom"`).
- **`example.lint()`** gives what [`extra/lint`](extra-lint.md) finds wrong in its components
  and views, without running them.
- **`example.runStories()`** gives a `Run` for each story of its book, and none when it
  has no book. Each is run once (`example.runOf(story)`), with the example's views, unless the
  story or the book says what shows it. What a run left waiting is given up.

```js
import { exampleOf } from "./bench/example.js";

const example = exampleOf(await import("./examples/tour/counter.js"));
example.lint(); // []
for (const run of example.runStories()) console.log(String(run));
// Counter › starts at zero
//   1. shows the text "0": ok
```

Nothing here needs a page but `show`: `examples/tour/stories.test.js` reads every example of
the tour this way, in Node, and checks that lint finds nothing and each story passes.

## Carrying

Running a source again gives another module, so other components: those of the run before are
of no use to it, and what they held would be lost. `start` makes it again with the new ones.

```js
const left = { root: shown.host.root, example: before }; // where a story was left, and by whom
const { root, changes } = example.start("plus adds one", left);
example.show(place, { title: "plus adds one", root });
```

- With no `from`, the root is what the title makes.
- With a `from` of this same example, the root is taken as it is.
- With a `from` of another example, the root is written down as plain data and made again with
  this one's components ([`extra/sync-versions`](extra-sync-versions.md)' `carry`), as it fits
  what another version of an app stored. A field keeps its value where its type still takes
  it. `changes` says what didn't fit, a line each: a field that is new, one that is gone, a
  value that took its default.
- What can't be made again starts as the title makes it, and `changes` is the one line that
  says why: a component whose name is gone or isn't among `specs`, a value plain data can't
  hold, a story that makes another component now.

A component is found by its ref. One made in a scope has the ref that scope gives it, and is
made again in the scope the story makes its root in now, so whoever answers its asks there still
does. One made in no scope (`counterSpec.make()`, as most examples write it) is found by its
name among the example's `specs`, in `example.scope`, and is made again in that scope.

What isn't in the root isn't carried: tasks and asks that were waiting, what the page alone
knew (the focus, where it was scrolled), and what a module keeps outside its components.

## Its types

- `ExampleSaid`: what an example is made from, `host`'s `HostOptions` with `root`, `specs`,
  `views`, `book` and `styles`.
- `Left`: where a story was left, `{ root, example }`. `Started`: what `start` gives.
