# extra/interface

What a component offers others, said apart from any component. Imports `component`, `record`,
`extra/describe` and `extra/schema`.

An interface is an object, like an `Ask`: the same one is written where a spec says it
implements it, where a field says it holds one, and where someone asks whether a component is
one. Nothing is registered anywhere.

- **`Interface(name, { messages, pure, queries, notifies })`**:
  - `messages` maps a message's name to the type of its args.
  - `pure` is the same for messages that must be pure: ones `apply` can run.
  - `queries` maps a query's name to `{ args, returns }`: the types of its args, in order, and
    of what it gives.
  - `notifies` maps the name of each message its components notify up with to the type of
    its args. A spec has a name when it says it (`notifies`) or one of its handlers says it
    may (`emits: { notify: [...] }`), and the type when it says the same one.
  - A type left null (or out) isn't asked for: the name alone is.
- **`face.problems(spec)`**: what a spec lacks to implement it, as sentences, read off what
  it says of itself (`describe(spec)`, [`extra/describe`](extra-describe.md)). Types are
  compared by what they are valid for (`extra/schema`'s `signatureOf`), not by being the same
  object.
- **`face.isImplementedBy(value)`**: whether it is a component whose spec says it implements
  this (`implements: [face]`). Saying so is what counts: a spec that has everything and
  doesn't say it isn't one. And a spec that says so was checked as it was made.
- **`ImplementsType(face)`**: the type of a field holding any component that implements it. It
  has no default: such a field must be given its component, or be in a `NullOrType` or a
  list.

```js
import { apply, PureChange, Query } from "./extra/component.js";
import { component } from "./porcelain/component.js";
import { Schema } from "./porcelain/schema.js";
import { Interface, ImplementsType } from "./extra/interface.js";
import { ArrayType, NumberType, StructType } from "./extra/schema.js";

const countable = new Interface("Countable", {
	pure: { add: new StructType({ amount: new NumberType() }) },
	queries: { total: { returns: new NumberType() } },
});

const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: new NumberType() }),
	implements: [countable],
	messages: { add: new StructType({ amount: new NumberType() }) },
}).make({
	queries: {
		total: new Query(
			function () {
				return this.count;
			},
			{ returns: new NumberType() },
		),
	},
	on: {
		add: new PureChange((draft, args) => {
			draft.count += args.amount;
		}),
	},
});

// Holds anything countable, and changes it knowing no more of it than that.
const boardSpec = component({
	name: "Board",
	model: Schema.Struct({ items: new ArrayType(new ImplementsType(countable)) }),
}).make({
	on: {
		addToAll: new PureChange((draft, args) => {
			for (const item of draft.items) apply(item, "add", args);
		}),
	},
});

component({ name: "Empty", implements: [countable] }).make();
// Error: Empty: its message add is missing (Countable); its query total is missing (Countable)
```

A spec of `component` says no types, so what an interface asks for of them it lacks; an
interface that asks for names alone it may have.

It is an extra and not part of `component`: a component is found by where it is, not by what
it offers.

## Its types

- `InterfaceSections`: the constructor's second argument. `QueryTypes`: `{ args, returns }`.
- `isImplementedBy` is a type guard for a component, and `ImplementsType` holds `AnyComponent`:
  the types don't follow what an interface offers.
