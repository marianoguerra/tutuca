# deliver

A message, delivered at a path: the one way a component tree becomes another. Imports
`component`, `path` and `record`.

```js
deliverMessage(root, path, message, context); // -> Delivery { root, handled }
```

1. `path.getIn(root)` finds the component.
2. Its spec's `handlerFor(message.name)` finds the handler.
3. The handler handles it: a function changes an immer draft of that component, inside a draft
   of the root, or returns the component that is put in its place.

The root that comes out is a new object down to the component that changed, and shares
everything else with the root that went in. When no handler ran (nothing at the path, not a
component, or no handler for the message), `handled` is false and the root is the same one. A
handler that changes nothing is handled, and also gives back the same root.

`context` is handed to the handler as it is; `deliverMessage` doesn't look at it.

```js
import { Message } from "./message.js";
import { IndexStep, Path } from "./path.js";
import { deliverMessage } from "./deliver.js";

// counterListSpec and counterSpec as in component.md
const before = counterListSpec.make({ counters: [counterSpec.make(), counterSpec.make()] });
const second = new Path([new IndexStep("counters", 1)]);

const { root: after } = deliverMessage(before, second, new Message("add", { amount: 3 }), null);

after.counters[1].count; // 3
before.counters[1].count; // 0
after.counters[0] === before.counters[0]; // true: untouched, shared
```

`deliverAnswer(root, path, answer, context)` is the same for the `Answer` to an
ask: the handler is the one the component's `answers` has for that ask coming out that way, and
it gets the answer's `value` where a message's handler gets `args`.

Both are one function, `handleWith(root, path, handlerIn, what, context)`: it finds the
component the path leads to and has the handler `handlerIn(spec)` finds in its spec handle
`what`. When no component is there, or it has no handler for it, nothing is delivered.

`Delivery(root, handled)` is what a delivery gave: the root after it, and whether a handler
ran.

`Address(path, id)`: where a component was and which one it was. `Address.of(root, path)` is
the address of the component at `path` in `root`, or null when none is there.
`address.leadsTo(root)` says whether the path still leads, in `root`, to the instance with that
id. A path alone says where; between being written down and being used, what is there may have
been removed, or another component may have moved into its place. `address.find(root)` is the
path to that instance in `root`: the one it had, or, when that no longer leads to it, the one it
has now (an item whose list lost, got or sorted others, or that went to another list), found by
its id through the fields of components and the lists, maps and plain data in them. It is looked
for around where it was first: in the same list or map, then in what holds that, and so on up to
the root. Null when it is no longer in the root, which takes looking through all of it. What was
found is remembered for each root, so asking again of the same one doesn't look again. `tasks` remembers senders and askers by address: a reply or an answer
follows whom it is for, and is dropped only when that one is gone.

`componentPathAt(root, path)` is the path of the component a place belongs to: the place itself
when a component is there, or else the nearest one above. A view's `Each` over plain data leaves
steps that lead to an item of data, and what happens on that item is for the component holding
it.

This is a function from a tree to a tree. Who calls it, when, and what the handler may ask for
through the context is `tasks` and `host`.
