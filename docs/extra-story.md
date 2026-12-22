# extra/story

Where something starts, what is done to it and what holds of it, as data: run in a test. Imports
`path`, `message`, `target`, `util/find`, `extra/schema`, `extra/vocabulary`, `extra/environment`,
`extra/driver`, `extra/story-acts` and `extra/story-rules`.

A test of a component is a list of things done and things expected. Written as code, it is
only a test. Written as data, a **`Story`** is also something to read ("a todo is done and
undone by its checkbox"), to run with other views or other values, to show, and to keep.

One design holds all of it. A **run** is acts taken on a driver (`extra/driver`). An **act**
is an **action**, which does something, or a **claim**, which says what holds now. A **rule**
is said of a whole run. A **book** holds stories, rules, and what could be done next
(`extra/moves`). A run somebody wrote, one made at random, one of every run there is and one
made again differ only in who chose its actions (`extra/explore`), and every one is checked by
the same claims and rules.

```js
import { Fires, Has, Names, NamedStart, Shows } from "./extra/story-acts.js";
import { Book, Story } from "./extra/story.js";
import { ByPlaceholder, ByText } from "./util/find.js";

const box = new ByPlaceholder("What needs to be done?");
const adds = new Story("adds a todo", {
	start: new NamedStart("empty"),
	acts: [
		new Fires(box, "keydown", { key: "Enter", value: "milk" }),
		new Shows(new ByText("1 item left")),
		new Has({ todos: [{ title: "milk" }] }),
	],
});
const names = new Names({ starts: { empty: () => todoAppSpec.make() }, target: makeTarget });
const book = new Book("Todos", { stories: [adds] }, names);

for (const story of book.stories) test(story.fullTitle, () => void story.check());
```

## Data and names

Everything here holds only data and others of its kind: no function is a field. So a story, a
book and a run go to plain data and back (`STORY_KINDS`, `extra/vocabulary`), and to
components that show and edit them.

What has to be a function is a name, looked up in the book's **`Names`**:

- `starts`: what gives a root, `(values) => root`.
- `checks`: what a `Holds` and a `Changes` ask.
- `views`: what an `Agrees` compares by.
- `moves`: what a `NamedMove` does (`extra/moves`).
- `on` (the host's handlers), `target` (what gives a target with its views defined) and `scope`
  (where a component named by a `Makes` is made).

A book says which names it uses and hasn't when it is made. One read from data has none until
`book.named(names)` gives them. `porcelain/story` writes a function where it is used and puts
it in the names.

## Stories, books and runs

- **`new Story(title, { start, acts, rules, expect })`**
  - `start`: a `NamedStart(name, values)`, or a `Makes(spec, values)`, a component of the
    scope made with those values.
  - `rules` hold over its run, with its book's.
  - `expect` is a rule the story is to break: it is ok only when it does. A story that shows a
    bug says that its rule sees it.
- **`new Book(title, { stories, rules, moves, bounds, cover, hold }, names)`**: `hold` is the
  asks its drivers hold until an act answers them; `moves`, `bounds` and `cover` are what
  exploring it goes by (`extra/explore`).
- **`story.run({ names, environment, values })`** gives a **`Run`**: the `driver` as it was
  left, the `level` it ran at, the `actions` done, and a `results` entry for each act:
  `"ok"`, `"failed"` (it doesn't hold), `"error"` (it couldn't be told: a claim threw, a name
  is missing) or `"skipped"`, each with `why`. `run.ok`, `run.failure`, `run.verdict` (`"ok"`,
  `"broken"`, `"error"`), and `String(run)` is the story, a line an act. `run.asStory()` is what
  was done as a story of its own.
- **`story.check(options)`** runs it and throws at the first act that failed:
  `Todos › adds a todo › 2. shows the text "1 item left": failed: Nothing shown is the text "1 item left"`.
  `book.check()` checks every one.
- A **`Session`** is a run taken an act at a time: `take(act)`, `finish()`, `stop()`, and
  `key`, what tells its state from another.

An act fails when what it expects isn't so, and when it leaves a problem: a task that failed,
something the checks found (an invalid field, a broken contract, a foreign write). So a story
with nothing expected still says the component ran clean. What lint finds wrong in the views
fails it before any act.

## What a run is shown on

An act says the least it `needs` (`extra/environment`): a `Shows` and a `Fires` need a tree,
and the rest run in memory. What needs more than the run has is skipped, saying so (`needs
tree`), and so is what follows something to do that was skipped, since it is said of where that
would have led. Nothing fails for want of an environment: `run.skipped` is what was left out.

## The acts and the rules

The acts are [`extra/story-acts`](extra-story-acts.md)'s and the rules
[`extra/story-rules`](extra-story-rules.md)'s: a table of each is there.

## With other views

A story names what is shown as whoever uses it would (`util/find`), and an event is fired
through the tree, so the same story runs with any views that say the same things:
`examples/run-stories.js` runs a book with the page's views and with the terminal's.

```js
story.check({ environment: new Tree(() => withViews(new TuiTarget(), defineTuiViews)) });
```

From Foldkit's `story` and `scene` it takes that effects wait for the test (`Asks`, `Answers`), that
what goes out is expected (`Receives`, its `expectOutMessage`), and `inside`; from Storybook,
that a story is data used more than once, with values a run may change (its `args`); from
Bombadil and Typed TLA+, rules said over time.

## Its types

- `StorySaid`, `BookSaid`: what each is made from. `RunOptions`: what a run may
  say.
- `ActOutcome` is `"ok"`, `"failed"`, `"error"` or
  `"skipped"`; `Verdict` is `"ok"`, `"broken"` or `"error"`; `Cover` is `"none"`,
  `"messages"` or `"fields"`.
