# extra/seeded

What a host is given to read the world with, the same every time. Imports nothing.

A handler reads the time, an id and a number through its context, and the host was given
them. **`Seeded({ seed, start })`** is a set to give in a test:

- `now()` is `start`, and moves only when told to: `advance(milliseconds)`.
- `uuid()` counts up, shaped as a uuid is: `00000000-0000-4000-8000-000000000001`, `...2`.
- `random()` follows from the seed: the same seed, the same numbers, from 0 up to 1.
- `given` is what a `Host` takes of it.

```js
import { Seeded } from "./extra/seeded.js";

const seeded = new Seeded({ seed: 7 });
const host = new Host(makeRoot(), { ...seeded.given });

host.send(path, new Message("addTodo", { title: "write" }));
host.turn();
host.root.todos[0].id; // "00000000-0000-4000-8000-000000000001", every run
seeded.advance(60_000); // a minute later
```

It is an extra and not part of `host`: a host only asks to be given three functions.

## Its types

`Seeded`'s `given` is the three of `host`'s `HostOptions`.
