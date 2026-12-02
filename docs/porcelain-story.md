# porcelain/story

A story, its acts and what they find, written short. Imports `message`, `path`, `util/find`
and `extra/story`.

Each function gives exactly what its class does with `new`.

| Written short | Gives |
|---|---|
| `story(title, { make, acts, ... })`, `book(title, { stories, ... })` | a `Story`, a `Book` |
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
| `shows(locator, expected)`, `showsNo(locator)`, `holds(label, check)` | a `Shows`, a `ShowsNo`, a `Holds` |
| `receives(name, args)`, `asks(ask, args)` | a `Receives`, an `Asks` |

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

## Its types

- `answers(ask)` gives an object of the three outcomes, each a function that gives the act.
