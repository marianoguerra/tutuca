# extra/path-tree

The places a tree shows, as an outline. Imports `component`, `node`, `path` and `record`.

A static tree remembers where each piece came from: `Each`, `Render`, `RenderEach` and
`RenderItem` leave `PathNode`s holding path steps. Read back, they say what the tree shows and from
where: which components, which items, and which of them inside which.

- **`pathTree(tree, root)`**: the places `tree` shows of `root`, as a `PathTree`: the root, and
  under each place those shown from inside it. `tree` is what a target made of the root
  (`target.tree`).
- **`PathTree`**: `path` (a `Path` from the root), `value` (what is there), `component` (its
  spec's name, null for plain data) and `children`.
  - `all()` is itself and every place under it, the outer ones first.
  - `at(path)` is the place a path leads to, null when the tree doesn't show it.
  - `String(tree)` is the outline, a place a line.

```js
import { pathTree } from "./extra/path-tree.js";

target.render(host.root);
console.log(String(pathTree(target.tree, host.root)));
// · Board
//   .main Counter
//   .counters[0] Counter
//   .counters[1] Counter
//   .tags[0]
//   .panel Panel
//     .panel⟨main⟩ Counter
```

It is what is shown, not what is held: a component no view renders isn't there, and one
rendered twice is there twice. What is rendered from a provided value has the path it was
reached by (`ProvidedStep`), and its `value` is the thing where it really is.

Not here: which view each component is shown with (a tree doesn't keep it), the siblings left
out of a long list, and expanding a place that isn't shown.

## Its types

- `PathTree`'s `value` is `unknown`: a path read back from a tree leads to what the types
  can't follow.
