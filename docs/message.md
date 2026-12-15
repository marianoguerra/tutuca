# message

What a component is asked to handle. Imports nothing.

- **`Message(name, args, expects)`**: `args` is an object, so every argument has a name:
  `new Message("add", { text: "milk" })`. `expects` is what whoever made it says its args look
  like, or null when nothing is said. This module has no types: it only keeps it, for whoever
  delivers the message to compare with what the receiver takes (`porcelain/message` is what
  gives a message one).
- **`AbstractMessage(name, args)`**: an abstract message, not yet ready to send: some of its arguments are
  still to be resolved, in a context that exists only when the message is about to go (an
  event, for one). An argument's value may be
  anything with `resolve(context)`; `abstract.resolve(context)` gives a `Message`, the concrete one, with each of those
  replaced by what it resolves to, and every other value kept as it is.
- **`EventArg(name)`**: the first such value. It resolves to `context.event[name]`.
  Abstract and concrete are what they are for a path (`path`): what is abstract has something
  left to fill in, and `resolve` gives the concrete one of the same kind.
- **`EventContext(event)`**: the context of a message made from an event. `event` is plain data
  (`{ value, key, ... }`): whoever saw the real event says what it holds.
- **`eventData(data)`**: an event as that data, on every target the same: what `data` says over
  **`EVENT_DEFAULTS`** (`type`, `key`, `value`, `checked`, `pointer`, `rect` and `drag` null;
  `ctrl`, `alt`, `shift` and `meta` false). What `data` says is undefined is not said.

- **`Reaction(message, { key, held, prevent, stop })`**: a message for only some events of a
  type, and what is done to the event it takes.
  - `key`: the key the event must be for, as the event says it (`"Enter"`, `"Escape"`, `"a"`);
    null is any, and an event with no key.
  - `held`: the keys that must be down with it, of `"ctrl"`, `"alt"`, `"shift"`, `"meta"`.
  - `prevent`: what the event does by itself doesn't happen (a form isn't sent, a tab isn't
    left). `stop`: it goes no further than where it is.
  - `reaction.takes(event)` says whether it is for an event, given as plain data
    (`{ key, ctrl, alt, shift, meta }`); an
    `AbstractMessage` takes any. `reaction.resolve(context)` gives the `Message`.
- **`reactionTo(reactions, event)`**: of a message, a reaction or a list of them (the Enter and
  the Escape of one input), which is what an element does with an event of a type, the first that
  takes the event, as a `Reaction` (a message alone is the reaction that does nothing to the
  event: `new Reaction(message)`); null when none does, or there is nothing for the type.

```js
import { AbstractMessage, EventArg, EventContext } from "./message.js";

const onInput = new AbstractMessage("add", { text: new EventArg("value"), list: "shopping" });

onInput.resolve(new EventContext({ value: "milk" }));
// Message { name: "add", args: { text: "milk", list: "shopping" } }
```

An element of a tree holds an `AbstractMessage` for each event it reacts to. When the event
happens it is resolved, and the `Message` is sent like any other: a component can't tell a
message that came from a click from one another component sent.

## Reactions

A message under an event type is for every event of that type. Two things need more:

- **What must be done as the event happens.** Keeping a form from being sent, or a click from
  reaching what is around, is done while the event is being handled by the page. A handler runs
  after, so it can't. `prevent` and `stop` say it where the message is said.
- **Doing that for one key only.** Enter must not send the form, and every other key must still
  type. So a reaction says which events it is for.

```js
const reactions = [
	new Reaction(new AbstractMessage("add", { text: new EventArg("value") }), {
		key: "Enter",
		prevent: true,
	}),
	new Reaction(new AbstractMessage("cancel"), { key: "Escape" }),
];

reactionTo(reactions, { key: "Escape" }); // the second
reactionTo(reactions, { key: "a" }); // null: nobody's
```

Keys are named as the event names them. There is no text to parse (`keydown+enter`) and no
table of other names for them.

Another kind of argument is another class with `resolve(context)`. Message schemas (to validate,
document and generate messages) come later.

## Its types

- `Args`: a message's arguments, by name. `Message<N, A>`: `N` is its name, `A` its arguments.
- `Resolved<V>`: what an argument is once resolved: what an abstract one gives, and anything else
  as it is. `ResolvedArgs<A>` is that for every argument, and what the `Message` an
  `AbstractMessage` resolves to has.
- `EventData`: an event, as plain data: what a reaction reads to say whether it takes it
  (`{ key, ctrl, alt, shift, meta }`), and whatever else whoever made it put there for the
  arguments to read.
- `HeldKey`: the keys held with another.
- `AbstractMessage<N, A, C>` and `Reaction<N, A, C>`: `C` is the context the arguments are
  resolved in, an `EventContext` unless said.
- `Reacting<C>`: what an element may have for a type of event: a message, or a reaction, of any
  message. `Reactions<C>`: one of them, or a list.
