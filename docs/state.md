# state

One value that changes over time, and those who want to know when it does. Imports nothing.

- `new State(value)`
- `state.get()`
- `state.set(newValue)`: makes it the value and tells the subscribers, unless it is the value
  already.
- `state.update(change)`: the value becomes `change(value)`.
- `state.subscribe(callback)`: `callback(newValue, oldValue)` after each change. Returns a
  function that stops the calls.
- `state.before(callback)`: `callback(newValue, oldValue)` ahead of each change, while the value
  is still the old one. If it throws there is no change: the value stays, no subscriber is told,
  and whoever called `set` or `update` gets what was thrown. Returns a function that stops the
  calls.

Setting the value it already has (`Object.is`) is not a change: nobody is told.

```js
import { State } from "./state.js";

const state = new State({ count: 0 });
const stop = state.subscribe((now, before) => console.log(before.count, "->", now.count));

state.update((value) => ({ count: value.count + 1 })); // logs 0 -> 1
state.update((value) => value); // nothing: no change
stop();
state.set({ count: 9 }); // nothing: nobody is listening
```

## Where it is used later

The whole component tree is the value of one `State`. Delivering a message is one `update`: the
tree before goes in, the tree after comes out, and an instance that didn't change is the same
object in both. Whoever wants to know of every change subscribes:

```js
host.state.subscribe((root) => save(root));
```

Whoever has to be able to refuse a change, because it couldn't write it down, says so `before`:
thrown there while a message is delivered, it fails the task as a handler that throws does, and
the root is the one before. See `extra/sync`.

A handler that changes nothing gives back the very same root, so nobody is told. (Showing the
tree doesn't subscribe here: it waits for the end of a turn, when several changes have been
made. See `host`.)
