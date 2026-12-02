# extra/pbt

Properties of components, tried on many values. The values, the instances and the messages are
made from what the components say they take: their fields' types, their invariants, and the
type of the args of each of their messages (`messages`, as `describe` reads it). They run on a
`Driver` (`extra/driver`), so a task that fails and a state that isn't valid are found the same
way a test finds them. Imports `message`, `path`, `record`, `extra/component`,
`extra/describe`, `extra/driver` and `extra/sync-plain`.

**fast-check is given**, as `fc`: nothing in Tutuca imports it.

```js
import fc from "fast-check";
import { Arbitraries } from "./extra/pbt.js";

const A = new Arbitraries({ fc, scope: app });
fc.assert(A.neverBreaks(A.instance(listSpec)));
fc.assert(A.isDeterministic(A.instance(listSpec)));
```

## Arbitraries

**`Arbitraries({ fc, scope, maxDepth = 2, maxLength = 3, textLength = 8, numberRange = 1000, messageArgs = {} })`**

- **`A.value(type)`**: the values `type` is valid for. A type is made by its `kind`, so one of
  `schema` and one of `extra/schema` are made alike, and as its checks say (a string's lengths
  and pattern, a number's bounds and `Int`, a `LiteralsType`'s values, a `NullOrType`'s null), a
  component type as an instance of its spec. What a `Filter` or a check of one's own says is
  met by filtering. A field of an interface (`Implements`) holds an instance of a spec of
  `scope` that implements it; with none, it throws.
- **`A.instance(spec)`**: instances of `spec` made in `scope`, from valid values of each field,
  whose invariants hold. Past `maxDepth`, a list or a map is as short as it may be and a
  component is made with its defaults, so that what holds itself ends.
- **`A.messages(spec)`**: the messages of `spec` that can be made, as `[name, args]`: those
  whose spec says the type of its args (`messages`), and those `messageArgs` gives, as
  `{ Todo: { rename: fc.record({ title: fc.string() }) } }`.
- **`A.command(specs)`**, **`A.commands({ specs, maxCommands = 20 })`**: one `MessageCommand`,
  or a list of them, to components of `specs` (all of `scope`'s when none are said).
- **`A.run(root, commands, driverOptions)`**: a `Driver` of `root` the commands ran on. If
  something went wrong after one, it throws a **`PropertyBroken`**, saying the command and
  the problems; if something was wrong before any (lint's errors), its command is null.

## Properties

Each is a fast-check property, for `fc.assert`; the options are those of `commands`.

- **`A.neverBreaks(roots)`**: whatever messages a root is sent, no task fails and no state is
  invalid.
- **`A.isDeterministic(roots)`**: the same messages to the same root make the same root (as
  plain data, every field), twice. It fails for a handler that reads the world itself
  (`Math.random()`) instead of through its context (`context.random()`).

What properties of sync are tried this way (two peers' edits merged, three clients through a
remote) is in `tests/extra-sync-automerge.test.js` and `tests/extra-sync-remote.test.js`: each
peer is sent what `A.command()` makes, through `command.sendIn(root)`.

## MessageCommand

**`MessageCommand(spec, name, n, args)`**: the message `name` with `args`, to the `n`th
component of `spec` in the root as it is when it runs (counting round), so that which one gets
it follows from what the commands before it did.

- `command.sendIn(root)`: `{ path, message }`, or null when `root` has no component of `spec`.
- `command.run(driver)`: sends it; false when there was nobody to send it to.
- `String(command)` is what a counterexample shows: `Todo#3.rename({"title":"b"})`.

**`componentPaths(root)`**: every component in `root` with the path to it, `[path, component]`,
through fields, lists and maps of components, and the plain data a field holds. The path to
one in a map is a `KeyStep`, and what is deeper in plain data is reached with `EntryStep`s, as
`extra/checks` walks.

A message is made when its spec's `messages` or `messageArgs` says its args: they are not made from the
sends in the views.

## Its types

- **`FastCheck`**, **`Arbitrary<T>`**: what of fast-check is used.
- **`ArbitrariesOptions`**, **`CommandOptions`**.
