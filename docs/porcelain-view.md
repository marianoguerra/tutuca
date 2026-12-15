# porcelain/view

A function for each expression of a view, and for each argument a message reads of an event.
Imports `message`, `path`, `view`, `provide`, `target`, `util/walk`, `extra/event-args`,
 `extra/files`, `extra/uses` and `porcelain/tags`.

Each gives exactly what its class does with `new`.

| Function | Is |
|---|---|
| `field(name)` | `new Field(name)` |
| `local(name)` | `new Local(name)` |
| `property(source, name)` | `new Property(source, name)` |
| `call(name, ...args)` | `new Call(name, ...args)`: a query that takes something |
| `provided(name, fallback)` | `new Provided(name, fallback)` |
| `among(source, values)` | `new Among(source, values)` of `util/walk`: what an expression may give |
| `$if(test, whenTrue, otherwise)` | `new If(...)`; `if` is JavaScript's own word |
| `each(source, body)` | `new Each(source, body)` |
| `loopOf(loopName)` | `new LoopOf(loopName)`: `each(loopOf("visible"), body)` |
| `withLocals(name, child)` | `new WithLocals(name, child)` |
| `render(source, viewName)`, `renderEach(source, viewName)`, `renderItem(viewName)` | `target`'s `Render`, `RenderEach`, `RenderItem` |
| `pushView(viewName, child)` | `new PushView(viewName, child)` |
| `send(name, args)` | `new Send(name, args)` |
| `on(sent, options)` | `new On(sent, options)` |
| `capture(sent)` | `new Capture(sent)` |

| Argument | Is |
|---|---|
| `eventValue()`, `eventChecked()`, `eventKey()`, `eventDrag()` | `new EventArg("value")`, `"checked"`, `"key"`, `"drag"` |
| `eventArg(name)` | `new EventArg(name)` |
| `eventProperty(name)` | `new EventProperty(name)` |
| `dropHalf(axis)`, `dropIndex(selector, axis)`, `dropAmong(dragtype, axis)`, `svgPoint()` | `DropHalf`, `DropIndex`, `DropAmong`, `SvgPoint` |
| `targetFiles()`, `droppedFiles()` | `TargetFiles`, `DroppedFiles` |

```js
import { html } from "./porcelain/tags.js";
import { $if, each, eventValue, field, local, loopOf, property, send } from "./porcelain/view.js";

const { ul, li, input } = html.tags;

ul(
	{ class: $if(field("allDone"), "list done", "list") },
	each(
		loopOf("visible"),
		li(
			input({
				value: property(local("value"), "text"),
				"on:input": send("rename", { at: local("key"), text: eventValue() }),
			}),
		),
	),
);
```

It is porcelain and not part of `view`: nothing here is a new expression.

## A view as a function of what it reads

A view given to `component(...).make` may be a function: `(h, m) => h.p(m.count)`. It is called
once, as the component is made, and what it gives is the view: the same tree of elements and
expressions as one written out, so lint, stories and every target read it as they read any
other. Nothing is evaluated then, and nothing of the function is kept.

`m` stands for the component. Reading it gives the expression that reads it:

| Read | Gives |
|---|---|
| `m.count` | `new Field("count")`, for a field of the model |
| `m.at.x` | `new Property(new Field("at"), "x")`, for a field of a struct; `m.at.$` is the whole struct |
| `m.isEmpty` | `new Field("isEmpty")`, for a query the declaration says that takes nothing |
| `m.plus(2)` | `new Call("plus", 2)`, for one that takes something |
| `m.todos.each((todo, index) => body)` | `new Each("todos", body)`, for an array or a record of the model. `todo` reads the item (`new Local("value")`, or its fields when it is a struct: `todo.title`), and `index` its key |
| `m.todos.renderEach(viewName)` | `new RenderEach("todos", viewName)`, for one of components |
| `m.child.render(viewName)` | `new Render` of the path to the field, for a component it holds |

`h` has the tags of the dialect of the target's namespace (`h.div(...)`: HTML's for `view` and
`views`, the terminal's for a `TuiTarget`, mdast's for an `MdTarget`), and what else a view is
made of:

| Written | Gives |
|---|---|
| `h.if(test, whenTrue, otherwise)` | `new If(...)` |
| `h.event.value`, `.checked`, `.key`, `.drag`, `h.event.property(name)` | what a message's args read of the event |
| `h.loop.visible.each((item, key, locals) => body)` | `new Each(new LoopOf("visible"), body)`. `item` reads an item of what the loop is of (its fields, when it is a struct), and `locals` what its `enrich` gives |
| `h.locals.totals((locals) => child)` | `new WithLocals("totals", child)`, where `locals.total` is `new Local("total")` |
| `h.locals.totals(child)`, `h.local(name)` | the same with the child itself, and a local by name |
| `h.uses.log`, `h.uses.theme` | a message the declaration uses, to make or send (`h.uses.log.with({ text: h.event.value })`), and a value it is provided, to read |
| `h.svg`, `h.mathml` | the tags of those |
| `h.render`, `h.pushView`, `h.renderItem`, `h.among` | as they are above |

A message is written as [`messages`](porcelain-message.md) gave it: `"on:click":
Msg.Took({ many: 1 })`, and `Msg.Typed.with({ text: h.event.value })` where an arg is read as
the event happens.

```js
const Jar = component({
	name: "Jar",
	model: Schema.Struct({ cookies: Schema.Int, tags: Schema.Array(Schema.String) }),
	messages: Msg,
	queries: { isEmpty: Schema.Boolean },
});

const jarSpec = Jar.make({
	queries: { get isEmpty() { return this.cookies === 0; } },
	on: { ... },
	view: (h, m) =>
		h.section(
			h.p(m.cookies, " cookies"),
			h.ul(m.tags.each((tag) => h.li(tag))),
			h.button({ "on:click": Msg.Took({ many: 1 }) }, "Take 1"),
			h.if(m.isEmpty, h.span("none left")),
		),
});
```

- **A name the component doesn't have is said as the view is made**: `m.cookeis` throws, naming
  what the model has, and so does a key of a struct or of `h.uses` that isn't there. Written
  with TypeScript it doesn't compile.
- **Only what the declaration says can be read**: the fields of its model, and the queries
  whose types it says. A method, or a query it doesn't say, is read with `field(name)` or
  `call(name, ...)`, which `h` and `m` mix with freely.
- **There are no operators**: a view's expressions read and choose, and compute nothing. A
  condition is a boolean field or a query (`h.if(m.isEmpty, ...)`).
- **A struct that may be absent** (`Schema.NullOr`) is read as the struct it holds when it is
  there.
- **`typeOfExpression(expression)`**: the type of what an expression `m` or `h` gave reads,
  or null for any other: the model's field's, the query's `returns`, the provided value's.
- **`viewOf(said, declaration, dialect, loops)`**: a view from how it was written: a
  function is called with `makerOf(declaration, dialect, loops)` and `modelOf(declaration)`,
  anything else is the view itself. `loops` is what is known of each loop the component has,
  `{ of, locals }` by name: what `make` knows of those written, for a declaration that says
  none. With it, the body of a loop over structs reads an item's fields as the view is made,
  though the types say nothing of them.
- **`h` has nothing every object is asked for**: `h.then` and `h.toJSON` are no tags, so `h`
  is no promise.

## Its types

Each function has the type parameters of its class, so a view written with them is checked
against its component as one written with `new` is.
- `Model<F, Qs>` is `m`: what reads each field of the model, by its type (`ReadsField`), and
  each query the declaration says (`ReadsQuery`). `Reads<V>` is an expression that gives a `V`;
  `ReadsCollection` has `each` and `renderEach`, `ReadsComponent` has `render`, and
  `ReadsItem<V>` is what a loop's body gets. `Maker<Us, T>` is `h`: `Making<Us>` and the tags
  of a dialect. `SaidView<F, Qs, Us>` is a view as it may be written.
- `LoopsMaking<F, Ls>` is `h.loop` and `LocalsMaking<Lc>` is `h.locals`: of the loops and
  locals the declaration says, each by name and no other, with an item of the type of what the
  loop is of (`ItemValue`, `KeyValue`) and locals of the types said (`ReadsLocals`). Of a
  declaration that says none, any name, and what they read is untyped, as `h.local(name)` is.
- Inside a `NullOr`, a struct's fields aren't followed by the types (they are as the view is
  made).
- What a struct holds is read as a property of it (`ReadsStruct`): a collection or a component
  in one has no `each` and no `render`, by the types and as the view is made.
- `LoopItem<F, L>` and `LoopKey<F, L>`: what an item of what a loop is of holds and is known
  by, of a model's fields and the loop as its declaration says it.
