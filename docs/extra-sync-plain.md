# extra/sync-plain

A tree of components as plain data, and back. Imports `record`, `schema` and `extra/sync-ops`.

Plain data is what can be written down as JSON. A component is written as an object with its
fields and, under `$`, its **ref**: the scope it was made in and the name it is found by there
(see "Refs" in `component`).

```js
{ $: "List", todos: [{ $: "work/Todo", title: "milk", done: false }], counts: { open: 1 } }
```

## Levels

Not every field goes everywhere. A field's **level** says how far:

- `"shared"`: to everyone. What a field is unless said otherwise.
- `"local"`: kept on this device, and sent to nobody (a draft, what is selected).
- `"none"`: kept nowhere (what is being dragged, whether something is being edited).

- **A field says its level where it is declared**, as an annotation of its type under
  `"tutuca/sync"` (`SYNC`):
  `draft: Schema.String.annotate({ "tutuca/sync": "local" })`. It is an annotation and not a
  function of `Schema`, so it is written the same with Effect's schemas (`effect/schema`),
  which keep a key of one's own as Tutuca's types do.
  With every field saying its own, `new Levels()`, which a `Plain` and a `Sync` have when
  given none, is all there is to it.
- **`Levels()`**, and `levels.set(spec, { field: level })`: says the levels of a spec's fields
  apart from the spec: for one that isn't yours to annotate, for one whose types take no
  annotations (`schema`'s own), or for an app that keeps a component otherwise. What it says
  is over what the type says. It returns the `Levels`, to go on. A field the spec doesn't
  have, or a level that isn't one, is an error.
- `levels.of(spec, field)` gives the level: what was set, or else what the field's type says,
  or else `"shared"`; `levels.syncsAt(spec, field, level)` says whether
  someone at `level` sees the field: at `"shared"` only the shared ones, at `"local"` those and
  the local ones, at `"none"` all.

Nothing in the modules reads how far a field goes: an annotation is only kept by its type,
and it is this extra that reads it.

## Plain

- **`Plain(level = "shared", levels = new Levels())`**: how the tree is written for someone at
  that level.
- `plain.project(value)`: the plain data of a tree. A component is its ref and the fields the
  level sees; lists and maps are gone into. What can't be written down is a `TypeError` that
  says where: `undefined`, a number that isn't finite, an object of a class, a map with the key
  `$`, and a component made in no scope that finds its spec (`refFor` gives null).
- `plain.fieldsOf(spec)`: the names of the fields the level sees.
- `plain.applyTo(root, ops, scope, report = null)`: the root with the ops applied (see `extra/sync-ops`), as a
  new root; the one given is untouched, and what the ops didn't touch is the same object in
  both, with the same id. A value an op brings is made into components (`hydrate`), and made to
  fit the type at its path (`typedAt`): one set in a component's field, and an item put in a
  list or a map a field holds, so what can't be held there becomes the default. An op that
  doesn't fit is an `OpConflictError`: also one of any kind (a set, a delete, an insert, a
  remove, an edit of text) that is of, or goes into, what isn't a field at this level, and one
  that deletes a field. `report` is what a plain that makes ops fit
  (`extra/sync-versions`' `FittingPlain`) tells what that did; this one takes them as they are
  and tells it nothing.

And what takes no level:

- **`hydrate(data, scope)`**: the tree again. Each object with a `$` is made in the scope its
  ref names, found from the root of `scope`, with `remakeRef`: its `init` doesn't run, as its
  fields were all written down. A field that wasn't (its level didn't see it, or the spec got
  it since) takes its default; what isn't a field is dropped; a value its field can't hold
  becomes the default. A ref that names no component is an error.
- **`overlay(base, over)`**: `over` with, in each component, the fields only `base` has. It is
  how what is kept here (local) and what came from afar (shared) become one: the shared data
  on top, the local fields under it. Lists are matched item by item when they hold the same
  refs at the same places; otherwise `over`'s list is taken as it is.

- **`typedAt(root, path)`**: `{ value, type, scope }`, what is at a path in a root of
  components, the type it has there, as the fields of the components on the way say (null
  where none does), and the scope of the last component on the way (null when there is none),
  where what that type makes is made. **`typeAt(type, key)`**: the type of what is at a key in
  a value of a type: an item of a list or a map, a field of a struct, the same through a
  `NullOr`; null for any other.

```js
import { hydrate, Plain } from "./extra/sync-plain.js";

// The fields say how far they go:
//   editing: Schema.Boolean.annotate({ "tutuca/sync": "none" })
//   draft: Schema.String.annotate({ "tutuca/sync": "local" })
const shared = new Plain("shared");

const data = shared.project(list); // no `editing`, no `draft`
const again = hydrate(JSON.parse(JSON.stringify(data)), app);
infoOf(again.todos[0]).scope === app.child("work"); // true
```

Said apart, for specs whose fields don't say it:

```js
const levels = new Levels().set(todoSpec, { editing: "none" }).set(listSpec, { draft: "local" });
const shared = new Plain("shared", levels);
```

A component made again has a new id: it is another instance that holds the same. That is why
what comes from afar is applied as ops (`applyTo`) and not by making the whole tree again: the
components nobody changed stay the ones they were.

## Its types

- **`Level`**: `"shared" | "local" | "none"`.
- **`FieldLevels<S>`**: what `levels.set` takes for the spec `S`: only its fields.
