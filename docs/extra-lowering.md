# extra/lowering

Vnodes kept, so that a page is left alone where its tree is the one before. Imports
`target/dom`.

A DOM target turns its tree into vnodes with its `lowering` (`target/dom`'s `Lowering`, which
makes new ones each time). **`MemoLowering`** keeps the vnode of each tree node it lowered, in
a `WeakMap`, for as long as the node lives:

```js
import { MemoLowering } from "./extra/lowering.js";
import { IdentityCache } from "./extra/tree-cache.js";

target.cache = new IdentityCache();
target.lowering = new MemoLowering();
```

- The same tree node gives the same vnode, and what is inside it is not gone into.
- `target/vdom`'s `morph` leaves alone a vnode that is the very one it had: its DOM is not
  compared, and not written.
- `bindElements` passes over a DOM element that stands for the tree element it stood for.

So with trees kept ([`extra/tree-cache`](extra-tree-cache.md)), an update lowers, morphs and
binds what changed and what holds it, and nothing else. Alone it does nothing: without a cache
every render's tree is new, and no node is ever seen twice.

A vnode holds no DOM, so one may stand in two places: a component shown twice (by its holder
and from a provided value) is one tree, one vnode, and two sets of DOM nodes.

Two things follow from not going into what didn't change, both already true of a root shown
twice (`target.render` of the root that is showing does nothing):

- What the user typed in an input whose component didn't change stays, where a page that keeps
  nothing would write the state's `value` back at every display.
- A `focused` element in a tree that didn't change is not given the focus again.

The numbers, measured in a browser, are in [`extra/tree-cache`](extra-tree-cache.md).

It is the page's way of using a kept tree; each target has to have its own. The terminal
target has none yet: it lays out and paints everything at each display.
