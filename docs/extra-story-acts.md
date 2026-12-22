# extra/story-acts

What a story is made of: where it starts, what is done to it and what holds of it, as data. Imports
`record`, `path`, `node`, `util/find`, `extra/sync-plain`, `extra/host`, `extra/vocabulary` and
`extra/driver`.

How they are put together and run is [`extra/story`](extra-story.md)'s to say. An act that needs a
function names it, and the book's **`Names`** has it.

What is done (an **`Action`**, with `run(driver)`):

| Act | Does |
|---|---|
| `new Sends(message, path)` | a message from outside, at a path (the root's when none) |
| `new Applies(path, name, args)` | a pure message applied to the component there |
| `new Fires(locator, type, event)` | an event on something shown, with what it carries (`driver.fire`) |
| `new Answers(ask, outcome, value)` | the answer to an ask the driver holds |
| `new Elapses(milliseconds)` | time passes |
| `new Inside(locator, acts)` | acts, each with what it finds looked for inside what the locator finds |

What holds now (a **`Claim`**, with `check(driver, names)`, which gives why it doesn't hold or
null, and throws when it can't tell):

| Act | Says |
|---|---|
| `new Shows(locator, { text, value, attrs, count })` | one thing is shown, or `count` of them; with that text, that `value` attr and those attrs, when said |
| `new ShowsNo(locator)` | nothing it finds is shown |
| `new Has(expected, path)` | the component at a path, as plain data, says what is expected: every key of it, and others besides |
| `new Queries(name, expected, { path, args })` | a query of the component at a path gives that |
| `new Holds(name)` | a named check of the root, `(root, driver) => boolean` |
| `new Changes(name)` | a named check of a step, `(before, after, act, driver) => boolean`: in a rule |
| `new Receives(message)` | a message of that name reached the host, with those args when it has any |
| `new Asks(ask, args)` | an ask waits for its answer, with those args when they are said |
| `new Arrives(name, path)` | a message of that name was handled by now, at that path when it is said |

A project adds its own by subclassing `Action` or `Claim`, and a `Kind` for it.

**`plainOf(value)`** is a value as plain data, a component with every field: what a `Has` and a
`Queries` compare.

## Its types

- `NamesSaid`: what a `Names` is made from. `Shown`: what a `Shows` expects.
- `Step`: one thing done, with the root before and after it. `Used`: a name something uses, with
  its section.
