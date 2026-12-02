# component

Records that handle messages, and the scopes they are made in. Imports `record`, `schema`,
`scope` and `ask`.

- **`ComponentSpec(name, { fields, methods, queries, on, answers, loops, provides, locals, meta, init })`** extends
  `RecordSpec`. Each section is named, and any may be left out. `fields` and `methods` are the
  record's.
  - `queries` maps a name to a function: what others may read of the component, where
    `methods` are what it uses itself. See "Queries" below.
  - `on` maps a message name to its handler, a `MessageHandler` (`handler`):
    `new MessageHandler((draft, args, context) => ...)`. `spec.handlerFor(messageName)` gives
    it, or null. A function given bare is refused as the spec is made: nothing here wraps one
    (that is `porcelain/component`'s to do, where a function is a `Change`).
  - `answers` is a list of `AnswerHandler`s: `new AnswerHandler(ask, { ok, error, timeout, unhandled })` is
    what to do with the answer to an ask this component makes, by how it came out. Each is a
    handler, as one of `on` is, whose function is `(draft, value, context)`. `ok` gets the
    answer, `error` what was thrown, `timeout` the milliseconds waited and `unhandled` the ask's
    name. An outcome with no handler is ignored. `spec.answerHandlerFor(askName, outcome)` gives
    it, or null.
  - What comes back is an `Answer(askName, outcome, value)`: an `Ask` is answered by an
    `AskHandler` (in a scope), and the `Answer` is handled by an `AnswerHandler` (here). The
    three classes are `ask`'s.
  - `loops` maps a name to a `Loop` (`loop`); `spec.loopFor(loopName)` gives it. A loop says what it goes
    over with `of`: a field's name, or another source of a collection (`new Provided(name)`).
    A view then names the loop alone: `new Each(new LoopOf("visible"), body)`. `of` is null for
    a loop given its collection by whoever calls `entries`.
  - `provides` maps a name to an `AbstractPath`: what the component provides to what is below it, and
    where it is in the component. `spec.providesFor(name)` gives it, or null. What reads it is
    the `provide` module.
  - `locals` maps a name to a function `(component) => ({ localName: value })`: values a view
    can't get from a field alone, worked out once and given names. `spec.localsFor(name)` gives
    the function. What reads it is `view`'s `WithLocals`.
  - `meta` maps a key to what the component says about itself to whoever hosts it: a title, a
    size to start with. It is kept as given, frozen, and no module reads it;
    `spec.metaFor(key)` gives what is under a key, or null. What a key may hold, and its
    defaults, is `extra/meta`'s to say.
  - `init` is a function `(draft, scope)` that finishes a new instance, once its fields took
    their values: it changes what it wants in a draft of it, and the result is the instance that
    was made (the same id). `scope` is where the instance is being made, null when in none:
    `scope.make(name, values)` makes the components it holds, in that same scope.
    `spec.remake(values, scope)` makes an instance without it: one whose fields are all given,
    as it was when it was written down.
- **`ComponentType(spec)`**: the type of a field holding a component of that spec. Its default
  is a new instance, made in the scope that what holds the field is made in, so it asks where
  its holder asks.
- **`AnyComponentType()`**: a field holding a component of any spec. It has no default: making
  an instance without giving it one is an error.
- **`isComponent(value)`**
- **`ComponentScope(name, parent)`** extends `Scope`: a scope that components are registered
  and made in, and that says who answers what they ask. An instance made in one remembers it:
  it is where its asks start looking.
  - `registerComponent(spec)`, and `make(name, values)`: a new instance of the component
    registered under that name, here or in a scope above. The instance remembers the scope it
    was made in (`infoOf(instance).scope`), and updates keep it. `make(spec, values)` makes an
    instance of that very spec, which must be one the scope finds: where the spec is at hand,
    it says more than its name does (to a reader, and to the types).
  - `registerAskHandler(ask, handler)`, and `askHandlerFor(ask)`: who answers an ask, the nearest
    scope first. A handler is `(args, { signal }) => value`, or a promise of one. `signal` is
    an `AbortSignal`, aborted when the answer is no longer wanted (the ask timed out or was
    cancelled): a handler that does real work, a `fetch`, can stop. Throwing, or a promise that
    rejects, is an answer too: an error.
  - `refFor(spec)`, and `makeRef(ref, values)`: a component and the scope it is made in, as
    data, and a new instance made there from it. `remakeRef(ref, values)` makes it as it was,
    without its `init`. `findRef(ref)` is what both read a ref with: the `{ scope, spec }` it
    names. See "Refs" below.

An instance is a record instance and nothing more. Its handlers are in its spec, which its
`RecordInfo` leads to.

```js
import { ArrayType, NumberType } from "./schema.js";
import { MessageHandler } from "./handler.js";
import { ComponentSpec, ComponentType } from "./component.js";

const counterSpec = new ComponentSpec("Counter", {
	fields: { count: new NumberType() },
	on: {
		inc: new MessageHandler((draft) => {
			draft.count += 1;
		}),
		add: new MessageHandler((draft, args) => {
			draft.count += args.amount;
		}),
		// A counter that reaches 10 becomes something else.
		finish: new MessageHandler((draft) =>
			draft.count < 10 ? undefined : finishedSpec.make({ final: draft.count }),
		),
	},
});
const finishedSpec = new ComponentSpec("Finished", {
	fields: { final: new NumberType() },
});

const counterListSpec = new ComponentSpec("CounterList", {
	fields: { counters: new ArrayType(new ComponentType(counterSpec)) },
	on: {
		add: new MessageHandler((draft) => {
			draft.counters.push(counterSpec.make());
		}),
	},
});
```

Nothing here runs a handler: that is `deliver`.

The other docs write their components short, with `porcelain/component`: `component({name: "Counter"}).make({ on: { inc: (draft) => { draft.count += 1; } } })` is the complete spec of `extra/component`
with that function in a `Change`.

## Queries

A query is something a component lets others read, by name. It is written as a function in
`queries`, with `this` the instance, and put on the prototype as a method is:

- One that takes nothing is read as a field is: `counter.double`, `new Field("double")` in a
  view. A getter (`get isZero() { ... }`) is the same thing written another way.
- One that takes something is called: `counter.plus(4)`, `new Call("plus", new Field("step"))`
  in a view (`view`'s `Call`, which calls any function of what it is evaluated against).

Whether it takes something is the function's `length`: parameters with a default, or `...rest`,
don't count.

- **`query(component, name, ...args)`**: what the query gives. On a draft, in a handler, it
  reads what the draft holds so far. A name that isn't a query throws, a method's too.
- **`canQuery(component, name)`**, and `spec.queryFor(name)`: the function, or null.

A name is one thing: a query that is also a field or a method throws as the spec is made.

```js
const counterSpec = new ComponentSpec("Counter", {
	fields: { count: new NumberType() },
	queries: {
		double() {
			return this.count * 2;
		},
		plus(n) {
			return this.count + n;
		},
	},
});

const counter = counterSpec.make({ count: 3 });
counter.double; // 6
query(counter, "plus", 4); // 7
```

## init and locals

```js
const basketSpec = new ComponentSpec("Basket", {
	fields: { prices: new ArrayType(new NumberType()), first: new ComponentType(counterSpec) },
	// After the fields: one more counter than the default gave, made where the basket is.
	init: (draft, scope) => {
		draft.first = scope.make("Counter", { count: 1 });
	},
	// What a view of the basket can name without a field for it.
	locals: {
		totals: (basket) => ({ sum: basket.prices.reduce((a, b) => a + b, 0) }),
	},
});
```

A view reads the locals with `new WithLocals("totals", ...)`, and inside it `new Local("sum")`.
A loop's `enrich` gives locals to each item of a collection; `locals` gives them once, to
whatever part of a view asks.

## Scopes

```js
import { Ask } from "./ask.js";
import { ComponentScope } from "./component.js";

const app = new ComponentScope("app");
app.registerComponent(counterSpec);
const now = new Ask("now");
app.registerAskHandler(now, () => Date.now());

const tests = app.child("tests");
tests.registerAskHandler(now, () => 1000);

const counter = tests.make(counterSpec, { count: 3 });
infoOf(counter).scope === tests; // true
infoOf(counter).lookup("asks", "now")(); // 1000: what context.ask(now) will find
infoOf(app.make("Counter")).lookup("asks", "now")(); // the real clock
```

The same spec, made in two scopes, asks the same thing and is answered differently. Nothing in
the spec says which.

A spec can still be used without any scope (`counterSpec.make()`); such an instance has no one
to ask.

A field's default made by `scope.make("Holder")` is made in that scope too:

```js
const holderSpec = new ComponentSpec("Holder", { fields: { one: new ComponentType(counterSpec) } });
app.registerComponent(holderSpec);
infoOf(tests.make("Holder").one).scope; // tests
```

## Refs

An instance remembers its scope as an object. To write an instance down and make it again
later (to save it, to send it elsewhere), the scope has to be said as data: a **ref** is the
names of the scopes from the root down, and the name the component is found by there, joined
with `/`. `makeRef` finds the scope the ref names from the root of the scope it is called on.
It makes no scope: a ref that names one there isn't is refused, as one that names a component
its scope doesn't find is.

```js
const editor = app.child("editor");

editor.refFor(counterSpec); // "editor/Counter"
app.refFor(counterSpec); // "Counter"

// Later, from any scope of the same tree: made in `editor` again, so it asks where it asked.
const again = app.makeRef("editor/Counter", { count: 3 });
infoOf(again).scope === editor; // true
```

`makeRef` makes a new instance, so its `init` runs: right when only some of the fields were
written down and `init` gives the rest. When all of them were, `init` would undo what was read:
`remakeRef(ref, values)` takes the fields as given (each still made to fit its type) and runs
no `init`. It is what `extra/sync-plain` reads a whole tree back with.

`refFor` gives null when the scope doesn't find the spec under any name (it isn't registered,
or a nearer one of the same name hides it). Without refs, everything read back would be made in
one scope, and two shops made in two scopes would both ask the same one after a reload.

## Its types

A message's arguments are whatever whoever sends it put there, so nothing here says them: a
handler says what it takes. Where the types leave something to the handler it is `Given` (any).

Handlers (`Run`, `Handles` and `MessageHandler` are `handler`'s):

- `Handlers`: the handlers of a spec as they were written, `{ messageName: handler }`; any, when
  not said.
- `ArgsOf<H>`: the args a handler takes, which is what the message it handles is sent with. A
  handler that takes none, or doesn't say, handles a message with any.

Asks (`Ask`, `Answer` and `AnswerHandler` are `ask`'s):

- `AskHandler<A, R>`: who answers an ask: `handler(args, { signal })` gives the answer, or a
  promise of it.

Specs and instances:

- `ComponentSpec<F, M, On, Q>`: `F` the fields, `M` the methods, `On` the handlers as written,
  which is what says its messages, and `Q` the queries as written. Its `handlers` field is
  nothing at run time: it keeps `On` part of the type.
- `Reads<Q>`: what the queries are on an instance: one that takes nothing is what it returns,
  one that takes something is the function. An instance has them beside its methods. A
  parameter written optional (`n?: number`) still counts for the function's `length`: the types
  say such a query is read, and it is called. Give it a default instead.
- `Answered<C, K>`: what `query(component, name)` gives.
- `Meta`: a spec's `meta`, any value under each key.
- `ComponentInstance<F, M>`: an instance of a component spec of those fields and methods.
- `ComponentSections<F, M, On, Q>`: the sections of a component spec, as they are written. Each
  abstract path of `provides` leads somewhere in the component: its steps name fields it has.
- `Made<F, M>` (not exported): the instance, where a section is written for it. The fields and
  the methods say what the instance is, and no other section does (`NoInfer`).
- `AnyComponentSpec`: a component spec of any fields, methods and handlers. `AnyComponent`: an
  instance of any component spec.
- `ValuesOf<S>`: what `make` takes for a spec: a value for any of its fields.
- `ScopeSections`: what a `ComponentScope` has, by section: `components` and `asks`.

Messages:

- `MessageOf<S>`: the messages a component handles, each with the args its handler takes: what
  its spec's `on` says. `MessageOf<typeof counterSpec>` is `{ name: "inc"; args: … } | { name:
  "add"; args: { by: number } } | …`; a `Message` (the `message` module's) of one of those names
  and args is one.
- `MessageNames<S>`: the names of the messages a component handles; any name, for a spec that
  doesn't say its handlers.
- `MessageFor<V>`: the message for what is at the end of a path or an abstract path: one its component
  handles, when what is there is a component whose spec says its messages, and any message
  otherwise (the types don't say what is there, or it is found as the path is followed).

`path` and `tasks` come later than this module and are imported for their types only: a type
import runs nothing.
