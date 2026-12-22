# extra/sync

Keeps a host's root the same as what is kept elsewhere: a storage, a remote, other clients.
Imports `extra/sync-plain` and `extra/sync-diff`.

What is kept the same is the **state**, not the messages: each change of the root is told to
the **engines** as ops over its plain data (see `extra/sync-ops`, `extra/sync-plain`), and an
engine applies to the root what comes from where it keeps it.

```js
import { loadRoot, StorageEngine, Sync } from "./extra/sync.js";
import { RemoteEngine } from "./extra/sync-remote.js";

// A field that isn't for everyone says so where it is declared:
//   editing: Schema.Boolean.annotate({ "tutuca/sync": "none" })
//   draft: Schema.String.annotate({ "tutuca/sync": "local" })
const engines = [new RemoteEngine({ transport }), new StorageEngine(localStorage, "todos")];

const root = await loadRoot(engines, { scope: app, make: () => app.make("List") });
const host = new Host(root, { requestTurn });
new Sync(host, { scope: app }).attach(...engines);
```

How far a field goes is said by its type (`"tutuca/sync"`, see `extra/sync-plain`). For a spec
that isn't yours to annotate, or whose types take no annotations (`schema`'s own), it is said
apart and given as `levels`:

```js
import { Levels } from "./extra/sync-plain.js";

const levels = new Levels().set(todoSpec, { editing: "none" }).set(listSpec, { draft: "local" });
new Sync(host, { scope: app, levels }).attach(...engines);
```

## An engine

**`Engine(name = "engine", level = "shared")`** is what keeps the root somewhere. A subclass
says how; what it doesn't say does nothing.

- `level`: which fields it is told of. A `"shared"` engine sees the shared fields, a `"local"`
  one those and the local ones.
- `load()`: the plain data it has, or a promise of it; null when it has none.
- `attach(link)`: it is now told of this root's changes. `link` is how it reaches the root.
- `prepare(change)`: called **before** a change is made. It makes ready what `commit` will
  write, and returns it. If it throws, the change doesn't happen: a task's change that can't be
  written down fails the task, as a handler that throws does, so the root and what is kept
  never part.
- `commit(change, prepared)`: called once the change is made, with what `prepare` returned. It
  can't refuse any more: what it throws is given to `on.failed`.
- `detach()`: it is told no more.

A **`SyncChange`** is `prev` and `next`, the two roots, `source`, the engine it came from (null
for a change made here), and `change.opsAt(plain)`: the ops between
them for a `Plain`, worked out once for all the engines of a level.

A **`Link`** is an engine's side of the `Sync`:

- `link.root`, `link.plain` (the `Plain` of the engine's level), `link.project()` (the root's
  plain data at that level).
- `link.applyOps(ops)`: what came from elsewhere, applied to the root.
- `link.diff(before, after)`: the ops between two trees of plain data.
- `link.applyPlain(data)`: the root brought to that plain data. Only what differs is touched,
  and the fields the engine's level doesn't see stay.
- `link.apply(change)`: the root becomes `change(root)`; the two above are this.
- `link.failed(error)`, `link.rejected(ops)`: tells whoever made the `Sync`.
- `link.report`: what the two that apply give the plain as the last argument of `applyTo`. A
  plain that makes what comes fit (`extra/sync-versions`) tells it what that did, and it tells
  `on.migrated`.

What an engine applies is shown at once (`host.change`), and the other engines are told of it
like any change. The engine it came from is not: it has it already. If another engine can't
prepare it, that is given to `on.failed` and the change is still made, as it happened
elsewhere already. What an engine applies while engines are being told of a change waits until
all were told, and so does telling them of a change made meanwhile (in `on.failed`, say): each
is told of every change once, in order.

## Sync

- **`Sync(host, { scope, levels, plain, on })`**: `scope` is any scope of the tree the components are
  made in, to make again what comes as refs. `levels` says how far the fields go apart from
  their types, for those that don't say it themselves (`new Levels()` when not given).
  `plain(level, levels)` makes each engine's `Plain`: `extra/sync-versions`' `fittingPlain`
  makes what comes from another version fit. `on` is `{ failed, rejected, migrated }`:
  - `failed({ engine, error })`: an engine couldn't commit a change, or couldn't take what came
    from where it keeps the root.
  - `rejected({ engine, ops })`: changes made here were given up, as data: the engine's remote
    had others first.
  - `migrated({ engine, migration })`: what came from the engine was made to fit this version
    of the app, and how (`extra/sync-versions`).
- `sync.attach(...engines)`: from now on they are told. It listens to the host's state
  (`before` and `subscribe`).
- `sync.detach()`: detaches every engine and stops listening.

## Starting

- **`loadPlain(engines)`**: what the engines keep, `{ stored, level }`: the shared laid over the
  local (`overlay`), and `"local"` when a local engine had something. `stored` is null when
  none had anything. An engine of the level `"none"` (`extra/history`'s) keeps nothing to
  start from and isn't asked, wherever it is among them.
- **`loadRoot(engines, { scope, make, remake })`**: a promise of the root to start with. It
  loads every engine, lays what is shared over what is local (`overlay`), and makes the tree
  (`hydrate`); when no engine had anything it is `make()`. The host is made with it, and then
  the same engines are attached. `remake(stored, level)` makes the tree otherwise:
  `extra/sync-versions`' `loadFitted` is this with one that makes what was kept fit.

## StorageEngine

- **`StorageEngine(storage, key, level = "local")`**: keeps the root's plain data as JSON under
  `key` in `storage`, which is a `localStorage` or anything with its `getItem` and `setItem`.
  It writes all of it on each change, and never applies anything.

## A smallest engine

```js
class Log extends Engine {
	attach(link) {
		this.link = link;
	}
	commit(change) {
		console.log(change.opsAt(this.link.plain).map(String));
	}
}
```

## What it doesn't do

- **A component made again is another instance**, with a new id. When what comes from afar
  replaces a component, a reply or an answer on its way to the old one finds nobody
  (`shouldRun`), and tasks that waited keep their paths, which may now lead elsewhere.
- **A component in no scope can't be kept**: `project` needs its ref. A handler that makes
  components makes them with `context.make`, in the scope of the one handling.
- **Versions.** Two pages with different specs still read each other, by `hydrate`'s rules:
  a field one doesn't have is dropped, one it has and didn't get is its default. But nothing
  reports it, and a ref one of them doesn't have is an error (given to `on.failed` when it
  comes from afar). `extra/sync-versions` says what it does, and keeps what it doesn't know.
- **A group's id in the state** names nothing in another session (see `task-group`).

It is an extra and not part of `host`: a host needs none of it, and a page that keeps two
things of its root by hand (as `examples/app/main.js` does) needs no engines. What it needs of
the modules is small and is theirs: `state.before`, `host.change`, `scope.remakeRef`.

## Its types

- **`SyncOptions`**, **`SyncHandlers`**: what `Sync` takes, and its `on`.
- **`KeptText`**: what `StorageEngine` uses of a storage.
