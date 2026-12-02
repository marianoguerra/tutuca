# extra/sync-automerge

An engine that keeps the root in an [Automerge](https://automerge.org) document, so peers that
sync the document merge what each of them changed: two people typing in the same text both
land, two adding to a list both stay, and for a value set at once by both, one of the two wins
for everyone. Imports `record`, `extra/sync`, `extra/sync-diff`,
`extra/sync-ops` and `extra/sync-plain`.

**Automerge is given, not imported.** The engine takes the module (`@automerge/automerge`, or
its `/slim` build once its wasm is loaded) as `automerge`, as a host takes `requestTurn`. Nothing in
Tutuca imports it, and neither bundle in `dist/` has it: a page that syncs this way loads it.

```js
import * as A from "@automerge/automerge";
import { loadRoot, Sync } from "./extra/sync.js";
import { AutomergeEngine, DocHandle } from "./extra/sync-automerge.js";

const handle = new DocHandle(A); // or an automerge-repo DocHandle: repo.find(url)
const engine = new AutomergeEngine({ handle, automerge: A });
const root = await loadRoot([engine], { scope: app, make: () => app.make("List") });
const host = new Host(root, { requestTurn });
new Sync(host, { scope: app, levels }).attach(engine);
```

## The document

The document is the root's plain data at the `"shared"` level (see `extra/sync-plain`): a
component is a map with its ref under `$`, a list is a list, a map a map.

- **Text is text where the type says so.** A string whose field is a `StringType` (of `schema`
  or `extra/schema`, or a `NullOrType` of one) is Automerge text, edited with `splice`: what
  two people type at once both lands. Every other string (a `LiteralsType`'s, a ref) is an
  `ImmutableString`, set whole: of two choices made at once, one is kept.
- Which type a value has is `typedAt(root, path).type` (`extra/sync-plain`): the field of each
  component on the way, then what a list, a map or a struct of it holds (through a `NullOr`).
- **`DocPlain(automerge)`**: `docPlain.of(value)` is what a document holds as plain data. It
  keeps what it made by the document's object, and Automerge keeps what a change didn't touch
  as the same object, so the plain data of two versions of a document share what didn't change
  and the diff between them walks only what did.

## AutomergeEngine

**`AutomergeEngine({ handle, automerge })`** is an `Engine` (see `extra/sync`) at the
`"shared"` level.

- `handle` is what the engine reads and changes the document through: `doc()`, `change(fn)`,
  and `on("change", listener)` / `off`, the listener getting `{ patchInfo: { before, after } }`.
  An automerge-repo `DocHandle` has these, and so has this module's `DocHandle`.
- `load()`: the document's plain data, or null while it has no root.
- `attach(link)`: an empty document is written the root's plain data whole. One that changed
  since `load` (a peer's change merged in meanwhile) is brought to the root
  (`link.applyPlain`).
- **What a task changes is written as its ops**: a set, a delete, an `insertAt`, a `deleteAt`, a
  `splice`. The edit of a string the document has whole is written as the new string.
- **What doesn't fit is made to.** Ops are written while they fit the document; from the first
  that doesn't (another version of the app wrote it, or it moved meanwhile), what is written is
  the diff from what the document holds to the root.
- **What a peer changed** comes as the document before and after. Its ops are the diff of
  the two, applied to the root (`link.applyOps`). If they can't be, the root is brought to the
  whole document (`link.applyPlain`), and that is given to `on.failed`; if even that can't be
  (a component this app doesn't have), that is given too, and the root stays as it was.
- The engine is not told of what it writes itself.

## DocHandle

**`DocHandle(automerge, doc = automerge.init())`**: a document with no repo, for tests and for
pages that carry changes their own way.

- `doc()`, `change(fn)`, `on("change", listener)`, `off`.
- `merge(other)`: brings in what another document has.
- `applyChanges(changes)`: brings in changes, as `automerge.getChanges` gives them.

```js
const a = new DocHandle(A);
const b = new DocHandle(A, A.clone(a.doc()));
// ...each attached to its own host...
a.merge(b.doc());
b.merge(a.doc());
```

## What it doesn't do

- **A component the app doesn't have** can't come in with the plain `Plain`: `scope.remakeRef`
  throws, and the root stays as it was until a change that can be made comes. With
  `extra/sync-versions`' `fittingPlain` it is kept as it came, and what another version added
  stays in the document for it.
- **Counters, marks and cursors** of Automerge are not used. A counter a peer wrote reads as
  its number.

## Its types

- **`AutomergeModule`**, **`AutomergeDoc`**, **`DocDraft`**: what of `@automerge/automerge` is used.
- **`DocHandleLike`**, **`PatchInfo`**: what of a handle is used, and what it tells.
