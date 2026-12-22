# extra/sync-diff

The ops that turn one tree into another. Imports `record` and `extra/sync-ops`.

- **`diff(prev, next, plain)`**: a list of ops (see `extra/sync-ops`) which, applied to the
  plain data of `prev`, give that of `next`. `plain` is the `Plain` of who the ops are for
  (see `extra/sync-plain`): fields its level doesn't see give no ops.

What it does with each thing it finds:

- **The same object** in both is not gone into. After a message was delivered, the two roots
  share everything the handler didn't touch, so only what changed is walked.
- **Text** that changed is a `TextOp`, the one splice between the two. When there was text and
  nothing of it is left it is a `SetOp`: a new value, not an edit of the old one.
- **A component** with the same ref in both is compared field by field. With another ref, it is
  set whole.
- **A map**: a key that left is a `DeleteOp`, one that came a `SetOp`, the rest are gone into.
- **A list**: the items that are the same objects in both stay; of the rest, those that took
  each other's place are compared where they are, what left is a `RemoveOp` and what came an
  `InsertOp`. An item that moved is removed and inserted.
- **Anything else** that differs is a `SetOp`.

```js
import { diff } from "./extra/sync-diff.js";
import { Plain } from "./extra/sync-plain.js";

const next = update(list, (draft) => {
	draft.todos[0].title = "soy milk";
	draft.todos.push(app.make("Todo", { title: "eggs" }));
});
diff(list, next, new Plain()).map((op) => op.toData());
// [
//   { op: "text", path: ["todos", 0, "title"], index: 0, remove: 0, insert: "soy " },
//   { op: "insert", path: ["todos"], index: 1, values: [{ $: "Todo", title: "eggs", done: false }] },
// ]
```

Two trees of plain data are compared the same way, a component being an object with a `$`,
and the items of a list being the same when they hold the same.
Then the values the ops carry are already plain, and a fourth argument says so:

```js
diff(dataBefore, dataAfter, plain, (value) => structuredClone(value));
```

That is how a root is brought to what is kept elsewhere without making it all again (see
`link.applyPlain` in `extra/sync`).

A list's items are matched by a longest common subsequence, which takes time and space with
the product of what changed in the two lists; past a million cells the middle of the list is
removed and inserted whole.

## Its types

- **`ToPlain`**: the fourth argument, `(value, path) => PlainData`.
