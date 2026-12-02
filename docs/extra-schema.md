# extra/schema

The complete schema: every type of `schema` again, under the same name, each with more to say,
and the types `schema` lacks. Imports `schema`.

`schema` is what the modules need: five types, nothing that narrows them. This is what a page
may want besides. Each class here takes what `schema`'s takes, then `{ checks, annotations }`,
and with neither it is valid for the same values, starts with the same default and says the same
`kind`. So a module's fields can be written with either, and the two mix: these hold `schema`'s
types and `component`'s `ComponentType`, and each is a `Type` of `schema` (`instanceof`).

`dist/tutuca.core.js` has `schema`'s, and `dist/tutuca.full.js` has these under those names: a
page loads the one it wants. In the full one the modules themselves (`component`'s
`ComponentType`) are still built on `schema`'s `Type`, which these are too.

| Class | Valid values | Default | Kind |
|---|---|---|---|
| `AnyType()` | anything but `undefined` | `null` | `"Any"` |
| `StringType()` | strings | `""` | `"String"` |
| `NumberType()` | numbers | `0`, or what its checks suggest | `"Number"` |
| `BooleanType()` | `true`, `false` | `false` | `"Boolean"` |
| `LiteralsType(literals)` | one of `literals` | the first | `"Literals"` |
| `NullOrType(of)` | `null`, or a value valid for `of` | `null` | `"NullOr"` |
| `UnionType(members)` | a value valid for any of `members` | the first's | `"Union"` |
| `ArrayType(of)` | arrays whose items are all valid for `of` | `[]` | `"Array"` |
| `RecordType(of)` | plain objects whose values are all valid for `of` | `{}` | `"Record"` |
| `StructType(fields)` | plain objects with exactly the keys of `fields`, each valid | every field made | `"Struct"` |

Every type takes:

- **`checks`**: what narrows it, each a `Check`. They run after the type's own test, so a
  check of a number is only given numbers.
- **`annotations`**: what is said about it. `default` is what it starts with instead of its
  own; `title`, `description` and `examples` are for whoever shows it. Any other key is kept:
  `"tutuca/sync"` is one `extra/sync-plain` reads, how far a field of the type goes.

A type isn't changed once made: `type.check(...checks)` and `type.annotate(annotations)` give
the same type with more checks, or more said.

A check is data: it has an `id`, the `args` it was made with, and a `test`.

| Check | Passes | Of |
|---|---|---|
| `MinLength(n)`, `MaxLength(n)` | `length` at least, at most `n` | a string, an array |
| `MinProperties(n)`, `MaxProperties(n)` | at least, at most `n` keys | a record |
| `Pattern(regExp)` | text the pattern matches | a string |
| `Int()` | whole numbers | a number |
| `Finite()` | numbers that aren't `NaN` or infinite | a number |
| `GreaterThan(n)`, `GreaterThanOrEqualTo(n)` | more than `n`, `n` or more | a number |
| `LessThan(n)`, `LessThanOrEqualTo(n)` | less than `n`, `n` or less | a number |
| `Between({ minimum, maximum })` | from `minimum` to `maximum`, both included | a number |
| `Filter(fn, { identifier })` | what `fn` gives `true` or nothing for | any |

```js
import {
	ArrayType, Between, Filter, Int, LiteralsType, MaxLength, MinLength, NullOrType, NumberType,
	StringType, StructType,
} from "./extra/schema.js";

const todo = new StructType({
	text: new StringType({ checks: [new MinLength(1)], annotations: { default: "untitled" } }),
	minutes: new NumberType({ checks: [new Int(), new Between({ minimum: 5, maximum: 120 })] }),
	state: new LiteralsType(["open", "done"]),
	due: new NullOrType(new NumberType()),
});

todo.makeDefault(); // { text: "untitled", minutes: 5, state: "open", due: null }
todo.is({ text: "", minutes: 25, state: "open", due: null }); // false: text is empty
new ArrayType(todo).check(new MaxLength(3)).make("not an array"); // []
new NumberType({ checks: [new Filter((n) => n % 2 === 0)] }).make(3); // 0
```

`StructType` is only here: no module holds a plain object with named fields, and a record is
what has them in the tree.

- **`signatureOf(type)`**: text that is the same for two types when they are valid for the
  same values: `Number{int,greaterThanOrEqualTo(0)}`, `Array(Struct(id:String,done:Boolean))`.
  What a type is annotated with isn't part of it. A check is, by its `signature()`: its id and
  args. A `Filter` with an `identifier` is the same wherever it is written, and one with none
  only where it is the same function. It takes `schema`'s types too, and a type says its own
  with `signature()`: its `kindSaid()` (its kind, with what it is of) and what narrows it, so a
  type of one's own says only the first. It is what `extra/interface` compares.

## What differs from `schema`

- **`undefined` is never valid**, for `AnyType` too: a value that is missing takes the default.
- **A default that isn't valid makes the value required.**
  `new ArrayType(of, { checks: [new MinLength(1)] })` starts with `[]`, which it refuses: `make`
  of anything invalid throws a `NoDefaultError`, and so does making a record that has it as a
  field without giving it. Annotate it with a `default`, or give the value.
- **A number's default is pulled within its checks.** It is `0` when they pass it, and else
  the first value they suggest that passes them all: `GreaterThanOrEqualTo(1)` starts at `1`.
- **An option a type doesn't take is refused** when the type is made (`minLength`), with a
  `TypeError`, and so is a check that is a bare function.
- **A new type is a subclass of `Type`**, as in `schema`. It says `accepts(value)` (its kind)
  and `ownDefault(scope)`, and gets `checks` and `annotations` from `Type`; or it says `is` and
  `makeDefault` as a `schema` type does. One that says no `kind` is of a kind named as its class.
- **A new check is a subclass of `Check`** that says its `id` and its `test(value)`, and
  `suggests()` when a default can be pulled to pass it.
- A `Pattern` is used without its `g` and `y` flags: with them it would remember where it
  matched last.
- A `Filter`'s function passes a value by giving `true` or nothing, and refuses it by giving
  `false` or what is wrong in words, as Effect's filters do.

A component in a field is still `component`'s `ComponentType(spec)`; one of several specs is
`new UnionType([new ComponentType(a), new ComponentType(b)])`, and one that may be absent
`new NullOrType(new ComponentType(a))`.

It is an extra and not part of `schema`: no module needs a constraint to do what it does.

## Its types

- `TypeOptions<T>` is what every type takes (`checks`, `annotations`). `Annotations<T>` is
  what is said about a type, and `Predicate<T>` a filter's function.
- `Check<T>` is a check of values of `T`.
- `LiteralsType<V>` keeps its values as written: `new LiteralsType(["open", "done"])` holds
  `"open" | "done"`.
- `NullOrType<T>` holds `T | null`, and `UnionType<Ts>` what any of its members holds.
- `check` and `annotate` give `this`: the type they are of.
