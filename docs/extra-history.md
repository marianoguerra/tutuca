# extra/history

Going back and forth through what a root was. Imports `extra/sync`.

A **`HistoryEngine`** is an engine (`extra/sync`): attached to a `Sync`, it is told of every
change of the root, and keeps each new root in a **`Timeline`**. Going back is applying a root
it kept as a change from elsewhere, so it isn't recorded again, and every other engine is told
of it as of any change: the storage keeps the root gone back to, peers get it.

```js
import { HistoryEngine } from "./extra/history.js";

const history = new HistoryEngine({ onChange: (timeline) => showBar(timeline) });
new Sync(host, { scope: app }).attach(history, new StorageEngine(localStorage, "app"));

history.back(); // the root before
history.forward();
history.goto(3);
```

Its level is `"none"`: it keeps the whole root, every field, and going back brings all of it
back. It keeps roots as they are, not their plain data, which costs what immer keeps of each.

## HistoryEngine

**`HistoryEngine({ max = 1000, clock, onChange, label })`**

- `attach(link)`: the timeline starts with the root as it is then, its `"initial"` entry.
  Attached again after the root changed, it has an `"external"` entry for the root there is.
- Each change is an entry: `"change"` for one made here (its `label` is `label(change)`), and
  `"external"` for one that came from another engine (its label is that engine's name).
- `history.back()`, `forward()`, `toStart()`, `toEnd()`, `goto(index)`: the move, shown. Each
  gives the entry it led to, or null when detached.
- A change made after going back drops the entries after the one shown: it starts a branch.
- `clock()` is what each entry's `at` is (`Date.now()` unless given). `onChange(timeline)` is
  called after each change and each move.

## Timeline

**`Timeline({ max = 1000 })`**: `entries`, each an **`Entry`** (`root`, `at`, `origin`,
`label`), and `cursor`, the index of the one shown. `size`, `current`, `atStart`, `atEnd`;
`begin(entry)`, `record(entry)`; `goto`, `back`, `forward`, `toStart`, `toEnd`, which stay
within it.

Past `max`, recording drops the left one of the two entries closest in time (of pairs as
close, the latest), sparing the first and the one shown: a burst of changes thins out and the
rest keeps its spread.

## What it doesn't do

- **Tasks waiting** when it travels still run on the root it travelled to. Clearing them is the
  host's, not the timeline's.
- **One entry per message**, the replies that came later for it folded in: an
  engine is told of roots, not of the tasks that made them. `label(change)` can say more.

A bar to go back and forth with is a page's to make.

## Its types

- **`Origin`**, **`HistoryOptions`**.
