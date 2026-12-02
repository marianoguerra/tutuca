# porcelain/message

A message and an ask, written short. Imports `ask`, `message`, `schema`, `extra/schema` and `extra/uses`.

A message is **a name and a shape**. The name is what its handler is found by, and the shape
what its args must look like. Each is said apart from the other: one shape may be the args of
several messages, and the name a shape was given in the code is nowhere in the message.

- **`message(name, args)`**: `new Message(name, args)`, of no shape.
- **`message(name, shape, args)`**: the same, of a shape. The args are checked against it as
  the message is made (a `TypeError` says what it takes), and the message remembers it
  (`expects`) for whoever delivers it. A shape is a type, or fields written out
  (`{ text: Schema.String }`: a struct of them).
- **`messages(shapes)`**: the messages of one side, by name. It gives a function for each:
  - `Msg.Took(args)` makes the message, checked;
  - `Msg.Took.with(args)` gives the `Send` for a view, where some args are read when the view
    is evaluated or as the event happens;
  - `Msg.Took.name` and `Msg.Took.shape` say what it is of.
  A shape of `{}` takes no args; one left `null` isn't said, and its messages take any.
- **`shapeOf(shape)`**: the type a shape says: a type is itself, fields are a struct of them,
  `null` is `null`.
- **`shapesOf(said)`**: the shapes by name, of what `messages` gave or of shapes written as it
  takes them. It is what a declaration reads its `messages` with.
- **`ask(name)`**: `new Ask(name)`. An ask of the same name is the same ask.
- **`ask(name, { args, success, error })`**: an ask that says what it is asked with (a shape,
  as a message's) and the types of what comes of it.

```js
import { message, messages } from "./porcelain/message.js";
import { Schema } from "./porcelain/schema.js";
import { eventValue } from "./porcelain/view.js";

const Count = Schema.Struct({ many: Schema.Int.check(Schema.isGreaterThan(0)) });
const Msg = messages({ Took: Count, Baked: Count, Typed: { text: Schema.String }, Reset: {} });

Msg.Took({ many: 1 }); // Message("Took", { many: 1 }), which expects Count
Msg.Took({ many: 0 }); // TypeError: Took takes Struct(many:Number{int,greaterThan(0)})
Msg.Reset(); // Message("Reset", {})

// In a view: a message is a send of what it holds, and `with` reads the event.
button({ "on:click": Msg.Took({ many: 1 }) }, "Take 1");
input({ "on:input": Msg.Typed.with({ text: eventValue() }) });
```

## Two sides that share a declaration, and two that don't

Sending never names the receiver's type. What a sender needs is the name and, if it wants its
args checked and typed, a shape:

| | Written | Checked statically |
|---|---|---|
| Both sides import the same `messages` | `Msg.Took({ many: 1 })` | the name and the args |
| They don't know each other | `message("Took", Count, { many: 1 })`, with the sender's own shape | the args |

Either way the args are checked against the sender's shape as the message is made, and against
what the receiver says it takes as it is delivered: the receiver finds its handler by the name,
and the spec checks the args (`extra/component`).

It is porcelain and not part of `message`: `message` has no types.

## Its types

- `Shape`: how a shape is written. `TypeOfShape<S>`: the type it says. `ShapeArgs<S>`: the
  args it says, `any` for one that isn't said.
- `MessageMaker<N, S>`: what `messages` gives for a name: called with the args of its shape,
  which may be left out when it takes none, it gives a `Message<N, args>`.
- `SentArgs<A>`: the args of a send: each as its shape says, or something read later.
