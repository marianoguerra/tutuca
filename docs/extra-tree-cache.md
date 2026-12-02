# extra/tree-cache

Trees kept from one render to the next. Imports `record` and `target`.

A target asks its `cache` for every component's tree (`target`'s `TreeCache`, which keeps
nothing). A component's tree depends on the component, the view and what it inherits, and on
nothing else, so a tree made once is the tree to give for as long as those three hold.

```js
import { IdentityCache } from "./extra/tree-cache.js";

target.cache = new IdentityCache();
```

After a change, only what changed and what holds it are made again. The trees of everything
else are the very objects they were, which is what lets a target leave alone what it shows of
them (on a page, [`extra/lowering`](extra-lowering.md)).

## What is kept

**`IdentityCache({ places = 4 })`** keeps the last tree of each component, in `kept`, a
`WeakMap` from its `RecordInfo` to its `KeptTree`s.

- **By what it is, not by which version.** An instance's `RecordInfo` is the same through
  every update, so a component has one kept tree per place, its last, however many states of it
  are still alive (an undo history). It goes when the component does.
- **A place** is a view under a view stack (`KeptTree.isAt`). The same component shown with two
  views, or under two stacks, has a tree for each, up to `places`; one more and the oldest goes.
- **It holds** (`KeptTree.holds`) when it is asked for the very instance it was made of, and
  every provided value its making read is still that value.

So a tab shown again, unchanged meanwhile, is not made again; a state from before (an undo)
shows what it showed, with what changed since made again.

`cache.hits` and `cache.misses` count the trees it had and the trees it made.

## What a tree read

A tree depends on the provided values read to make it, by its own view and by the views of the
components in it. Every read goes through `inherited.lookupProvided(name)`, so the cache hands
the view a **`TrackingInherited`**: an `Inherited` that notes each read in `reads`, a `Map`
from the name to the value read. Nothing provided under a name is noted too: the same reader
under a provider is another tree.

When a component's tree is done, made or kept, what it read joins what the tree around it read
(`TrackingInherited.noteReadsOf`), when it is the very value the one around inherits. A value the two
don't share was provided in between, by the outer component or by one it holds, and follows
from the outer instance: a change to it is a change to that instance.

That rule errs one way. A component that provides the very value that is provided above it has
its readers taken to read the one above: when that one changes, its tree is made again for
nothing. Never the other way: a kept tree is never given where it would be wrong.

A value is the same when it is `===`: a provided list that was rebuilt, equal or not, is
another.

## Checked

[`extra/check-cache`](extra-check-cache.md) makes every render's tree again with nothing kept,
and compares. The tests of this module show each root on a target that keeps trees and on one
that doesn't.

## What it saves

`scripts/bench/cache.js` times five shapes of app, keeping nothing, trees, and trees and
vnodes. `scripts/bench/cache.html?items=2000&updates=40` runs it in a browser, on its
real DOM (serve the repository first: `just serve`), and `npm run bench` on jsdom.

In Chrome 158, 2000 items, mean of 40 updates, in ms: an update and, in brackets, the making of
its tree:

| shape | nothing kept | trees | trees and vnodes |
| --- | --- | --- | --- |
| list, one item edited | 21.7 (3.0) | 16.3 (1.2), 1.3x | 8.6 (1.1), 2.5x |
| tree of 2047, one leaf edited | 16.0 (2.6) | 11.0 (0.05), 1.5x | 0.12 (0.02), 139x |
| list reading a provided value, one item edited | 21.6 (3.4) | 18.1 (2.4), 1.2x | 9.3 (2.5), 2.3x |
| two tabs, switched every update | 23.9 (3.7) | 19.0 (0.12), 1.3x | 16.7 (0.13), 1.4x |
| worst case: every item reads a provided value that changes | 24.1 (3.8) | 23.2 (4.9), 1.0x | 34.6 (7.2), 0.7x |

At 500 items:

| shape | nothing kept | trees | trees and vnodes |
| --- | --- | --- | --- |
| list, one item edited | 5.2 (0.59) | 3.5 (0.22), 1.5x | 1.7 (0.37), 3.0x |
| tree of 511, one leaf edited | 3.9 (0.80) | 2.5 (0.04), 1.6x | 0.09 (0.02), 45x |
| list reading a provided value, one item edited | 5.1 (0.83) | 3.9 (0.53), 1.3x | 1.8 (0.62), 2.8x |
| two tabs, switched every update | 4.8 (0.96) | 4.9 (0.05), 1.0x | 3.4 (0.04), 1.4x |
| worst case: every item reads a provided value that changes | 5.0 (0.83) | 5.1 (1.1), 1.0x | 7.0 (2.0), 0.7x |

A browser's clock moves in steps of 0.1 ms: the times under a millisecond say how small, not
how much, and the tree's gain went from 56 to 154 times between runs.

What they say:

- **Making trees is a small part of an update**, about a seventh. Keeping trees alone gains
  little: it is what lets the vnodes be kept.
- **A deep tree, trees and vnodes kept, is updated in the time of its changed path**: around a
  hundred times faster at 2047 components, and more the larger it is.
- **A long list is updated two to three times faster.** Its own component changed, so its
  view is evaluated, and every item gets a new `PathNode`, a new fragment and two comments
  compared: that is what is left, for every item, whatever is kept.
- **The worst case costs up to half more** than keeping nothing (35 ms against 24): every tree
  is made again and noted, and every vnode kept, for nothing. The cache doesn't stop keeping
  a place that never holds.
- A tab shown again is a tree kept, but its DOM was removed and is built again: that is most
  of the time of a switch.

Before `target/vdom` found the children of a long list without looking through it (`pair`), the
two lists took 72 ms keeping nothing and 60 keeping both: the cache had little to gain there
until that was gone.

## Its types

- **`Reads`**: the provided values read, by name.
