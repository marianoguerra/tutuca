# extra/sync-versions

What comes from another version of the app, made to fit this one: plain data an older or a
newer version stored or sent, ops from a peer that runs one, and the root of the code before an
edit. Imports `component`, `record`, `schema`, `extra/schema`, `extra/sync`, `extra/sync-ops`
and `extra/sync-plain`.

Without it, `hydrate` makes what it is given as it is: a value its type refuses takes the
default where `make` says so, quietly, and a ref this app has no component for throws. With it
the rules are said and what each did is told:

- a field a component doesn't declare is **dropped**;
- a value its type refuses is **reset** to the type's default, where it is: one item of a
  list, one value of a map, and the others stay;
- a field the data lacks is **added**, at its default. Only the fields the level sees count: a
  `"shared"` projection that has no `"local"` field isn't missing it;
- a component this app doesn't have is kept as it came, as an **unknown** one.

## Migration

**`Migration`** is what was done: `added` (paths), `reset` (`{ path, before, after }`),
`dropped` (paths), `unknown` (`{ path, ref }`). `migration.isEmpty` when it did nothing.

## Making plain data fit

- **`rebuild(data, scope, plain = new FittingPlain("none"), fitting)`**: `{ root, migration }`,
  the root `data` means to this version. `plain` says the level `data` was written at, for
  what is missing. It doesn't check the root's invariants (`extra/checks` does).
- **`carry(previous, scope, fitting)`**: the root of the code before an edit, made again with
  the components after it, every field included. A field whose type changed keeps its value
  when the new type takes it.
- **`loadFitted(engines, { scope, make, levels, onMigrated })`**: `loadRoot` (`extra/sync`) that
  rebuilds, telling `onMigrated(migration)` what that did.
- **`Fitting(scope, plain, migration)`**: one making, `fitting.field(value, type, path, scope)`,
  with a default made in the scope of the component its field is in (the fitting's when not
  said); what the three above are made of. `fitting.find(ref)` is where it finds a ref's spec: a
  subclass may look further than the scope, and `rebuild` and `carry` take one as their
  `fitting`, with the plain it writes with. `playground/example` carries a root across an
  edit that way: its components are made in no scope, so its plain writes each down by its
  name among the example's specs and its fitting finds it by that name.

```js
const { root, migration } = rebuild(stored, app, new FittingPlain("local", levels));
// migration.reset: [{ path: ["todos", 0, "status"], before: "doing", after: "todo" }]
```

## Ops from another version

**`FittingPlain(level, levels)`** is a `Plain` (`extra/sync-plain`) that makes what ops bring
fit as they are applied:

- an op under a field the component doesn't declare (or the level doesn't see) is dropped: the
  field stays where it is kept, for the peers that have it;
- what an op sets is fitted (`Fitting`), and a text edit that leaves a string its type refuses
  makes it the default;
- an op into an unknown component lands in what it keeps, and the component is set again: made
  the real one if this app has its ref by now.

A `Sync` takes it as `plain`, and tells what it did to `on.migrated({ engine, migration })`:

```js
import { fittingPlain, loadFitted } from "./extra/sync-versions.js";

const root = await loadFitted(engines, { scope: app, levels, make, onMigrated });
new Sync(host, { scope: app, levels, plain: fittingPlain, on: { migrated } }).attach(...engines);
```

An engine that keeps a copy (`extra/sync-automerge`'s document, `extra/sync-remote`'s remote)
writes into it what made the root, so a field this version doesn't know is never touched in
it: peers on two versions don't fight over it.

## UnknownComponent

**`UnknownComponent`** is the spec of a component this app doesn't have: its `ref`, and its
fields as they came in `data`. `FittingPlain` writes it back as it came, `{ $: ref, ...data }`,
so a peer that has it gets it whole. `isUnknown(value)` says whether a value is one.
**`specOfRef(scope, ref)`**: `{ spec, scope }` a ref names, or null.

## What it doesn't do

- **Invariants** of what was made aren't checked here: what was made is valid field by field.
- **A component with no default for a field** it lacks throws, as `make` does.
- **What a reload changed in the specs** isn't listed: the values say.
