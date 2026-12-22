# extra/host

The complete host: `host`'s `Host` under the same name, which reports what became of each
task and what else happened to whoever listens. Imports `component`, `deliver`, `host`,
`queue`, `task-group`, `tasks` and `extra/component`.

`host` runs tasks and says nothing of them: a task that isn't handled, or whose component is
gone, is skipped in silence, and one that throws is thrown out of the turn. Here each is a
record. `dist/tutuca.core.js` has `host`'s `Host`, and `dist/tutuca.full.js` has this one.

- **`host.listen(listener)`**: `listener(record)` gets every record as it happens, and what is
  given back stops it. A record is a `Transition` or a `HostEvent`; each has `n`, its place
  among what the host reported.
- **`Transition`**: what became of a task, one for each task the host is done with.
  - `seq` numbers the host's tasks in the order they were made, and `cause` is the `seq` of the
    task that made this one: null for what came from outside (`host.send`, `host.arrive`). An
    answer that comes later is caused by its ask.
  - `kind`: `"send"`, `"notify"`, `"reply"`, `"answer"`, `"ask"`, `"cancelAsk"`, `"settled"`,
    `"progress"`, `"hostNotify"`, `"hostReply"`, or `"apply"` for `host.apply`.
  - `name` and `args`: the message's, or the ask's; for an answer, `<ask>.<outcome>` and the
    value.
  - `from` (an `Address`, null for the host) and `to` (a `Path`, null when it had none).
  - `outcome`, below; `error`, what it threw; `group`, the id of the one it is in.
  - `task`, `before` and `after` (the root) are there and out of sight: not among its keys, so
    printing or comparing one doesn't walk a tree. `changed` says whether the root did.
- **`HostEvent`**: the rest, told apart by `type`.
  - `"settled"`: the queue is empty and something ran since it last was; `upTo` is the last
    task.
  - `"externalChange"`: the root was changed with no task (`host.change`, which is how
    `extra/sync` applies what comes from elsewhere); `before` and `after` are out of sight.
  - `"groupOpened"` (`group`, `timeout`) and `"groupSettled"` (`group`, `outcome`,
    `tasks`).
  - **`host.report(type, said)`** reports one of a page's own: a host knows nothing of targets,
    so `"rendered"` is the page's to say.
  - `"stopped"`: `host.stop()` was called.
- **`host.apply(path, messageName, args)`**: a pure message applied to the component at a
  path, now, from outside: no task and no queue, and what is shown is shown again. It is
  `extra/component`'s `apply`, so the message's contract and the invariants of what it gives
  are checked. It is reported as a transition of kind `"apply"`: `handled`, or `failed` with
  what it broke. With no one listening, what it broke is thrown. Once the host is stopped it
  does nothing, and reports nothing.
- **`host.query(path, queryName, ...args)`**: what a query of the component at a path gives, as
  it is now, checked as `extra/component`'s `query` is.
- `record.isProblem`: a transition that failed, a host event with an `error`. `String(record)`
  is a line of a log, and `JSON.stringify` gives plain data. A transition's leaves out its
  `args`, which needn't be plain data, and gives `from`, `to` and `error` as text.

| Outcome | What happened |
|---|---|
| `handled` | a handler ran |
| `passed` | a hop of a notification nobody handles there; it goes on up |
| `unhandled` | nobody handles it; for an ask, nobody answers it |
| `asked` | an ask, handed to whoever answers; its answer is a task of its own |
| `failed` | it threw; the root is as before |
| `stale` | it was for one component, which was removed, and another is where that was |
| `orphaned` | it was for one component, which was removed, and nothing is where that was |
| `lost` | there was nowhere to deliver it: no component where its path leads |
| `dropped` | its group was given up before it ran |

```js
import { Host } from "./extra/host.js";

const host = new Host(makeRoot(), { requestTurn: (run) => setTimeout(run, 0) });
host.listen((record) => console.log(String(record)));
host.afterTurn((root) => {
	target.render(root);
	host.report("rendered");
});

host.send(path, new Message("remove"));
// #1 send remove at .counters[1]: handled
// #2 notify removeCounter at ·: handled
// #3 hostNotify removeCounter: dropped
// settled (upTo: 3)
// rendered
```

## A task that throws

With someone listening, a task that throws is a `failed` transition and the queue goes on to
the next: nothing is thrown out of the turn. With no one listening the host does what `host`'s
does, and throws.

A message that broke its `Contract` (`extra/component`) throws like any other, so it is a
`failed` transition whose `error` is the `ContractError`. With a `Checks` attached
(`extra/checks`) it never throws: the handler ran and changed nothing, which is `handled`, and
what broke is an `Issue` there.

## How

Nothing in `host` knows of this. The host's queue is a `ReportingQueue`, a `TaskQueue` that
numbers each task as it is pushed and makes its `Transition` once it ran, or didn't. Its
registry of groups is a `ReportingTaskGroups`. Both are put in place of `host`'s as the host is
made.

It is an extra and not part of `host`: a host runs the same with no one told.

## Its types

- `Outcome` and `TaskKind` are the outcomes and the kinds; `OUTCOMES` lists the first.
- `HostRecord` is a `Transition` or a `HostEvent`, and `Listener` what `listen` takes.
- `TransitionSaid`: what a `Transition` is made from.
