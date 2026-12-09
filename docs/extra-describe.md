# extra/describe

What a spec says, read in one place. Imports `extra/schema`.

A spec says a lot of itself: what it holds, the messages it takes and those it notifies with,
its queries, what it needs from others, what always holds of it. `describe(spec)` gives all of
it as data, with no state, to whoever shows a component, checks one against another or makes
values for it. It is what `extra/interface` compares and what `extra/moves` makes messages from.

- **`describe(spec)`** gives:

  | Key | Is |
  |---|---|
  | `name` | the spec's |
  | `annotations` | what is said about it: `title`, `description`, `examples` |
  | `model` | the type of each field, by name: each with its own checks and annotations |
  | `messages` | each `{ name, pure, replace, args, emits }`: which can be applied, which put another component in its place, the type of its args, what it may send |
  | `notifies`, `notifyTypes` | every name it says it notifies with and every one its handlers (of messages and of answers) say they may; the type of the args of each it says |
  | `queries` | each `{ name, args, returns }` |
  | `uses` | each `{ key, kind, name, optional, ... }`: `kind` is `"message"` (with `shape`), `"ask"` (with `args`, `success`, `error`), `"component"` (with `implements`) or `"provided"` (with `type`) |
  | `invariants` | their names |
  | `implements` | what it says it implements |
  | `fingerprint` | `fingerprintOf(spec)` |

  A type nobody said is null (`args`, `emits`, `returns`); a list nobody said anything for is
  empty, and so is `annotations`. It takes `component`'s spec too, which says less: no types, no
  uses, no invariants.
- **`fingerprintOf(spec)`**: short text that is the same for two specs that hold and take the
  same: the same name, the same type for each field and for the args of each message, by
  their signatures (`extra/schema`'s `signatureOf`). What a spec does with them isn't part of
  it, nor what is said about it (a default, a description). A component's identity across two
  versions of an app is otherwise its name alone: kept beside stored data, the fingerprint says
  whether it was written by a component of this shape or has to be made to fit.

```js
import { describe, fingerprintOf } from "./extra/describe.js";

const said = describe(jarSpec);
said.messages.map((message) => message.name); // ["Took", "Baked"]
said.model.cookies.annotations.description; // "How many are left"
said.uses.filter((use) => use.kind === "ask"); // [{ key: "save", name: "jar/Save", ... }]
fingerprintOf(jarSpec); // "5f0c2a91"
```

It is an extra: no module needs a spec said as data.

## Its types

- `Described`: what `describe` gives. `MessageSaid`, `QuerySaid` and `UseSaid` are its parts;
  `UseSaid` is told by its `kind`, and is what each `Use` says of itself (`use.said(key)`,
  `extra/uses`).
- `Describable`: what it reads of a spec that may be the complete one or `component`'s.
