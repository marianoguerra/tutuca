# extra/story

Where something starts and what is done to it, as data: run in a test. Imports `node`, `path`,
`util/find` and `extra/driver`.

A test of a component is a list of things done and things expected. Written as code, it is
only a test. Written as data, a **`Story`** is also something to read ("a todo is done and
undone by its checkbox"), to run with other views or other values, and to show.

- **`new Story(title, { make, acts, values, target, hold, on })`**
  - `make(values)` gives the root. `values` is what it starts with; a run may give others.
  - `acts`: what is done and what is expected, in order.
  - `target()` gives what shows it, with its views defined: made anew for each run. With
    none, nothing is shown and acts that look at what is shown fail.
  - `hold` is the asks its driver holds until an act answers them, and `on` the host's
    handlers (`extra/driver`).
- **`story.run({ values, target })`** makes a `Driver` of what it makes and does each act. It
  gives a `StoryRun`: the `driver` as the run left it, and a `results` entry for each act:
  `"ok"`, `"failed"` with `why`, or `"skipped"` because one before it failed. `run.ok`,
  `run.failure` (the first that failed), and `String(run)` is the story a line an act.
- **`story.check(options)`** runs it and throws at the first act that failed:
  `Todos › adds a todo › 3. shows the text "1 item left": failed: Nothing shown is the text "1 item left"`.
- **`new Book(title, { stories, target, hold, on })`**: stories about the same thing. What a
  story doesn't say of its target, its held asks and the host's handlers is its book's.
  `book.check()` checks every one.

An act fails when it throws, when what it expects isn't so, and when it leaves a problem: a
task that failed, something the checks found (an invalid field, a broken contract, a foreign
write). So a story with nothing expected still says the component ran clean. What lint finds
wrong in the views fails it before any act.

```js
import { Book, Fires, Holds, Shows, Story } from "./extra/story.js";
import { ByPlaceholder, ByText } from "./util/find.js";

const box = new ByPlaceholder("What needs to be done?");
const adds = new Story("adds a todo", {
	make: () => todoAppSpec.make(),
	acts: [
		new Fires(box, "input", { value: "milk" }),
		new Fires(box, "keydown", { key: "Enter" }),
		new Shows(new ByText("1 item left")),
		new Holds("there is one todo", (root) => root.todos.length === 1),
	],
});
const book = new Book("Todos", { target: makeTarget, stories: [adds] });

for (const story of book.stories) test(story.fullTitle, () => void story.check());
```

## The acts

An **`Act`** is a class with `run(driver)`, which throws when something isn't as expected, and
`toString()`, what it is called in a run. A later module adds one by subclassing it.

What is done:

| Act | Does |
|---|---|
| `new Sends(message, path)` | a message from outside, at a path (the root's when none) |
| `new Applies(path, name, args)` | a pure message applied to the component there |
| `new Fires(locator, type, event)` | an event on something shown, with what it carries (`driver.fire`) |
| `new Answers(ask, outcome, value)` | the answer to an ask the driver holds |
| `new Elapses(milliseconds)` | time passes |
| `new Inside(locator, acts)` | acts, each with what it finds looked for inside what the locator finds |

What is expected:

| Act | Expects |
|---|---|
| `new Shows(locator, { text, value, attrs, count })` | one thing is shown, or `count` of them; with that text, that `value` attr and those attrs, when said |
| `new ShowsNo(locator)` | nothing it finds is shown |
| `new Holds(label, (root, driver) => boolean)` | something of the root, said in words and as a function |
| `new Receives(message)` | a message of that name reached the host, with those args when it has any |
| `new Asks(ask, args)` | an ask waits for its answer, with those args when they are said |

`act.inside(locator)` is the same act looking inside what a locator finds; an act that looks
at nothing shown is itself.

## With other views

A story names what is shown as whoever uses it would (`util/find`), and an event is fired
through the tree, so the same story runs with any views that say the same things:
`examples/counters/stories.test.js` runs one book with the page's views and with the
terminal's.

```js
story.check({ target: () => withViews(new TuiTarget(), defineTuiViews) });
```

From Foldkit's `story` and `scene` it takes that effects wait for the test (`Asks`, `Answers`), that
what goes out is expected (`Receives`, its `expectOutMessage`), and `inside`; from Storybook,
that a story is data used more than once, with values a run may change (its `args`).

Not here: the page that shows a book. A stress run, which makes messages from what the
components say they take with fast-check given, is `extra/pbt`.

## Its types

- `StorySaid` and `Staged`: what a story and a book are made from. `RunOptions`: what a run
  may say.
- `Shown`: what a `Shows` expects. `ActOutcome` is `"ok"`, `"failed"` or `"skipped"`.
- `Holds<R>` takes the root's type, when it is said: `new Holds<Cart>(…)`.
