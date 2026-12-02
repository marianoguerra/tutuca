# view

Trees with expressions in them. Imports `node` (what a view becomes), `path` (the steps an `Each`
writes down), `message` (what a `Send` becomes) and `loop` (how an `Each` goes over a collection).

A view is a `node` tree in which an **expression** may stand wherever a node or an attr value
would. Evaluating a view against a value, `it`, gives a static tree:

```js
evalView(view, new ViewContext(it)); // -> Element | Text | PathNode
```

`it` is any object. Nothing here knows about records or components: the tests use plain objects.

`ViewContext(it, locals = {})` is what an expression is evaluated in: `it`, the value the view
is of, and the locals that the expressions around it have bound (an `Each`'s `value` and `key`).
`context.withLocals(locals)` is a context of the same `it` with those locals added.

## Expressions

Each is a subclass of `ViewExpression` with `eval(context)`.

| Expression | Gives |
|---|---|
| `Field(name)` | `it[name]` (a getter reads the same way) |
| `Local(name)` | a local the expressions around have bound; inside an `Each`, `value` is the item and `key` its index or key |
| `Property(source, name)` | a property of what `source` gives: `new Property(new Local("value"), "text")` |
| `Call(name, ...args)` | what `it[name](...args)` gives, each arg evaluated first: `new Call("priceOf", new Local("key"))`. For a function of `it` that takes something; one that takes nothing is a getter, and a `Field` reads it |
| `If(test, whenTrue, otherwise = null)` | one part or the other; nothing without an `otherwise` |
| `Each(source, body)` | the body once per item of the list or map in `it[field]`, with the locals `value` and `key`, each wrapped in a `PathNode` holding the `IndexStep` or `KeyStep` of the item. Over a loop (`new LoopOf(name)`), the loop says which items, in which order, the `PathNode`'s identity, and more locals. The steps are still where the items really are |
| `WithLocals(name, child)` | the child with the locals `it` has under that name (a component spec's `locals`), worked out once for everything inside, but for `value` and `key` |
| `Send(name, args)` | under an element's `on`: an `AbstractMessage` |
| `On(send, options)` | under an element's `on`: a `Reaction`, the send for only some events (`key`, `held`) and what is done to the event (`prevent`, `stop`). A type may have a list of them |

`evalPart(part, context)` evaluates any part of a view: an expression evals itself, an element
or a path node is rebuilt around its evaluated parts (an element's attrs, its events and its
children), and anything else (a `Text`, a string, a number, null, an `AbstractMessage`) is
already what it is.

What a child gives becomes nodes: a node is itself, a string or number a `Text`, a list its
items, and null, undefined or a boolean nothing. `evalNodes` returns them all, none, one or
many; `evalView` wants exactly one.

An `On` under a type of event that has several:

```js
keydown: [
	new On(new Send("add", { text: new EventArg("value") }), { key: "Enter", prevent: true }),
	new On(new Send("cancel"), { key: "Escape" }),
]
```

Two things happen here that matter later:

- **`Each` leaves `PathNode`s.** The tree remembers which item each piece came from, so
  `pathAt(tree, location)` can answer.
- **`Send` is evaluated in two moments.** When the view is evaluated, the view's own expressions
  among its args (`Field`, `Local`, ...) become values. An `EventArg` stays, and is evaluated when
  the event happens.

The source of an `Each` is a field's name, or a source that says what the collection is
(`collectionIn(context)`) and the step to an item of it (`stepFor(collection, key, context)`):
`provide`'s `Provided` is one. A source may also say which of its items are shown, and how
(`entriesIn(context, collection)`); `loopEntries(context, source, collection)` gives those, or
every item when the source doesn't say. `sourceEntries(context, source)` is all of it together:
the entries, each with the `step` to its item. `collectionOf(context, source)` and
`stepIn(context, source, collection, key)` are the two questions asked of either kind of source.

`LoopOf(loopName)` is the source that does: a loop of `it`, by name. Its collection is what the
loop says it is `of` (a field's name, or another source), and its entries are the loop's: the
items the loop shows, in its order, each with its key and its locals. The steps are still where
the items really are. `loopOf.loopIn(context)` gives the loop, which must say what it is of. A context also answers `lookupProvided(name)`, what a component above provides as name: `{ value }`, or null when none
does. A plain `ViewContext` knows no
providers and says so.

A loop is found by name through the context: `context.loopFor(loopName)` gives
`{ of, entries(it, collection) }`. A plain
`ViewContext` knows no loops (they are in a component's spec, and a view knows nothing of
components); a target's context does. Without a loop named, the collection
is gone over with a `Loop` that says nothing (`loop`): every item, in order. They are as any loop gives them: where each is (`key`), the item
(`value`), the locals its body gets (`value` and `key`), and no identity for its `PathNode` (`identity`).

## Example

```js
import { EventArg, EventContext } from "./message.js";
import { messageAt, pathAt } from "./node.js";
import { html, svg } from "./porcelain/tags.js";
import { toHTML } from "./extra/to-html.js";
import { Each, evalView, Field, If, Local, Property, Send, ViewContext } from "./view.js";

const { section, h1, ul, li, input, button } = html.tags;
const { svg: icon, circle } = svg.tags;

const view = section(
	{ class: new If(new Field("done"), "list done", "list") },
	h1({}, new Field("title")),
	ul(
		{},
		new Each(
			"todos",
			li(
				{},
				icon({ viewBox: "0 0 2 2" }, circle({ r: 1 })),
				input({
					value: new Property(new Local("value"), "text"),
					on: {
						input: new Send("rename", {
							id: new Property(new Local("value"), "id"),
							text: new EventArg("value"),
						}),
					},
				}),
				button({ on: { click: new Send("remove", { index: new Local("key") }) } }, "x"),
			),
		),
	),
);

const list = {
	title: "Shopping",
	done: false,
	todos: [
		{ id: "a", text: "milk" },
		{ id: "b", text: "eggs" },
	],
};

const tree = evalView(view, new ViewContext(list));
toHTML(tree);
// <section class="list"><h1>Shopping</h1><ul>
//   <li><svg viewBox="0 0 2 2"><circle r="1"></circle></svg><input value="milk"></input><button>x</button></li>
//   <li>...<input value="eggs"></input><button>x</button></li>
// </ul></section>

// The user types in the second todo's input: section > ul > PathNode > li > input.
const location = [1, 1, 0, 1];
String(pathAt(tree, location)); // ".todos[1]"
messageAt(tree, location, "input", new EventContext({ value: "duck eggs" }));
// Message { name: "rename", args: { id: "b", text: "duck eggs" } }
```

The same view against the list after it changes gives the tree after. That is all rendering is.

## Later

`Render(abstractPath, viewName)`, which evaluates the view of a component held by `it` and wraps it in
a `PathNode`, arrives with targets, since a component's views belong to a target.

## Locals, and whose `value` is

`WithLocals` finds the locals by name, as an object, through the context,
`context.localsFor(name)`, as an
`Each` finds its loop: a plain `ViewContext` knows none.

It leaves out locals named `value` and `key`. Inside an `Each` those are the item and where it
is, and the `PathNode` around the body says the same thing as a step. If something else could be
called `value` there, what is shown and what the tree says it is would stop being the same
thing, and an event on it would reach the wrong place.

## Reading a view without evaluating it

Every expression answers `parts()`: the parts of the view it holds, in order. None for a
`Field` or a `Local`; the test and both branches for an `If`; the body for an `Each`, after
what it goes over when that is an expression (a `Provided`; a field's name or a `LoopOf`
isn't one); the arguments for a `Send`. An expression of one's own says its own, and has none unless it does.

That, and the public fields of `Element` and `PathNode`, is all it takes to go over a whole view
before there is anything to show it for: `util/walk` does, and `util/margaui` uses it to find
the class names a view uses.

## Its types

What a view is written with:

- `Locals`: the locals of a view, by name.
- What an `Each` goes over, where an item is in it and an item as a loop gives it are `loop`'s:
  `Collection<T>`, `CollectionKey` and `LoopEntry`.
- `Looping`: what a view needs of a loop: what it is `of` (null when it doesn't say), and the
  `entries` it gives for `it` and a collection of it.
- `CollectionSource`: what an `Each` can go over besides a field: `collectionIn`, `stepFor` and,
  for a source that says which of its items are shown, `entriesIn`. `EachSource` is a field's
  name or one of those.
- `ViewChild`: a child of an element of a view: an expression, a node (whose own children are a
  view's), a string or a number (a `Text`), a list of them, or nothing.
- `ViewReacting`, `ViewReactions`: what an element of a view has for a type of event: what a
  static element has, or an expression that gives it (a `Send`, an `On`), or a list of them.
  `ViewElement` is an element of those children and reactions. Evaluated, what it has for an
  event is what a static one has.
- `Sendable`: what an `On` is of: a `Send`, or a message already made.

`it` is read by name: a view doesn't say what its value is of.

### A view checked against its component

`ViewExpression<T, N, S>` says three things. `T` is what the expression stands for. `N` is what it
needs of `it` to be evaluated: the fields it reads, by name, and those the parts it holds read.
`S` is the names of the messages it sends to `it`. `N` and `S` are nothing at run time: they are
what lets a view be checked against the component it is defined for. An expression that doesn't
say needs nothing and sends nothing.

- `Has<K, V>`: a value that has a field of that name, holding that; nothing, for a name not
  written out (a `string`).
- `SourceNeeds<Src>`: what going over a source needs of `it`: for a field's name, that field,
  holding a collection.
- `NeedsOf<P>`: what a part of a view needs of `it`. An expression says; an element, a path node or a
  list needs what everything it holds does; anything else, nothing. Each need is kept as the
  parameter of a function (`Needing<P>`), and the needs of several parts are read back from the
  union of those: all of them at once, `A & B`, where a union of the needs themselves would be
  either, and with a part that needs nothing no need at all.
- `SendsOf<P>`: the names of the messages a part of a view sends to `it`: a `Send`'s, a
  message's or a reaction's own, and those of what an element, a path node or a list holds.
- `ViewProblem<V, It, Names>`: what is wrong with a view for a value of type `It` that handles
  the messages named `Names`. Nothing (`unknown`, which anything is), or what says it:
  `noSuchField`, a field the view reads that `It` doesn't have; `viewNeeds`, what the view needs
  when a field isn't what it takes it for; `noSuchMessage`, a message `It` doesn't handle.

What the body of an `Each` sends isn't said to be for `it` (its `S` is `never`): over a
collection of components, an event on an item's piece of the tree is that item's.
