# scope

Where names are registered and looked up. Imports nothing.

A `Scope(name, parent = null)` holds names under **sections**, and has a parent. A name not found
in a scope is looked for in its parent, and so on to the root. The nearest registration wins.
What is registered is filed under a section (`"components"`, `"asks"`), so the same name can
mean one thing in each.

- `scope.child(name)`: the scope of that name inside this one, made the first time it is asked
  for and the same one after. It is of the same class as this one. A name is text without `/`.
- `scope.names`: the names from the root down to this scope, the root's own left out: where it
  is, as data. `scope.root` is the root, and `scope.descend(names)` the scope those names lead to
  from this one.
- `scope.register(section, name, value)`: files the value in this scope. Once per name and
  section in a scope; a child may register the name again, and hides its parent's for itself
  and its own children.
- `scope.unregister(section, name, value)`: takes out of this scope what was registered in it, if
  it is still that value; whether it was. Its children find their parent's again.
- `scope.find(section, name)`: the nearest value along the chain, or null.
- `scope.chain()`: this scope, its parent, up to the root.
- `String(scope)`: the names of the chain, from the root down, joined with `/`:
  `"app/editor/toolbar"`.

```js
import { Scope } from "./scope.js";

const app = new Scope("app");
const tests = app.child("tests");

app.register("asks", "now", () => Date.now());
tests.register("asks", "now", () => 1000);

app.find("asks", "now")(); // the real clock
tests.find("asks", "now")(); // 1000
tests.child("deeper").find("asks", "now")(); // 1000: found in the parent
String(tests.child("deeper")); // "app/tests/deeper"

app.child("tests") === tests; // true: a child is found again by its name
tests.child("deeper").names; // ["tests", "deeper"]
app.descend(["tests", "deeper"]) === tests.child("deeper"); // true
```

## Why children have names

Looking a name up needs only parents: a scope with no name would shadow and inherit just the
same. But a scope knows its children by name, so a scope is also somewhere that can be said as
data: the names from the root down to it. Names are for what has to leave memory and come back. An instance holds its scope as an
object, and an object can't be saved. `names` says the scope as data and `descend` finds it
again, so `component`'s refs can make a saved component in the scope it was made in. They also
let code that runs twice (a module loaded again) get the scope it got before instead of a
second one, and let a tool go down from a root to every scope there is (`scope.children`).

## Where it is used

`component`'s `ComponentScope` is a `Scope` with two sections:

- **`components`**: a component spec is registered by name, and made by name from a scope. The
  instance remembers that scope in its `RecordInfo`.
- **`asks`**: when a handler calls `context.ask(ask, args)`, the handler for the ask is looked
  for along the **scope chain** of the asking instance. This is the walk that doesn't follow the
  component tree: `notify` goes up the tree to the parents an instance sits in, `ask` goes up the
  scopes it was made in.

## Its types

`Scope<S>` says what each section holds: `S` is `{ section: what is registered in it }`, so
`register` and `find` take a section of `S` and the value it holds. A subclass that knows its
sections says them (`ComponentScope extends Scope<ScopeSections>`); a plain `Scope` takes any
section and holds anything.

A scope's parent and children are of its own class (`this`), since `child` makes them so:
`child`, `root`, `descend` and `chain` give scopes of the class they were called on.
