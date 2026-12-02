# extra/sync-ops

Changes to plain data, each at a path, and what applies them. Imports nothing.

An **op** is one change: where (`path`, the keys and indexes from the root down) and what. It
is how a change of the root is told to whoever keeps a copy of it elsewhere (see `extra/sync`).

- **`SetOp(path, value)`**: the value at the path becomes `value`. At `[]` it is the root. In a
  map the key may be new; in a list the index has to be there.
- **`DeleteOp(path)`**: the key of a map goes.
- **`InsertOp(path, index, values)`**: the values go into the list at the path, from `index`.
- **`RemoveOp(path, index, count)`**: `count` items leave the list at the path, from `index`.
- **`TextOp(path, index, remove, insert)`**: the text at the path loses `remove` characters at
  `index` and gets `insert` there. `op.spliced(text)` is a text with that done, and
  `op.fitsText(text)` why it can't be (null when it can), for whoever keeps the text otherwise
  than as a string in the tree (`extra/sync-automerge`).

Every op has:

- `op.fits(root)`: why it can't be applied to `root`, as text, or null when it can. A path is
  followed through own keys only: `constructor`, `length` and the like lead nowhere.
- `op.apply(root, adopt)`: applies it, in place, and returns the root (the new one, for a set
  at `[]`). `adopt(value, path, root)` gives what is stored for a value the op brings.
- `op.toData()`, and **`opFromData(data)`**: the op as data, to send, and back.
  `{ op: "set" | "delete" | "insert" | "remove" | "text", path, ... }` with the names above.
  What isn't an op is an `OpConflictError`.

And:

- **`applyOps(root, ops, adopt)`**: applies them in order and returns the root. An op that
  doesn't fit throws an **`OpConflictError`**, with the ops before it applied: whoever wants all
  or none gives a copy. Without an `adopt`, a value is stored as a copy of itself
  (`structuredClone`), so the op and the root share nothing.
- **`textSplice(a, b)`**: `{ index, remove, insert }`, the one splice that turns the text `a`
  into `b`: what they start and end with alike stays. It never cuts a surrogate pair in two.
- **`valueAt(root, path)`**: what is at a path, undefined where there is nothing.
- **`isObject(value)`**: whether it holds its values by key: an object that isn't a list.
- **`setOwn(object, key, value)`**: `object[key] = value`, also when the key is `__proto__`: a
  map's key is data.

```js
import { applyOps, InsertOp, SetOp, TextOp } from "./extra/sync-ops.js";

const root = { title: "milk", tags: ["a"] };
applyOps(root, [
	new TextOp(["title"], 0, 0, "soy "),
	new InsertOp(["tags"], 1, ["b"]),
	new SetOp(["tags", 0], "A"),
]);
root; // { title: "soy milk", tags: ["A", "b"] }

applyOps(root, [new SetOp(["tags", 5], "z")]); // OpConflictError: set at tags/5: index 5 is out of range
```

An op knows nothing of components: the same op applies to plain data, where a component is an
object with its fields, and to a draft of the tree, where it is the component. `adopt` is the
difference (see `Plain.applyTo` in `extra/sync-plain`).

## Its types

- **`PlainData`**: what can be written down: null, text, numbers, booleans, and lists and maps
  of them.
- **`OpPath`**, **`PathKey`**: a path, and one key or index of it.
- **`OpData`**: an op as data.
- **`Adopt`**: what `apply` and `applyOps` take.
