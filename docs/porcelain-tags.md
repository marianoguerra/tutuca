# porcelain/tags

A function for each tag of a tree: views written as they read. Imports `message`, `node`, `view` and
`extra/event-args`.

- **`Dialect(name, ns)`**: the elements of one namespace. Its `tags` are functions named for
  the tag, to take out by name: `const { ul, li } = html.tags`. Given: `html` (ns null), `svg`,
  `mathml`, `tui`, `md` (mdast's, for `target/md`: `const { heading, list, listItem } =
  md.tags`). Another is one line: `new Dialect("canvas", "canvas")`. A tag that isn't a
  name is `html.tags["my-element"]`.
- **`dialectOf(ns)`**: the dialect of a namespace, the one a target's views are written in
  (`target.ns`): `html` for null, the one given here for its namespace, and one made (and kept)
  for any other. So a target defined anywhere has its own tags, and nothing here names it.
- **A tag function** gives the `Element` written out: `tag(attrs, ...children)`.
  - The attrs may be left out: `p("Hello")`. Only a plain object in the first place is the
    attrs; anything else there is a child.
  - A string or a number child is a `Text`, and a list of children is its items, at any depth:
    `ul(items.map((item) => li(item)))`.
  - `on` holds what the element reacts to, by type of event: `on: { click: send }`.
  - So does each `"on:type"`: `"on:click": send`. A `Message` in either is a send of what it
    holds: `"on:click": Msg.Took({ many: 1 })`, `on: { click: Msg.Took({ many: 1 }) }`
    (`porcelain/message`). Words after the type, joined by `+`, make the
    send a reaction (`view`'s `On`):

    | Word | What it says |
    |---|---|
    | `enter`, `escape` (`esc`), `tab`, `space`, `up`, `down`, `left`, `right`, `delete`, `backspace` | the key the event is for |
    | `ctrl`, `alt`, `shift`, `meta` | a key held meanwhile |
    | `prevent`, `stop` | what is done to the event as it happens |
    | `capture` | the svg it happened in captures the pointer (`extra/event-args`'s `Capture`) |

    Two of one type are both there, each tried in turn. A word that isn't one of these throws.

```js
import { html } from "./porcelain/tags.js";

const { section, h1, input, ul, li } = html.tags;

section(
	{ class: "todoapp" },
	h1("todos"),
	input({
		value: new Field("newTitle"),
		"on:input": new Send("typeNew", { text: new EventArg("value") }),
		"on:keydown+enter+prevent": new Send("addTodo", { text: new EventArg("value") }),
		"on:keydown+escape": new Send("clearNew"),
	}),
	ul(new RenderEach("todos")),
);
```

Written out, the input is `new Element("input", { value: new Field("newTitle") }, { input:
new Send(...), keydown: [new On(new Send(...), { key: "Enter", prevent: true }), new On(new
Send(...), { key: "Escape" })] }, [], null)`.

It is porcelain and not part of `node`: a tree is the same however it was written.

## Its types

- `Dialect<T>`: `T` is its tags, and the attrs of each. `tags` has a function for any name,
  whatever `T` says: `T` is what the types know of them. `Tags` is `{ tag: { attr: type } }`,
  and `OpenTags<Names>` tags that take any attr, named as the keys of `Names` are.
- `html`, `svg` and `mathml` are the DOM's dialects: the tags are the DOM's own, by name, and
  each takes any attr. `tui` is the terminal's and `md` mdast's: each of their tags says its attrs.
- `TagFunction<TA>`: a tag's function. What it gives is an element of what it was given. `TA`
  is the attrs the tag takes; `AttrsFor<TA>` those attrs as they are written (a value, or an
  expression that gives one), and `NoOtherAttrs<A, TA>` nothing more than them, `on` and the
  `on:` keys, for a tag that says which attrs it has.
- `OnKey`: an attr that says what the element reacts to, `on:${string}`. `NotAttrs`: what a
  first argument is when the attrs are left out. `ChildOf<C>` and `Flat<C>`: a child as it is
  in the element.
