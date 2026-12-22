# extra/checks

A tree checked against what its components say of themselves, alone or as a host runs.
Imports `component`, `path`, `record`, `schema` and `extra/component`.

- **`findInvalid(root, prev, { fields, invariants })`**: what doesn't hold in a tree, as
  `Issue`s:
  - a field whose value isn't valid for its type (`"invalid"`),
  - a field the spec doesn't have (`"undeclared"`),
  - an invariant (`"invariant:<name>"`), of `extra/component`'s specs.

  What is the very same object in `prev` is skipped: after a change, only what it changed is
  looked at. `fields: false` or `invariants: false` leaves that kind out. The issues come in
  the order of the tree: of a component, the fields it doesn't have first, then its fields one
  by one, each followed by what that field holds, and its invariants last, after everything
  it holds.
- **`findForeignWrites(prev, next, path, applied)`**: the fields of other components a handler
  changed (`"foreign-write"`), where `path` is the component it handled for and `applied` the
  ids of the components a pure message was applied to meanwhile. A component's fields are its
  own handlers' to change. Whoever holds it changes it by applying a message to it (`apply`),
  or by putting another component where it is, which is a change of the holder's own field.
  - One that is the same, by id, and changed with nothing applied to it was written.
  - One that was already in `prev` as it is now, put back (an undo), was put, not written.
- **`Issue`**: `path` (a `Path` to the component), `component` (its spec's name), `field` (null
  when it is about the whole component), `reason`, and `error`, the `ContractError` when a
  message caused it. A reason of `"expects"` is a message whose sender expected another type
  of args than its receiver says it takes: its args were valid for both, so it ran, and the
  two sides don't agree (`error` says the two types).
- **`Checks(host, { on: { issue } })`**: a host checked as it runs. `on.issue(issue)` gets each:
  - **the root it starts with**, when the `Checks` is made;
  - **fields**, at each change of the root (`host.state.before`);
  - **invariants**, at the end of each turn (`host.afterTurn`): a message may leave one broken
    for the messages it caused to mend, and what is mended within the turn is never an issue;
  - **a delivered message that broke its `Contract`** (`watch`'s `broken`): with a `Checks` it isn't
    thrown, it isn't run, and it is an issue whose `reason` is the error's code.
  - **foreign writes**, at each change a handler made (`watch`'s `handled`): a handler
    of one of `extra/component`'s kinds, or `extra/host`'s `apply` at a path. What a plain
    `MessageHandler` changes isn't looked at: nothing says what it may do.

  `checks.detach()` stops all of it.

```js
import { Checks, findInvalid } from "./extra/checks.js";

const host = new Host(makeRoot());
const checks = new Checks(host, { on: { issue: (issue) => console.warn(String(issue)) } });
// Counter at .counters[1]: args
// Counter at .main count: invalid
// Counter at .main count: foreign-write
// Counter at .main: invariant:small

findInvalid(host.root); // everything that doesn't hold now
```

A field that holds a component is valid for any component of its spec: what is wrong inside
that component is an issue of its own, at its own path.

Nothing is refused: an issue is told, and the change stands. Only a message that broke its
contract doesn't happen, and that is the `Contract`'s doing.

It is an extra and not part of `host`: a host runs the same with no one looking.

## Its types

- `Checking`: which kinds `findInvalid` looks for. `ChecksOptions`: the second argument of
  `Checks`.
