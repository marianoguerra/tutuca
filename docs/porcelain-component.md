# porcelain/component

A component written short, in two steps: what it is, then how it does it. Imports `ask`, `loop`, `path`, `schema`, `extra/component`, `extra/interface`, `extra/schema`,
`extra/uses`, `porcelain/message`, `porcelain/uses`, `porcelain/path`, `porcelain/tags` and `porcelain/view`.

```js
const Jar = component({ name: "Jar", model, messages });   // a Declaration: what it is
const jarSpec = Jar.make({ on, view });                    // the spec: how it does it
```

- **`component(declaration)`** gives a `Declaration`. It says:
  - **`name`**.
  - **`model`**: what it holds, a struct (`Schema.Struct({ cookies: Schema.Int })`) with a
    field for each thing. Left out, it holds nothing.
  - **`messages`**: the messages it takes, each with the shape of its args, as
    [`messages`](porcelain-message.md) takes them or as it gave them:
    `{ Took: Count, Typed: { text: Schema.String }, Reset: {} }`. A shape left `null` isn't said.
  - **`notifies`**: the messages it may notify its ancestors with, written the same way.
  - **`queries`**: the types of its queries: the type of what one gives
    (`{ isEmpty: Schema.Boolean }`), or `{ args, returns }`.
  - **`uses`**: what it needs from others, by a key: a use of [`porcelain/uses`](porcelain-uses.md)
    (`uses.message(...)`, `uses.ask(...)`, `uses.component(...)`, `uses.provided(...)`), an
    `Ask`, or a message `messages` gave. A handler reads each as `context.uses.<key>`.
  - **`loops`**: what each loop goes over: the name of an array or a record of the model
    (`{ visible: "todos" }`), or `{ of, locals }` with the types of what its `enrich` gives a
    body besides the item. `make` is then given only the loop's hooks.
  - **`locals`**: the types of the locals it has under each name:
    `{ totals: { total: Schema.Number } }`.
  - **`implements`**, **`provides`** (an `AbstractPath`, a field's name, or a list of steps and
    names: `{ goal: "goal", first: [index("things", 0)] }`), **`meta`**.
  - **`annotations`**: what is said about it for whoever shows it: `title`, `description`,
    `examples`.
- **`declaration.make(written)`** gives the complete `ComponentSpec` of `extra/component`.
  `written` is:
  - **`on`**: each handler is
    - a function, which is a `Change`: `inc: (draft) => { draft.count += 1; }`;
    - `{ run, pure, replace, pre, post, why, emits }`: the kind `pure` or `replace` says (a
      `PureChange`, a `Replace`; a `Change` when neither does), in a `Contract` when it says
      anything of one;
    - or a handler of its own (`new Replace(...)`), kept as it is.
  - **`answers`**: a list of `AnswerHandler`s, or by name: `{ save: { ok, error } }`. The name
    is the key of an ask the declaration uses, or else an ask's own name: an ask of the same
    name is the same ask. Each outcome's handler is written as one of `on` is.
  - **`queries`**: the functions, as getters or methods.
  - **`loops`**: the hooks of the loops the declaration says (`{ visible: { filter: ... } }`:
    one that needs none is left out). Of a declaration that says no loops, `Loop`s, or what
    one is made from: `{ of: "todos", filter: ... }`.
  - **`view`**, **`views`**, **`renders`**: its views, below.
  - **`methods`**, **`locals`**, **`invariants`**, **`init`**: the spec's, as they are.
- **`declarationOf(spec)`**: the declaration a spec was made from, or null.
- **`defineViews(target, ...specs)`**: gives a target the views each spec was written with for
  targets of its name, made in the dialect of its elements' namespace (`target.ns`: HTML's for
  null). A spec with none for it is left out. It gives the target back.
- **`viewsOf(spec, targetName, dialect = html)`**: those views, by name, made in a dialect, or
  null.

```js
import { component, defineViews } from "./porcelain/component.js";
import { messages } from "./porcelain/message.js";
import { Schema } from "./porcelain/schema.js";
import { html, tui } from "./porcelain/tags.js";
import { field } from "./porcelain/view.js";

const { li, span, button } = html.tags;

const Count = Schema.Struct({ many: Schema.Int.check(Schema.isGreaterThan(0)) });
const Msg = messages({ Took: Count, Baked: Count });

const Jar = component({
	name: "Jar",
	model: Schema.Struct({ cookies: Schema.Int.annotate({ default: 3 }) }),
	messages: Msg,
	queries: { isEmpty: Schema.Boolean },
});

const jarSpec = Jar.make({
	queries: {
		get isEmpty() {
			return this.cookies === 0;
		},
	},
	on: {
		Took: {
			run: (draft, { many }) => {
				draft.cookies -= many;
			},
			pre: (jar, { many }) => jar.cookies >= many,
			why: "a jar gives no more cookies than it has",
		},
		Baked: (draft, { many }) => {
			draft.cookies += many;
		},
	},
	view: li(span(field("cookies")), button({ "on:click": Msg.Took({ many: 1 }) }, "Take 1")),
	renders: { tui: tui.tags.text(field("cookies")) },
});

defineViews(new DomTarget(container), jarSpec); // the li
defineViews(new TuiTarget(), jarSpec); // the text
```

## What a declaration says is kept to

- **The messages it says are exactly those handled.** `make` given no handler for one, or a
  handler for another, throws. The spec keeps their shapes (`spec.messages`), and the args of
  each are checked as it is delivered, with no `Contract` written: a message whose args its
  shape refuses changes nothing (`ContractError`, code `args`).
- **The same for its queries**: those it says are exactly the functions written, and each is
  checked against its types when read through `query`.
- **What it notifies with**: a handler that notifies with another name, or with other args,
  broke its contract (`emits:notify:<name>`, `emits:notify:<name>:args`).
- **The same for its loops and locals**: a loop written that it doesn't say, or one that says
  it is of something else, is refused, and the locals it says are exactly those written. What
  a loop is of is an array or a record of the model, or the declaration is refused.
- **Left out, nothing is said.** A declaration with no `messages` takes whatever handlers are
  written, with args nobody checks; with no `notifies`, it may notify with anything.
- **The type of a message's args is the declaration's to say.** An entry in `on` that says
  `args` is refused.
- A section that isn't the declaration's, or `make`'s, is refused by name.

## A declaration is an interface

A `Declaration` is an [`Interface`](extra-interface.md): what it says of messages, queries and
notifications is what another component may say it implements, and is checked the same way.

```js
const Countable = component({
	name: "Countable",
	messages: { add: { amount: Schema.Number } },
	queries: { total: Schema.Number },
});
const tallySpec = component({ name: "Tally", implements: [Countable], ... }).make({ ... });
Countable.isImplementedBy(tallySpec.make()); // true
```

## Views beside the spec

Views belong to a target, not to the component: a spec made here has none, and still runs with
no target. What `make` does is keep them beside the spec, by the name of the target they
are for, until a target is given them.

- `view` is the main view and `views` the others by name, for a target named `"dom"`.
- `renders` holds those for other targets, by the target's name: one view (the main one), or
  several by name.
- A target has a name (`new TextTarget("dom")`), and `defineViews` gives it the views written
  for that name. So the same specs show on a page, in a terminal or as text, and nothing has to
  be turned on first.
- A view written as a function is made as the spec is (so what is wrong in it is said then), in
  HTML's tags. A target says the namespace of its elements (`ns`: `"tui"`, `"md"`, null for
  HTML's), and is given its views made in the dialect of it (`dialectOf(ns)`), made again for
  it when that isn't HTML's and kept. No table of target names is kept: a target of a kind
  this module doesn't know of says its namespace, and its views are written in its tags.

`target.define(spec, views)` defines views written apart from their spec.

It is porcelain and not part of `component`: each thing it takes short, a module or an extra
takes written out.

## Its types

- **The messages a declaration says type the handlers.** `make`'s `on` has one entry for each,
  and no other: a message added to the declaration doesn't compile until it is handled. Each
  handler's `args` is what its shape says, with nothing to annotate, and the spec says its
  messages (`MessageOf`).
- **What a declaration uses types the handlers' context**: `context.uses` has each key, as a
  handler uses it, and no other. And the answers: by the key of an ask it uses, `ok` gets what
  the ask says an answer gives and `error` what it says an error is.
- **The loops a declaration says type their hooks and their bodies**: a hook's `item` and key
  are of what the loop is of, with nothing to annotate, and so are what `h.loop.<name>`'s body
  reads, with the locals its `enrich` gives. And `h.locals.<name>` reads those it says.
- With no `messages`, `on` is as each handler says it: a function's `draft` is read from the
  model, and its `args` is what it annotates.
- An entry's `run` is the function of the kind it says: `ChangeEntry`, `PureEntry` (`pure:
  true`) and `ReplaceEntry` (`replace: true`) are the three a `HandlerEntry<I, A>` may be, so
  its parameters are read from it. `Written<I, A>` is how a handler may be written.
- `Declared<F, Ms, Ns, Us, Qs, Ls, Lc>` is what a declaration takes, and `Declaration` of the
  same seven what it is: its model's fields, the messages it takes and notifies with, what it
  uses, its queries' types, its loops and its locals. `declaration.says` has the shapes of
  those messages as it said them, null for what it didn't say.
  `WrittenSections<F, Ms, Us, Qs, Ls, Lc, M, On, Q>` is what `make` takes. `PlainLoops<...>` is the same with its loops as what a `Loop` is made from: the two are
  said apart, as overloads, because a `new Loop(...)` reads its component from where it is
  written and wouldn't from a type that is one or the other.
- `provides` is checked against the model: an abstract path's steps name fields it has.
- `AnswersByName<I>`: the answers by the ask's name. `Where`: a field's name or a list of
  steps and names. `SaidMessages` and `SaidQuery`: how a declaration says them.
- The views given to `make` aren't checked against the component, as `target.define`'s are.
- `Defining`: what `defineViews` asks of a target.
