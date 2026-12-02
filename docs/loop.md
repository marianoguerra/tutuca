# loop

How a collection is gone over: which items, in which order, each with what. Imports nothing.

**`Loop({ of, prepare, iter, filter, identity, enrich })`** is what a view needs to know to go over a
collection of the component: which items are shown, in which order, what each is known by,
and what else each item's view needs. It is about showing, so it is a section of its own and
not a method of the record. Each hook is a function of the component, and each is optional:

| Hook | Called | Gives |
|---|---|---|
| `prepare(component, collection)` | once, before the walk | what the other hooks share, as `prepared` (null without it) |
| `iter(component, collection, prepared)` | once | the entries shown, in order, as `[key, item]`; the keys are where the items really are. Without it, every entry `filter` lets through, in order |
| `filter(component, item, key, prepared)` | per item, only without an `iter` | whether it is shown |
| `identity(component, item, key, prepared)` | per item shown | what it is known by while the list changes: the identity of its `PathNode`. Null without it |
| `enrich(component, item, key, prepared)` | per item shown | the locals its view gets besides `value` and `key`, as an object |

`loop.entries(component, collection)` gives the items shown, each `{ key, value, locals,
identity }`: where it is (`key`), the item (`value`), what its view gets (`locals`, with
`value` and `key`) and what it is known by (`identity`). The collection is a list or a map,
taken as entries `[key, item]`: a list's keys are its indexes. `Each` and `RenderEach` take a
loop by name and go through it.

A loop that says nothing gives every entry, in order, each with `value` and `key` as its locals
and no identity: it is what `view` goes over a collection with when no loop is named.

`of` is what the loop goes over, for a view that names the loop alone: a field's name, or
another source of a collection. It is null for a loop given its collection by whoever calls
`entries`. Nothing here reads it: `view`'s `LoopOf` does.

```js
import { Loop } from "./loop.js";

const big = new Loop({
	of: "counters",
	filter: (list, counter) => counter.count >= list.minimum,
	identity: (_list, counter) => counter.id,
	enrich: (list, counter) => ({ over: counter.count - list.minimum }),
});

const list = { minimum: 5, counters: [{ id: "a", count: 7 }, { id: "b", count: 2 }] };
big.entries(list, list.counters);
// -> [{ key: 0, value: { id: "a", count: 7 }, locals: { over: 2, value: ..., key: 0 }, identity: "a" }]
```

The first argument is called the component because that is what it is once a spec holds the
loop (`component`'s `loops`), but nothing here asks it to be one: the example's is a plain
object.

## Its types

- `Collection<T>` and `CollectionKey`: a list or a map (a plain object), and where an item is in
  one: its index, or its key.
- `LoopSource<C>`: what a loop may be of: a field of the component, by name, or another source
  of a collection (`provide`'s `Provided`).
- `LoopHooks<C, T, K, S>`: the hooks of a `Loop`, and what it is of. `C` is the component, `T` an
  item of the collection, `K` where an item is (a number in a list, a string in a map) and `S`
  what `prepare` gives, null without one.
- `LoopEntry<T, K>`: an item a loop shows, `{ key, value, locals, identity }`.
- `Loop<C, T, K, S>` takes the same four. The component is read from where the loop is written
  (a spec's `loops`). The item and its key are said by the hooks:
  `filter: (list, todo: Todo, index: number) => …`.
