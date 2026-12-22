# record

A spec (a name, typed fields, methods) and the instances made from it. Imports immer for
updates. A field's type is whatever has `make(value, scope)`, as `schema`'s types do: nothing of
`schema` is imported.

A record has no message handlers and knows nothing of paths, views or the tree it may sit in.

## What an instance is

```js
const instance = Object.create(spec.proto, { [tutucaSym]: { value: info, enumerable: true } });
for (const [field, type] of Object.entries(spec.fields))
	instance[field] = type.make(values[field], scope);
Object.freeze(instance);
```

- The **prototype** holds the spec's methods and getters, so `this` in them is the instance.
- The **own string keys** are exactly the spec's fields.
- **One symbol**, `tutucaSym`, holds a `RecordInfo`:
  - `id`: a number fresh for each instance made. Updates keep it, so it tells "the same
    instance, later" from "another instance", and can key a cache.
  - `spec`: the spec, for introspection.
  - `scope`: the scope the instance was made in, or null when it was made in none.
  - `isOf(spec)`, `sameAs(otherInfo)`, `specName`, `lookup(section, name)`: what other code uses
    instead of reading those. `lookup` gives what the instance's scope, or one of its parents,
    has under `name` in `section`; null when nothing does, or when there is no scope.

`infoOf(value)` is the `RecordInfo` of an instance, and undefined for anything else.
`isRecord(value)` says whether it has one.

`new RecordSpec(name, fields, methods = {})` takes the fields as `{ name: Type }`, and the methods
as an object whose methods and getters go on the prototype of every instance.
`spec.make(values = {}, scope = null)` gives a new instance: each field takes the value given for
it when its type says it is valid, and the type's default otherwise, made in the same scope as the
instance.

Instances are frozen, and so are the lists and maps they are made with, at any depth: a list given
to `make` is the instance's from then on. `update(instance, change)` runs `change` on an immer draft and returns the
next instance: a new frozen object, same prototype, same `RecordInfo`. What wasn't changed is
shared with the instance before. If `change` changes nothing, the result is the very same instance.

Given a draft (in a change already under way), `update` runs `change` on it as it is and gives
it back: immer would otherwise give a copy apart and leave the draft as it was.

## Example

```js
import { NumberType, StringType } from "./schema.js";
import { infoOf, RecordSpec, update } from "./record.js";

const counterSpec = new RecordSpec(
	"Counter",
	{ count: new NumberType(), label: new StringType() },
	{
		get doubled() {
			return this.count * 2;
		},
		isAbove(limit) {
			return this.count > limit;
		},
	},
);

const first = counterSpec.make({ count: 3, label: 7 });
first.count; // 3
first.label; // "": 7 is not a string, so the default
first.doubled; // 6
first.isAbove(2); // true

const second = update(first, (draft) => {
	draft.count += 1;
});
second.count; // 4
first.count; // 3: first is frozen and unchanged
infoOf(second) === infoOf(first); // true: the same instance, later
infoOf(second).specName; // "Counter"

update(second, () => {}) === second; // true: no change
```

## Its types

- `RecordSpec<F, M>`: `F` is its fields, `M` its methods. `NoMethods` is the `M` of a spec with
  no methods.
- `AnyRecordSpec`: a spec of any fields and methods. `AnyInstance<S>`: an instance of any spec.
- `Instance<F, M, S>`: an instance of a spec: its fields, read-only, its methods, and its
  `RecordInfo`. `S` is the spec itself, when it is of a class that says more than `RecordSpec`
  does.
- `InstanceOf<S>`: the instances a spec makes: `InstanceOf<typeof counterSpec>`.
- `ValuesFor<F>`: what `make` takes: a value for any of the fields.
- `Draft<T>`: a draft of a value, as immer gives one to change: what `update` hands to its
  `change`. The same value with nothing read-only, all the way down, except what isn't state: a
  function, and an instance's `RecordInfo` (its spec and scope are not the draft's to change).
