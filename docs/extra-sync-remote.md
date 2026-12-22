# extra/sync-remote

An engine that keeps the root the same as other clients', through a remote that puts
everyone's changes in one order. Imports `extra/sync` and `extra/sync-ops`.

The remote keeps the plain data and a **version**, a number that goes up by one with each
change it takes. A client sends its ops with the version they were made against. If that is
the remote's version, it applies them and tells everyone; if not, somebody else got there
first, and it refuses. **The first of two changes made at once wins**; the other is given up,
and its client takes what the remote has.

- **`RemoteEngine({ transport, level = "shared", clientId, later })`**: an `Engine` (see
  `extra/sync`).
  - `transport` is the way to the remote:
    - `push(batch)` sends a batch.
    - `subscribe(callback)` has `callback(message)` called for each message, and returns a
      function that stops it.
    - `load()` gives `{ version, value }`, what the remote has, or null; or a promise of it.

    Messages arrive in the order they were sent.
  - `clientId` tells this client from the others, a random UUID unless given.
  - `later(run)` is how the changes made together become one batch: it calls `run` once the
    tasks at hand are done. `queueMicrotask` unless given.
- **`Relay({ version, value, save })`**: the remote's side, wherever it runs (a server, a
  worker). `relay.load()` is what a transport's `load` gives. `relay.receive(batch)` returns
  the message to send **every** client. `save({ version, value })` is called after each batch
  taken, to keep it. A batch is taken whole or not at all.
- **`MemoryRemote({ version, value, save, later })`**: a relay in this very process, and
  `remote.connect()`, a transport to it (a **`MemoryTransport`**) for each client. It delivers
  later, as a network would. For tests, and for two hosts in one page.

What goes over the transport is data:

```js
// A batch, from a client. base: the version its ops were made against.
{ clientId, seq, base, ops: [{ op: "set", path: ["todos", 0, "title"], value: "milk" }] }

// A message, from the remote to every client.
{ type: "batch", clientId, seq, version, ops }
{ type: "reject", clientId, seq }
```

```js
import { loadRoot, Sync } from "./extra/sync.js";
import { MemoryRemote, RemoteEngine } from "./extra/sync-remote.js";

const remote = new MemoryRemote();
const engine = new RemoteEngine({ transport: remote.connect() });
const root = await loadRoot([engine], { scope: app, make: () => app.make("List") });
const host = new Host(root, { requestTurn });
const rejected = ({ ops }) => console.log("given up:", ops);
new Sync(host, { scope: app, on: { rejected } }).attach(engine);
```

## How a client goes

- **Starting.** `load` subscribes first and then loads, so nothing sent in between is missed.
  When the remote has nothing, the first client gives it its root.
- **Sending.** One batch is on its way at a time. The changes made meanwhile wait, and go as
  the next batch once this one is confirmed, made against the version it gave.
- **Receiving.** A batch of another client that is the next version, with nothing of ours on
  its way or waiting, is applied to the root (`link.applyOps`).
- **Resync.** When our batch is refused, a version is missing, or another's batch arrives while
  ours is on its way or waiting, the client loads what the remote has and brings the root to
  it (`link.applyPlain`). What wasn't confirmed is given to `on.rejected`. Messages that arrive
  during the load wait for it.
  A resync that can't load, or can't take what it loaded, is over and is given to `on.failed`.
  After one that can't load, the next change or message tries again.
- **Detaching** pushes what waited and unsubscribes. With a batch not confirmed yet, or a
  resync going on, what waited can't be pushed: it is given to `on.rejected`, and the resync
  is given up.
- **Attached again**, or told by its transport that it lost messages and has its connection
  again (**`engine.reconnected()`**), a client loads what the remote has. When nobody else
  changed it, what changed here meanwhile is sent. When somebody did, theirs is taken, and
  what changed here is given to `on.rejected`.

Nothing is merged: of two changes made at once, to the same field or not, one is given up.
The fields below the engine's level never leave, and what comes from afar leaves them as they
are. The items of a list are known by what they hold: when others leave the list, an item
keeps its own such fields unless it changed at the same time.

Whether the connection is up is the transport's business: a client that missed messages finds
out by the next version it sees, and resyncs, but one that waits for a confirmation that was
lost sees none. A transport that can lose messages calls `engine.reconnected()`. If somebody
else's change came after the lost confirmation, the batch it was for is given to `on.rejected`
though the remote took it: the remote doesn't say whose changes it has.

It is an extra of its own and not part of `extra/sync`: a page that only keeps its root in a
storage needs none of it.

## Its types

- **`Transport`**, **`Batch`**, **`RemoteMessage`**, **`Stored`**: the way to the remote, and
  what goes over it.
- **`RemoteEngineOptions`**, **`RelayOptions`**, **`Later`**.
