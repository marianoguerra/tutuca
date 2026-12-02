# extra/meta

What a component may say about itself under a key, and reading it. Imports `record`,
`schema` and `extra/schema`.

A spec's `meta` (in `component`) is kept as given: any key, any value, read by whoever hosts
the component. A `MetaSchema` is what a host and the components it hosts agree on for one key:
the key, and the shape of what is said under it. It is an object, like an `Ask`: the same one
is written where a component is checked and where the host reads.

- **`MetaSchema(uri, type)`**: `uri` is the key, a URI, so that two conventions never share
  one. `type` is a `StructType` (of `extra/schema`): the keys, their types and their defaults.
- **`schema.of(specOrComponent)`**: what it says under the key, with what it leaves out as the
  schema starts it, at any depth; frozen. A component that says nothing there gives what the
  schema starts with. A key with no valid default that isn't said is left out.
- **`schema.has(specOrComponent)`**: whether it says anything under the key.
- **`schema.problems(specOrComponent)`**: what is wrong with what it says, as sentences: a key
  the schema doesn't have, a value that isn't valid, a key with no default left out. None when
  it says nothing.

```js
import { MetaSchema } from "./extra/meta.js";
import {
	GreaterThanOrEqualTo,
	Int,
	MinLength,
	NullOrType,
	NumberType,
	StringType,
	StructType,
} from "./extra/schema.js";

const card = new MetaSchema(
	"https://example.com/meta/card",
	new StructType({
		title: new StringType({ checks: [new MinLength(1)] }),
		size: new StructType({
			width: new NumberType({
				checks: [new Int(), new GreaterThanOrEqualTo(1)],
				annotations: { default: 2 },
			}),
			height: new NumberType({ checks: [new Int(), new GreaterThanOrEqualTo(1)] }),
		}),
		icon: new NullOrType(new StringType()),
	}),
);

const notesSpec = component({
	name: "Notes",
	meta: { [card.uri]: { title: "Notes", size: { height: 3 } } },
}).make();

card.of(notesSpec); // { title: "Notes", size: { width: 2, height: 3 }, icon: null }
card.problems(notesSpec); // []
card.problems(component({ name: "Bare", meta: { [card.uri]: {} } }).make());
// ["Bare's meta https://example.com/meta/card lacks title, which has no default"]
```

Nothing checks a spec as it is made or registered: whoever has the schemas asks, where it
suits (a test, a page as it starts).

It is an extra and not part of `component`: no module reads a component's meta.

## Its types

- `MetaSchema<F>`: `F` is the fields of its struct, and `of` gives their values.
- `Described`: what says something under a key: a spec, or a component of one.
