# node

The static tree: what a view has become once nothing in it is left to evaluate. It says what to
show, not how: a target (the DOM, a terminal, a canvas) decides that. Imports `path` (a place in a tree has a `Path`) and `message` (a reaction is found by its
event). The messages its elements hold
are `message`'s `AbstractMessage`s.

There is no virtual DOM here and no diffing. A target takes a tree and shows it; how is the
target's business.

## Nodes

- **`Text(value)`**
- **`Element(tag, attrs, events, children, ns = null)`**
  - `attrs`: `{ name: value }`.
  - `events`: `{ eventType: AbstractMessage }`, the message each event becomes. No path in it.
    The value may also be a `Reaction` (a message for only some events of the type), or a list
    of messages and reactions: the first that takes the event is the one.
  - `ns`: the namespace the tag belongs to; null is the target's own.
- **`PathNode(steps, children, identity = null)`**: a wrapper that shows nothing. `steps` say where what
  is inside came from: following these path steps from whatever is around it. `identity` says which
  thing it is, for a target that compares one tree with the next and needs to tell "the same
  item, somewhere else" from "another item here": null, or something that stays the same for as
  long as it is the same thing.

## Locations, paths and messages

A **location** is a list of child indexes from the top: `[]` is the tree, `[1, 0]` the first child
of its second child. A `PathNode` is a level, like an `Element`.

- `textOf(node)`: the text a node shows, with everything in it.
- `nodeAt(tree, location)`: the node there; undefined when there is none.
- `pathAt(tree, location)`: the `Path` made of the steps of every `PathNode` around the location,
  outermost first.
- `messageAt(tree, location, eventType, eventContext)`: the `Message` that event becomes on that
  element, or null when the element has nothing for that event or the location isn't an
  element's. Only the element at the location is asked; walking up to an element that
  reacts is the target's decision.

That is all an event needs. A target finds the location of what was clicked, in its own way: the
DOM one can write each `PathNode` as an opening and a closing comment and read them back, a canvas one
can keep boxes. From the location on, nothing depends on the target.

`toHTML(tree)`, in [`extra/to-html`](extra-to-html.md), is the tree as HTML text, for looking at
one and comparing two.

## Written out, and written short

An element is `new Element(tag, attrs, events, children, ns)`, and that is all this module has
to write one with. A view written that way is hard to read, so it is seldom written that way:
`porcelain/tags` has a function for each tag (`const { button } = html.tags`), which gives the
very element written out here.

```js
new Element("button", { class: "b" }, { click: abstractMessage }, [new Text("Add")], null);
// With porcelain/tags: button({ class: "b", on: { click: abstractMessage } }, "Add")
```

## Example

```js
import { AbstractMessage, EventArg, EventContext } from "./message.js";
import { IndexStep } from "./path.js";
import { PathNode, messageAt, pathAt } from "./node.js";
import { html, svg } from "./porcelain/tags.js";
import { toHTML } from "./extra/to-html.js";

const { ul, li, input } = html.tags;
const { svg: icon, circle } = svg.tags;
const rename = new AbstractMessage("rename", { text: new EventArg("value") });

const tree = ul(
	{ class: "todos" },
	new PathNode(
		[new IndexStep("todos", 0)],
		[li({}, icon({ viewBox: "0 0 2 2" }, circle({ r: 1 })), input({ value: "milk", on: { input: rename } }))],
	),
	new PathNode([new IndexStep("todos", 1)], [li({}, "eggs")]),
);

toHTML(tree);
// <ul class="todos"><li><svg viewBox="0 0 2 2"><circle r="1"></circle></svg>
// <input value="milk"></input></li><li>eggs</li></ul>

// The user types in the first todo's input: ul > PathNode > li > input.
const location = [0, 0, 1];
String(pathAt(tree, location)); // ".todos[0]"
messageAt(tree, location, "input", new EventContext({ value: "oat milk" }));
// Message { name: "rename", args: { text: "oat milk" } }
```

A path and a message: what is delivered.

## Its types

- `TreeNode`: a node of a static tree. `Element` and `PathNode` are also what a view is written
  with, holding what is still to be evaluated: there their children and events are of other
  types (the view module says which), which is what their type parameters are for.
- `Element<C, E, A>`: `C` is its children, `E` what it has for a type of event, `A` its attrs'
  values: anything in a static tree; in a view, written with a tag function, what was written,
  expressions and all. `PathNode<C>`: `C` is its children. `Attrs` is attrs of any values.
- `Location`: a list of child indexes.
- The types of a tag function and of a dialect (`TagFunction`, `Dialect<T>`, `AttrsFor`) are
  `porcelain/tags`'s.
