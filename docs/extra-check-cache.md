# extra/check-cache

A cache that checks another. Imports `target`.

A cache that gives a tree it kept is right only if making the tree again would give the same.
**`CheckCache(inner)`** does both and compares:

```js
import { CheckCache } from "./extra/check-cache.js";
import { IdentityCache } from "./extra/tree-cache.js";

target.cache = new CheckCache(new IdentityCache());
```

- Each tree asked of it from outside (the root's, at a render) is asked of `inner`, with every
  tree inside it.
- Then it is made again with nothing kept, and the two must be the same, or it throws: `A kept
  tree differs from the tree made again, at tree.children.0.children.1.value`, the keys that
  lead from the tree to the first difference.
- `cache.checked` counts the trees it checked.

It costs a second evaluation of everything at every render: for tests and for looking for a
fault, not for a page in use. A view's functions (`Call`, a loop's hooks) run twice.

**`differenceOf(a, b, where = "")`** is where two values differ, or null. The same is the very
same value, two lists of the same, or two objects of one class with the same under every key:
nodes, steps and messages are all that. Two functions are the same only when they are one.

Only what comes out is compared, not what each component read.
