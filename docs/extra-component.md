# extra/component

The complete component: `component`'s `ComponentSpec` under the same name, which also says
what always holds of it and the types of what it offers. Imports `component`, `handler`,
`record`, `tasks`, `extra/schema`, `extra/uses` and immer.

`component` has what makes a component handle messages and be read by name: handlers that may
do anything, `queries` and `query`. Nothing there checks anything. Here a handler says what it
may do (its kind), each thing offered can say its shape, and `apply` and `query` check it.
`dist/tutuca.core.js` has `component`'s `ComponentSpec` and `query`, and `dist/tutuca.full.js`
has these.

## The kinds of handler

Each is `handler`'s `MessageHandler` with what it may do said:

- **`new Change((draft, args, context) => ...)`** changes an immer draft of the instance: the
  same component, later. What its function returns is nothing to it.
- **`new Replace((instance, args, context) => ...)`** returns the component that takes this
  one's place: one of another spec, or a new one of the same. It gets the instance, to read,
  not a draft. Returning the instance itself, or nothing, changes nothing; returning what isn't
  a component throws.
- **`new PureChange((draft, args, context) => ...)`** changes a draft as a `Change` does, and
  its `context` can only make components. See "Pure changes" below.

A function that keeps to a kind's rule does the same under the kind as under a `MessageHandler`: one
that only changes its draft, as a `Change`; one that changes nothing and returns a component or
nothing, as a `Replace`; one that uses nothing of its context but `make`, as a `PureChange`.
The kind is what holds it to the rule.

Neither this `ComponentSpec` nor `component`'s wraps a function: a handler is written as its
kind, `new Change(...)`. `porcelain/component` is where a function given bare is a `Change`,
which is why `(draft) => draft.count++` is safe there: what a `Change`'s function returns is
nothing to it, where a `MessageHandler` would be asked to put a number in the component's place.

## Pure changes

A handler gets a `context` to cause more messages with: it sends, notifies, asks. A
`PureChange` gets a `MakeContext` instead, which only makes components
(`context.make(name, values)`, in the scope the component was made in). So what it does depends
on the component and the args, and on nothing else: it needs no host, no queue and no tree
around it.

- **`apply(component, messageName, args)`**: the component after that message, now.
  - On an instance it gives the next one: the same id, and the very same instance if nothing
    changed.
  - On a draft it changes the draft, in the change it is part of. That is how a component
    changes one it holds by that one's own messages, instead of writing its fields.
  - A message with no handler, or whose handler isn't pure, throws a `ContractError`.
- **`canApply(component, messageName)`**.
- **`canSend(component, message)`**: whether a component takes a message: it handles its
  name, and its args are what its spec says it takes. It is asked ahead of sending, by whoever
  holds the component (to show a button only where it would do something): sending itself
  asks nothing, and never names what receives.
- Delivered, a `PureChange` handles a message as a `Change` does. What handles a message can be
  applied when it has `applyTo(component, args)`; `PureChange` is the one that has it here, and
  a `Contract` around one.

```js
const counterListSpec = new ComponentSpec("CounterList", {
	fields: { counters: new ArrayType(new ComponentType(counterSpec)) },
	on: {
		addToAll: new PureChange((draft, args) => {
			for (const counter of draft.counters) apply(counter, "add", args);
		}),
	},
});
```

This rests on `record`'s `update`: given a draft, it changes it as it is.

## The complete spec

- **`ComponentSpec(name, sections)`** extends `component`'s. Besides its sections:
  - `invariants` maps a name to a function of the instance (`this`, and its one argument): what
    holds of the component whenever nothing is under way.
  - `make(values, scope)` gives a new instance only if its invariants hold of it. A value a
    type refuses takes the type's default, and the defaults together, or what `init` leaves,
    may be what an invariant refuses: then nothing is made, and a `ContractError` says which
    (`invariant:<name>`, with `make` as its operation). `remake`, which makes an instance again
    from what was written down, checks nothing: what was stored is `extra/checks`'s and
    `extra/sync-versions`'s to look at.
  - `implements` is a list of what it says it implements (`extra/interface`'s `Interface`): the
    spec is checked against each as it is made, and what it lacks is thrown.
  - A query may be a `Query`: the same function, with its types.
  - `messages` maps the name of each message it takes to the type of its args, a `StructType`
    as args have names, or null for args it doesn't say. Given, it is exactly what `on`
    handles: a message said and not handled, or handled and not said, is refused. Left out,
    every handled message is one whose args aren't said. `spec.messages` always has them all.
  - `notifies` maps the name of each message it may notify its ancestors with to the type of
    its args. Left out (`spec.notifies` is null), nothing is said of them and nothing checked.
  - `annotations` is what is said about it for whoever shows it: `title`, `description`,
    `examples`, as a type's.
  - `uses` maps a key to what it needs from others, each a `Use` of
    [`extra/uses`](extra-uses.md). A handler reads each as `context.uses.<key>`
    (`spec.usesIn(context)`).
  - `spec.asks` is the asks it knows, by name: those it uses, and those it says what to do
    with the answers of. An ask that says its types is checked both ways: what it is asked
    with (a handler that asks with other args broke its contract: `emits:ask:<name>:args`),
    and what comes of it (an answer that isn't what the ask says `success` is, or an error
    that isn't what it says `error` is, changes nothing: `args`, of `<ask>.ok` or
    `<ask>.error`).
  - A handler the spec says something checkable of (the type of its args, what it notifies
    with, what it asks with) is put in a `Contract`, which checks it: nobody has to write one
    for that.
- **`ComponentType(spec, { checks, annotations })`**, **`AnyComponentType({ checks,
  annotations })`**: the core's types of the same names, as `extra/schema` types: narrowed with
  `check` and said about with `annotate` (`"tutuca/sync"` among what is said). They are what
  `Schema.Component(spec)` and `Schema.Component()` give, and Effect's `Component(...)`.
- **`NamedComponentType(name, { checks, annotations })`**: the type of a field holding a component of whatever spec
  its scope has under that name. Its default is made by name in the scope the holder is made
  in, so a scope further in, with another spec under the name, has another there. A component
  made in no scope is of the name its spec has.
- **`Contract(handler, { pre, post, why, emits })`**: a handler with its contract, around
  another: a `PureChange`, a `Replace` or a `Change`.
  - The type of the args it takes and of what it may notify with aren't its own to say: the
    spec it is in says them (`messages`, `notifies`) and has a contract of its own that checks
    them (`contract.saidBy(...)`, with its `args` and `notifies`): the one it was given is left
    as it was, so the same contract may be given to two specs. Args the type refuses break it
    with `args`; a
    notification with a name the spec doesn't say with `emits:notify:<name>`, and one with
    other args with `emits:notify:<name>:args`.
  - `pre(instance, args)` holds before it runs, and `why` says in words why it doesn't: text,
    or a function `(instance, args)`.
  - `post(before, after, args)` holds of the component before and after.
  - `emits` says what it may send, by the way it is sent: `{ notify, ask, sendAt, reply }`,
    each a list of names (an ask, of asks or their names). A way left out is one it may not
    send by; with no `emits` at all nothing is said, and it may send anything. `sendAt` covers
    `forwardAt`, and giving an ask up is no sending. An `emits` that isn't that, or one around
    a `PureChange`, which sends nothing, is refused as the contract is made.
  - It is what it is around: around a `PureChange` it can be applied, and around a `Replace` it puts
    another component in place.
  - A condition that throws doesn't hold.
- **`Query(read, { args, returns })`**: a query with the types of its args, in order, and of
  what it gives.
- **`apply(component, messageName, args)`** is checked: a `Contract`'s args and
  `pre` before, its `post` after, then the invariants of the component it gives. On a draft
  the invariants wait: the change it is part of isn't over.
- **`query(component, queryName, ...args)`**: `component`'s, checked against a `Query`'s types.
- **`brokenInvariants(instance)`**: the names of those that don't hold. `[]` for an instance of
  a spec that says none.
- What a spec says of all this is read as data with `describe(spec)` ([`extra/describe`](extra-describe.md)).
- **`ContractError`**: what is thrown. `component` (the spec's name), `operation`, `issues` and
  `code`, the first of them: `"not-component"`, `"unknown"`, `"not-pure"`, `"args"`,
  `"arg:<i>"`, `"pre"`, `"post"`, `"emits:<way>:<name>"` (what it sent that it may not),
  `"emits:notify:<name>:args"` or `"emits:ask:<name>:args"` (what it may send, sent with other
  args), `"returns"` or `"invariant:<name>"`. `detail` is what `why` said when `pre` doesn't
  hold, and `"Name: message"` when what came isn't the args because it is an error: an ask
  that failed with something its `error` isn't. Its message is
  `Spec.operation: issues (detail)`.

```js
import {
	apply,
	ComponentSpec,
	Contract,
	PureChange,
	Query,
	query,
} from "./extra/component.js";
import { NumberType, StructType } from "./extra/schema.js";

const counterSpec = new ComponentSpec("Counter", {
	fields: { count: new NumberType() },
	queries: {
		double: new Query(
			function () {
				return this.count * 2;
			},
			{ returns: new NumberType() },
		),
	},
	invariants: {
		small() {
			return this.count < 100;
		},
	},
	messages: { add: new StructType({ amount: new NumberType() }) },
	on: {
		add: new Contract(
			new PureChange((draft, args) => {
				draft.count += args.amount;
			}),
			{
				pre: (counter, args) => counter.count + args.amount >= 0,
				why: "a counter is never negative",
			},
		),
	},
});

const counter = counterSpec.make({ count: 3 });
apply(counter, "add", { amount: 2 }).count; // 5
apply(counter, "add", { amount: "2" }); // ContractError: Counter.add: args
apply(counter, "add", { amount: -5 }); // ContractError: Counter.add: pre (a counter is never negative)
apply(counter, "add", { amount: 500 }); // ContractError: Counter.add: invariant:small
query(counter, "double"); // 6
```

## Delivered

A `Contract` is a handler, so a host delivers to it as to any other. A message that can't be
run (its args, its `pre`) isn't run, and one that broke its `post`, or sent what it doesn't say
it may, changes nothing and sends nothing: what its handler pushed is taken back.

With no one watching the host, the `ContractError` is thrown, out of the host's turn.

**`watch(host, watcher)`** has a watcher told of what happens in a host, and gives back what
stops it. A watcher is told what it has a function for:

- **`broken(error, path)`**: a delivered message that broke its contract, instead of its being
  thrown.
- **`mismatch(path, messageName, expected, taken)`**: a delivered message that was made
  expecting another type of args (`message.expects`) than its receiver says it takes, as their
  signatures. Its args were valid for both, so it runs: nothing is refused, and with no one
  watching nothing is compared.
- **`handled(path, before, after, applied)`**: a `Change`, a `Replace` or a `PureChange` ran
  and changed the root: where its component is, the root before and after, and the ids of the
  components `apply` was applied to while it ran. A handler that changed nothing, or whose
  change was refused, says nothing, so what it applied is never taken for another's. An
  `apply` outside a handler is in no one's `applied`.
  `tellHandled(host, path, before, after, applied)` is how they say it.

`extra/checks`'s `Checks` watches a host for all three: `handled` is how it finds the fields
of a component that another's handler changed.
**`applyAt(host, root, path, name, args)`** applies a pure message to the component at a path
of a root and says it as a handler's change is: what `extra/host`'s `apply` at a path is made
with.

Invariants aren't checked as messages are delivered: a message may leave one broken for the
messages it caused to mend. `extra/checks` looks at them when a turn ends.

## With `component`'s own specs

Everything here reads a spec of `component` too: it has no invariants, its queries no types,
and its messages no args said. So `query` does what `component`'s does, `apply` runs a
`PureChange` with nothing more to check, and what they refuse is a `ContractError`.

It is an extra and not part of `component`: no module needs a message checked to deliver it.

## Its types

- `ChangeFn<I, A>`: what a `Change`'s function is, `(draft, args, context) => void`. It changes
  a draft of the component `I`.
- `ReplaceFn<I, A>`: what a `Replace`'s function is, `(instance, args, context)`. It gives the
  component that takes this one's place, or nothing.
- `PureChangeFn<I, A>`: what a `PureChange`'s function is, `(draft, args, context) => void`,
  its context a `MakeContext`.
- `apply(component, name, args)` takes a name and args of a message the component handles
  (`MessageFor`), and gives a component of the same type.
- `Contract<A, I>`: `A` the args, read from its `args` type, `I` the instance its conditions
  get. `ContractOptions<A, I>` is its second argument.
- `Query<Fn>`: `Fn` is its function. `Plain<Q>` is the queries as they are on an instance,
  whether each was written as a function or a `Query`. Inside a `Query`'s function `this` isn't
  inferred: say it (`function (this: Counter) { … }`).
- `CompleteSections<F, M, On, Q>`: the sections, `component`'s and these.
- `Implementable`: what `implements` holds: anything with `problems(spec)`.
- `HandlerWatcher`: what `watch` takes: `handled`, `broken` and `mismatch`, each
  optional.
