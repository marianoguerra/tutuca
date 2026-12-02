# effect/schema

An Effect `Schema` as the type Tutuca has for it. Imports `effect`, `extra/component`,
`extra/interface` and `extra/schema`.

Tutuca's own `Schema` ([`porcelain/schema`](porcelain-schema.md)) is written as Effect's is:
the same names, `check` and `annotate`. So lowering one to the other is a walk over the schema's
AST where each node becomes the type of `extra/schema` of the same kind, with its checks and
what is said about it. A component written with Effect's schemas then holds, checks and says the
same as one written with Tutuca's, and whatever reads a type (lint, sync, property tests,
`describe`) reads either.

- **`toType(schema)`**: the Tutuca type of an Effect schema. The same schema gives the same
  type.

  | Effect | Tutuca |
  |---|---|
  | `Schema.String`, `Number`, `Boolean`, `Any`, `Unknown` | `StringType`, `NumberType`, `BooleanType`, `AnyType` |
  | `Schema.Int`, `Schema.Finite` | a `NumberType` with `Int`, with `Finite` |
  | `Schema.Literals([...])`, a literal | `LiteralsType` |
  | `Schema.NullOr(of)` | `NullOrType` |
  | `Schema.Union([...])` | `UnionType` |
  | `Schema.Array(of)` | `ArrayType` |
  | `Schema.Record(Schema.String, of)` | `RecordType` |
  | `Schema.Struct({...})`, every key there | `StructType` |
  | `Component(...)`, `Implements(face)`, below | `ComponentType`, `NamedComponentType`, `AnyComponentType`, `ImplementsType` |
  | anything else | a `SchemaType` |

- **Checks.** `isMinLength`, `isMaxLength`, `isMinProperties`, `isMaxProperties`, `isPattern`,
  `isInt`, `isFinite`, `isGreaterThan`, `isGreaterThanOrEqualTo`, `isLessThan`,
  `isLessThanOrEqualTo` and `isBetween` are the checks Tutuca has of those names. Any other
  (`isUUID`, a `makeFilter` of one's own) is a `Filter` that runs Effect's own check, named by
  its identifier, so nothing is weakened. A group of checks (`isInt32`) is its checks.
- **Annotations.** What is said about a schema is said about its type: `title`,
  `description`, `examples`, `default` (what a field starts with) and any other key. What
  Effect says of a check for itself isn't.
- **`"tutuca/sync"`** is such a key: how far a field goes when its component is kept or sent
  (`extra/sync-plain`). `Schema.String.annotate({ "tutuca/sync": "local" })` is written the
  same with either `Schema`, since it is an annotation and not something Tutuca would have to
  add to Effect's. This module tells Effect's types of the key, so a level that isn't one
  doesn't compile.
- **`SchemaType`**: the type of what Tutuca has no type for: a struct with an optional key, a
  tuple, a class, a template literal, a recursive schema. It is valid for what the schema is
  valid for (`Schema.is`), its kind is `"Schema"`, and nothing follows into it: lint doesn't
  know its fields, and property tests make no values for it. What holds one, at any depth, is
  one too. It has no default unless the schema is annotated with one.
- **A transformation** is read by its type side: what the state holds is what it decodes to.
- **`schemaOf(type)`**: the schema a type was made from, or null.
- **`asType(said)`**: a schema or a type, as a type: what is written with either is taken, so
  the two mix.
- **`Component(spec)`**, **`Component("Name")`**, **`Component()`**, **`Implements(face)`**: a
  component, as a schema, for a model written with Effect's: what Tutuca's own
  `Schema.Component` and `Schema.Implements` are. Effect's `Schema` has no such thing, so they
  are imported from here. Each is annotated and narrowed as any schema is, and its type keeps
  it: `Component(spec).annotate({ "tutuca/sync": "local" })` is a field kept to one place.

```js
import { Schema } from "effect";
import { Component, toType } from "./effect/schema.js";
import { signatureOf } from "./extra/schema.js";

const cookies = toType(
	Schema.Int.check(Schema.isGreaterThan(0)).annotate({ description: "How many", default: 3 }),
);
signatureOf(cookies); // "Number{int,greaterThan(0)}"
cookies.annotations; // { description: "How many", default: 3 }
cookies.make("many"); // 3

toType(Schema.Struct({ lid: Component(lidSpec), tags: Schema.Array(Schema.String) }));
// a StructType: lid a ComponentType of lidSpec, tags an ArrayType
```

## Its types

- `Lower<S>` is the Tutuca type a schema is of, as a type. A struct, an array and a record
  keep what they hold, so that what reads a model follows into them (`m.at.x`,
  `m.tags.each(...)`); any other is a type of what the schema holds (`S["Type"]`).
- `Typed<Ty>` is a schema that says the Tutuca type it is of: what `Component` and
  `Implements` give.
