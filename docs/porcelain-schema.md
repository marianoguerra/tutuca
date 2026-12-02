# porcelain/schema

The types, written short. Imports `extra/schema`, `extra/component` and `extra/interface`.

`Schema` has a value for each type that is given nothing, and a function for each that holds
others. What narrows a type is given with `check`, and what is said about it with `annotate`.
Each gives the type anew, so `Schema.String` itself never changes.

| Written | Is |
|---|---|
| `Schema.Any` | `new AnyType()` |
| `Schema.String` | `new StringType()` |
| `Schema.Number` | `new NumberType()` |
| `Schema.Int` | `new NumberType({ checks: [new Int()] })` |
| `Schema.Finite` | `new NumberType({ checks: [new Finite()] })` |
| `Schema.Boolean` | `new BooleanType()` |
| `Schema.Literals(values)` | `new LiteralsType(values)` |
| `Schema.NullOr(of)` | `new NullOrType(of)` |
| `Schema.Union(types)` | `new UnionType(types)` |
| `Schema.Array(of)` | `new ArrayType(of)` |
| `Schema.Record(Schema.String, of)` | `new RecordType(of)`: the keys are strings, and it is said so |
| `Schema.Struct(fields)` | `new StructType(fields)` |
| `Schema.Component(spec)` | `new ComponentType(spec)` |
| `Schema.Component("Name")` | `new NamedComponentType("Name")`: what the scope has under that name |
| `Schema.Component()` | `new AnyComponentType()` |
| `Schema.Implements(face)` | `new ImplementsType(face)` |

| Check | Is |
|---|---|
| `Schema.isMinLength(n)`, `Schema.isMaxLength(n)` | `new MinLength(n)`, `new MaxLength(n)`: of a string or an array |
| `Schema.isMinProperties(n)`, `Schema.isMaxProperties(n)` | `new MinProperties(n)`, `new MaxProperties(n)`: of a record |
| `Schema.isPattern(regExp)` | `new Pattern(regExp)` |
| `Schema.isInt()`, `Schema.isFinite()` | `new Int()`, `new Finite()`: a whole number; one that isn't NaN or an infinity |
| `Schema.isGreaterThan(n)`, `Schema.isGreaterThanOrEqualTo(n)` | `new GreaterThan(n)`, `new GreaterThanOrEqualTo(n)` |
| `Schema.isLessThan(n)`, `Schema.isLessThanOrEqualTo(n)` | `new LessThan(n)`, `new LessThanOrEqualTo(n)` |
| `Schema.isBetween({ minimum, maximum })` | `new Between({ minimum, maximum })` |
| `Schema.makeFilter(fn, { identifier })` | `new Filter(fn, { identifier })`: a check of one's own |

```js
import { Schema } from "./porcelain/schema.js";

const todoSpec = component({
	name: "Todo",
	model: Schema.Struct({
		text: Schema.String.check(Schema.isMinLength(1)).annotate({ default: "untitled" }),
		minutes: Schema.Int.check(Schema.isBetween({ minimum: 5, maximum: 120 })),
		state: Schema.Literals(["open", "done"]),
		due: Schema.NullOr(Schema.Number),
		tags: Schema.Array(Schema.String).check(Schema.isMaxLength(3)),
		notes: Schema.Array(Schema.Component("Note")),
	}),
}).make();
```

The types are `extra/schema`'s complete ones. The names are those of Effect's `Schema` wherever
the two have the same thing, so that a type reads the same written with either.

It is porcelain and not part of `extra/schema`: a type is the same however it was written.

## Its types

Each gives the type of its class, with what it holds: `Schema.Literals(["open", "done"])` is a
`LiteralsType<"open" | "done">`, and `Schema.Component(spec)` a `ComponentType` of that spec.
