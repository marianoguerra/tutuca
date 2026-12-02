# porcelain/path

Paths and abstract paths written short. Imports `path`.

- **`path(...steps)`**: a `Path`. **`abstractPath(...steps)`**: an `AbstractPath`. In both, a string is
  the step to the field of that name.
- **`index(field, at)`**, **`key(field, at)`**: an `IndexStep`, a `KeyStep`.
- **`selectedItem(field, keyField)`**: a `SelectedItemStep`, the item of a collection that
  another field names now. It is an abstract path's: a path is concrete.

```js
import { index, path, selectedItem, abstractPath } from "./porcelain/path.js";

path("cart", index("lines", 2));
// new Path([new FieldStep("cart"), new IndexStep("lines", 2)])
abstractPath(selectedItem("tabs", "current"));
// new AbstractPath([new SelectedItemStep("tabs", "current")])

host.send(path(index("counters", 0)), message("inc"));
context.sendAt(abstractPath("cart"), message("clear"));
```

It is porcelain and not part of `path`: it adds no step.

## Its types

`path` and `abstractPath` keep their steps one by one, a name as the `FieldStep` of that name
(`ToSteps<Ss>`), so `path("cart").getIn(root)` has the type of what it leads to.
