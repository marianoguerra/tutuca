# porcelain/story

A story, its acts, its rules and what they find, written short. Imports `schema`, `path`,
`message`, `target`, `util/find`, `extra/story-acts`, `extra/story-rules`, `extra/story` and
`extra/moves`.

Each function gives what its class does with `new`. Where a class takes a name of the book's
(`extra/story`), the function may be given beside it: it is put in the names under that name.

| Written short | Gives |
|---|---|
| `story(title, { make, values, acts, rules, expect })` | a `Story` that starts from `make(values)`, named as the story is; `start:` in its place for a start that is data |
| `start(spec, values)` | a `Makes`: a component of the book's scope |
| `book(title, { target, on, scope, names, stories, rules, moves, bounds, cover, hold })` | a `Book`, with its `Names` made of what was given and of every function written in it |
| `byRole(role, name)`, `byLabel(text)`, `byText(text)`, `byPlaceholder(text)`, `byAttr(name, value)`, `byTag(tag)` | the locator of that name (`util/find`) |
| `within(outer, inner)`, `nth(locator, index)` | a `Within`, an `Nth` |
| `sends(name, args, path)`, `sends(message, path)` | `new Sends(new Message(name, args), path)`; a `Message` is taken as it is, with the path after it |
| `applies(path, name, args)` | an `Applies` |
| `fires(locator, type, event)` | a `Fires` |
| `clicks(locator)` | `new Fires(locator, "click")` |
| `types(locator, text)` | `new Fires(locator, "input", { value: text })` |
| `presses(locator, key, event)` | `new Fires(locator, "keydown", { key, ...event })` |
| `checks(locator, checked)` | `new Fires(locator, "change", { checked })`, checked when it isn't said |
| `elapses(milliseconds)` | an `Elapses` |
| `answers(ask).ok(value)`, `.error(error)`, `.unhandled()` | an `Answers` with that outcome |
| `inside(locator, ...acts)` | an `Inside` |
| `shows(locator, expected)`, `showsNo(locator)` | a `Shows`, a `ShowsNo` |
| `has(expected, path)`, `queries(name, expected, { path, args })` | a `Has`, a `Queries` |
| `holds(label, check)`, `changes(label, check)` | a `Holds`, a `Changes`, with the function named by the label |
| `receives(name, args)`, `asks(ask, args)`, `arrives(name, path)` | a `Receives`, an `Asks`, an `Arrives` |
| `always(claim)`, `never(claim)`, `leadsTo(from, to, within)`, `onlyAfter(claim, earlier)`, `canAlways(claim)` | the rule of that name |
| `agrees(other, label, view)`, `handled()`, `endsClean()` | an `Agrees` (its view named by the label), a `Handled`, an `EndsClean` |
| `anyMessage(...specs)`, `anyEvent(...types)`, `anyAnswer()`, `anyTimer()` | a `Messages`, an `Events`, an `Answering`, a `Time` (`extra/moves`) |
| `weighted([3, move], [1, move])`, `when(claim, move)`, `move(name, next)` | a `Weighted`, a `When`, a `NamedMove` with its function named |

```js
import {
	book, byAttr, byPlaceholder, byRole, byText, checks, clicks, nth, presses, shows, story, types, within,
} from "./porcelain/story.js";

const box = byPlaceholder("What needs to be done?");
const todo = within(byAttr("class", "todo-list"), byRole("listitem"));

export const todosBook = book("Todos", {
	stories: [
		story("Enter adds what was typed", {
			make: makeTodos,
			acts: [types(box, "milk"), presses(box, "Enter"), shows(byText("1 item left"))],
		}),
		story("the done ones are cleared", {
			make: makeTodos,
			values: { titles: ["milk", "eggs"] },
			acts: [
				checks(within(nth(todo, 0), byRole("checkbox"))),
				clicks(byRole("button", "Clear completed")),
				shows(todo, { count: 1 }),
			],
		}),
	],
});
```

An input that isn't the component's to keep doesn't hold what was typed: the key that reads
it says it, `presses(box, "Enter", { value: "milk" })`.

`examples/counters/stories.js` and `examples/app/stories.js` are books written this way.

Two functions written under one name are told apart: the later is named with its story's title
before it (`"the done ones are cleared: one is left"`), and a start with a number after it.

## As it is written

**`sourceOf(thing)`** is something a story is made of as it is written here: the text that
evaluates to it again. A run that exploring found (`extra/explore`) is kept this way:
`sourceOf(run.asStory("a count goes below zero"))`. A function isn't written: what was
written with one is written by its name, which the book has.

## Its types

- `answers(ask)` gives an object of the three outcomes, each a function that gives the act.
