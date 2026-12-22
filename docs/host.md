# host

What the root component is in. Imports `state`, `queue`, `task-group`, `tasks` and `deliver`.

A `Host` holds the root as it is now (`host.state`) and the tasks waiting to change it
(`host.queue`), and decides when they run. It knows nothing of views or of where the tree is
shown.

```js
new Host(root, { on, requestTurn, clock, budget, wait, session, now, uuid, random });
```

## Messages in

- **`host.send(path, message)`**: a message to deliver when its turn comes. `path` is exact.
- **`host.send(path, message, { settled, progress, timeout })`**: the same, watched: the message
  and all it causes are a group (see `task-group`, and `tasks` for what a component gets), and
  the call returns its id. `settled(report)` is called when it is done, `progress(report)` each
  time a task of it ran, and past `timeout` milliseconds it is given up. Without any of the
  three, `send` returns null.
- **`host.cancelGroup(id)`**: gives up the group of that id, a component's or the host's; returns
  whether there was one. Its `settled` comes once the tasks of it that waited had their turn.
- **`host.arrive(path, message)`**: a message to deliver now, on the root as it is, ahead of
  everything waiting, and then all it caused. This is what an event becomes: an input's value
  has to be settled before the browser goes on, and the next event has to find what this one
  caused done, not waiting behind it. Whoever listens `afterTurn` is told at once, once all of
  it ran. What waited before it still waits. The path is where the event happened, which may be an item of plain data
  inside a component; the message goes to that component (`componentPathAt`).

## A change from outside

- **`host.change(change)`**: the root becomes `change(root)`, now, with no message and no task:
  what whoever keeps the root the same as one elsewhere does with what comes from there. Whoever
  listens `afterTurn` is told at once, unless a turn is going on, whose end tells them. A
  stopped host takes no change.

Tasks that waited keep the paths they had: what a change like this moved or removed, they may
no longer find.

## The host as the root's parent

`on` is `{ messageName: (args) => void }`: what the host itself does with a message, for the
things that are outside the tree (the page title, a log, a server).

- A **notification** that no component stopped reaches the host as its last hop.
- A **reply** to a message the host sent comes to the host.

`host.receive(message)` runs the handler and says whether there was one.

## Turns

Tasks run one at a time: each, then all it caused (`queue`), then the next from outside. A
turn is some of them run together, with something done once at the end.

- **`host.step()`**: runs one waiting task; returns whether there was one.
- **`host.turn()`**: runs waiting tasks, at least one, until none waits or `budget` milliseconds
  went by on `clock()`. The budget is looked at only once all a task caused ran: a turn never
  ends, and nothing is shown, halfway through what a task caused. Then calls the `afterTurn` callbacks once, and asks for another turn if
  tasks are left.
- **A task that throws** is thrown out of `turn()` or `arrive`, and ends it. The `afterTurn`
  callbacks are still called, and another turn is asked for if tasks are waiting: what the
  others did is shown, and what waits still runs.
- **`host.afterTurn(callback)`**: `callback(root)` after each turn, and after each `arrive`.
  Returns a function that stops the calls.
- **`host.push(task)`**: makes a task wait, and asks for a turn unless one is asked for already.

Time comes from outside:

- **`requestTurn(run)`** is how "later" happens: it must call `run` once, some time after. In a
  page, `(run) => setTimeout(run, 0)`. Without one, nothing runs by itself, and whoever has the
  host calls `turn()` or `step()`: that is how the tests are written.
- **`clock()`** is the time in milliseconds, `performance.now` unless given.
- **`budget`** is how long a turn may go on. Without one a turn runs everything waiting.
- **`wait(milliseconds, callback)`** is how an ask's time limit passes: it calls `callback` once,
  that many milliseconds from now, and returns a function that stops it from being called. In a
  page, `setTimeout` and `clearTimeout`. Without one, an ask with a time limit is an error.

- **`session`** is what tells the ids of this host's groups from those of any other: an id
  from `uuid()` unless given, so a host given its own `uuid` gives the same ids every run. An id kept in a state that outlives the host names nothing in the next.

- **`now()`**, **`uuid()`** and **`random()`** are what a handler reads of the world through
  its context (`context.now()`, `context.uuid()`, `context.random()`): the time, an id nobody
  else has, a number from 0 to 1. `Date.now`, `crypto.randomUUID` and `Math.random` unless
  given; a test gives its own (`extra/seeded`), and then what its handlers read is the same
  every run.

**`host.stop()`** is the end of it: the tasks waiting are given up, the watched groups and
the asks waiting are cancelled, so whoever answers one is told (its signal is aborted), and
from then on nothing is taken (`send` gives null, watched or not, `push` false, and `change`
does nothing) and nothing runs. The root stays as it is. A page that showed it stops listening too: `target.detach()`.

`host.asks` is the `Set` of the asks waiting for their answer (`PendingAsk`s): what
`cancelAsk` looks in. `host.groups` is the `TaskGroups` of the watched groups still open: what
`cancel` looks in.

Waiting for a message and all it causes, from outside:

```js
const report = await new Promise((settled) => host.send(path, message, { settled }));
```

However the tasks are split into turns, they run in the same order, so the root at the end is
the same. A budget of 0 is one task from outside per turn, with all it caused; 16 gives the page a chance to paint between turns.
What changes is how many times `afterTurn` is called, which is how many times the tree is shown.

## Example

```js
import { Message } from "./message.js";
import { IndexStep, Path } from "./path.js";
import { Host } from "./host.js";

// A list of counters: "remove" on a counter notifies "removeCounter", which the list handles.
const host = new Host(counterListSpec.make({ counters: [counterSpec.make(), counterSpec.make()] }), {
	on: { removeCounter: () => console.log("one fewer") },
});
host.afterTurn((root) => console.log(root.counters.map((counter) => counter.count)));

const first = new Path([new IndexStep("counters", 0)]);

host.send(first, new Message("inc")); // waits
host.arrive(first, new Message("remove")); // runs now, with the notification's hops: logs [0]
host.turn(); // the inc, at index 0: the counter that was second. Logs [1]
```

If the list's handler doesn't call `context.stopNotification()`, the notification goes on to the
host and "one fewer" is logged during the `arrive`, before it logs.

Everything about messages is tested here with no view and no target: `host.test.js` and
`routes.test.js`.

## Its types

- **`HostHandlers`**: what the host does with the messages it gets, by name: the type of `on`.
  Each handler says the args it takes.
- **`HostOptions`**: the constructor's second argument.
- **`HostWatchOptions`**: the third argument of `host.send`. **`HostWatcher`**: the `Watcher`
  that calls them.
- **`Host<R>`**: `R` is the root. `host.root` and the `afterTurn` callbacks are typed by it.
- `host.send(path, message)`: when the path says where it leads (its steps written out) and a
  component whose spec says its messages is there, the message is one of those.
