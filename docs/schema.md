# schema

Types: what a field may hold. Imports nothing.

A type is an instance of a class. It answers three questions, and says its `kind`:

- `is(value)`: is this value one of mine?
- `makeDefault()`: what does a field of this type start with?
- `make(value)`: the value if it is valid, the default if it isn't. Nothing is converted:
  `new NumberType().make("3")` is `0`, not `3`.
- `kind`: which kind of type it is, in a word (`"String"`, `"Array"`). It is what whoever
  reads a type tells it by, so that a type of a later module of the same kind is read alike.

`makeDefault` and `make` also take a `scope`: where the value is being made. Nothing here uses
it: `ArrayType` and `RecordType` start empty. `make` hands it to `makeDefault`, so that a type of a
later module (`component`'s `ComponentType`) can make what it makes in that scope: things that
remember where they were made.

| Class | Valid values | Default | Kind |
|---|---|---|---|
| `StringType()` | strings | `""` | `"String"` |
| `NumberType()` | numbers | `0` | `"Number"` |
| `BooleanType()` | `true`, `false` | `false` | `"Boolean"` |
| `ArrayType(of)` | arrays whose items are all valid for `of` | `[]` | `"Array"` |
| `RecordType(of)` | plain objects with any keys, values all valid for `of` | `{}` | `"Record"` |

A plain object is one written as one (`{ ... }`, or made with `Object.create(null)`): an array,
an instance of a class, a `Date` or a `Map` is not. `isPlainObject(value)` says whether a value is
one, for whoever else needs to tell.

Nothing narrows them (no minimum, no pattern): a number is any number, a string any string. A
new type is a subclass of `Type`; one that says no `kind` is of a kind named as its class. The
same types with checks and annotations (a default of their own), and the types missing here (a
struct with named fields, any, literals, null or a value, a union), are
[`extra/schema`](extra-schema.md). The names are those of Effect's `Schema` wherever the two
have the same thing.

```js
import { ArrayType, RecordType, NumberType } from "./schema.js";

const minutes = new RecordType(new NumberType());
const days = new ArrayType(minutes);

minutes.makeDefault(); // {}
days.is([{ write: 25, read: 10 }]); // true
days.is([{ write: "25" }]); // false: not a number
days.make("not an array"); // []
```

## Its types

- `Type<T>`: `T` is the values of the type, what a field of it holds. `is` is a type guard
  for it, and `makeDefault` and `make` give one.
- `ValueOf<Y>`: the values a type holds. `ValueOf<StringType>` is `string`.
- `Fields`: the types of the fields of a record (or of `extra/schema`'s struct), by name. `FieldValues<F>`: the
  values those give.
