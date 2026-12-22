# extra/vocabulary

Classes that go to plain data and back, and to components and back. Imports `component`,
`record`, `schema`, `extra/component`, `extra/schema` and `extra/sync-plain`.

Something that holds only data and others like it can be kept, sent, shown and edited, when
there is a way to write it down. A **`Vocabulary`** is that way for a set of classes, said
once for each: its name and the type of each field. Nothing is written per class.

```js
import { isA, Kind, listOf, Vocabulary } from "./extra/vocabulary.js";

class Circle { constructor(radius) { this.radius = radius; } }
class Group { constructor(title, shapes) { this.title = title; this.shapes = shapes; } }

const vocabulary = new Vocabulary([
	new Kind("Circle", Circle, { radius: Schema.Number }),
	new Kind("Group", Group, { title: Schema.String, shapes: listOf(isA(Circle)) }),
]);

const said = vocabulary.said(new Group("all", [new Circle(1)]));
// { $: "Group", title: "all", shapes: [{ $: "Circle", radius: 1 }] }
vocabulary.read(said); // a Group again
```

- **`new Kind(name, cls, fields, { make, inherited })`**: `name` is what is written for it
  under `$`, said rather than read from the class, which a bundler that minifies renames.
  `fields` is the type of each field, in the order they are written down. One is made from
  its fields as they are, with no constructor run, unless `make(values)` says how.
  `inherited` says that what extends the class and has no kind of its own is written as it.
- Types for fields: any of `extra/schema`, **`isA(cls)`** (something of a class, or of one
  that extends it), **`listOf(type)`**, **`orNull(type)`**, and **`DATA`** (any plain data).
- **`vocabulary.said(thing)`** is plain data, with the kind under `$`: what `JSON.stringify`
  takes. A component is written with its spec's ref, as `extra/sync-plain` does. What is of no
  kind is refused, saying where it is.
- **`vocabulary.read(data, { scope })`** is the thing again. A kind nobody said and a field
  that isn't of its type are refused, saying where. `scope` is where a component that isn't of
  the vocabulary is made.
- **`vocabulary.same(a, b)`**: whether two say the same. `sameData(a, b)` is that of plain data.
- **`vocabulary.scope`** has a component for each kind, of its name and its fields, where a
  field that holds something of the vocabulary holds its component. Each takes `set`, `{ field,
  value }`. **`toComponent(thing)`** is the thing as that component and
  **`fromComponent(component)`** the thing it says now: what a page shows and edits is read
  back as what it is. Both take `{ scope }`, as `read` does: where a component the thing holds
  that isn't of the vocabulary is made (the card a message carries).
- `vocabulary.add(kind)` adds one, and `vocabulary.with(kinds)` is another with more.

`$` is the key `extra/sync-plain` writes a component's spec under, so a component of a kind
and its data are the same thing written the same way.

## Its types

- `KindSaid`: what a `Kind` may say. `IsAType`: the type `isA` gives.
