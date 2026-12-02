# extra/uses

What a component needs from others, said by name and by the shape it expects. Imports
`message`, `view` and `extra/schema`.

Two components that are loaded at different times, and don't import each other, still have to
agree on something: the name of a message and what its args look like, who answers an ask, what
a component held under a name can do. A use is one side saying what it expects. Nothing names a
component it imports: the other side is found by name, in the scope, when it is there.

| Use | Says | Met in a scope when | A handler gets |
|---|---|---|---|
| `MessageUse(name, shape)` | a message it sends to someone it may not know, and the shape of its args (null: not said) | always: whoever receives it checks it as it arrives | a function that makes the message, checked against the shape |
| `AskUse(ask)` | an ask it asks | someone in the scope answers it | a function that asks: `uses.save(args, { timeout })`, and `uses.save.cancel()` |
| `ComponentUse(name, { implements })` | a component its scope has under a name, and what it expects it to implement | the scope has one of that name, lacking nothing of the interface | `{ spec, make(values) }` |
| `ProvidedUse(name, type)` | a value provided from above, of a type (null: any) | a scope can't say: it depends on where the component is | the value, checked against the type as it is read |

Every use takes `{ optional: true }`: one that may not be met. A handler gets `null` for an
optional component that isn't there and an optional value nobody provides. One that must be
met and isn't is thrown where it is read.

- **`use.problemIn(scope)`**: why it isn't met there, in words; null when it is, or when a
  scope can't say.
- **`use.bind(context)`**: what a handler uses it with. A spec gives each as it is read
  (`context.uses.<key>`).
- **`use.said(key)`**: what it is, as data, under the key a spec has it by: `{ key, optional,
  kind, name, ... }` with what it expects. It is what `extra/describe` gives of each.
- **`unmetUses(spec, scope)`**: what a spec uses that the scope doesn't meet, as
  `{ key, use, problem }`. Optional ones are left out. Components arrive over time, so this is
  something to ask again when a scope gains one, and to show: nothing throws for it.
- **`messageMaker(name, shape)`**: what makes the messages of a name and a shape. Called with
  the args it gives the `Message`, checked against the shape and remembering it (`expects`);
  `with(args)` gives the `Send` for a view. It says its `name` and `shape`.

```js
import { Ask } from "./ask.js";
import { Change, ComponentSpec } from "./extra/component.js";
import { AskUse, ComponentUse, MessageUse, unmetUses } from "./extra/uses.js";

const save = new Ask("jar/Save", { args: new StructType({ cookies: new NumberType() }) });

const shelfSpec = new ComponentSpec("Shelf", {
	uses: {
		save: new AskUse(save),
		Jar: new ComponentUse("Jar", { implements: jarLike }),
		log: new MessageUse("Logged", new StructType({ text: new StringType() })),
	},
	on: {
		fill: new Change((draft, _args, context) => {
			draft.jar = context.uses.Jar.make({ cookies: 3 });
			context.uses.save({ cookies: 3 });
			context.notify(context.uses.log({ text: "filled" }));
		}),
	},
});

unmetUses(shelfSpec, scope); // [{ key: "save", problem: "nobody answers jar/Save" }, ...]
```

## What is checked, and when

- **When asked for** (`unmetUses`, and `extra/lint`'s `unmet-use` when it is given a scope):
  whether asks are answered and components are there.
- **As a message is made**: its args against the shape the sender expects.
- **As it is delivered**: the receiver finds its handler by the name and checks the args
  against the type it says it takes (`extra/component`). With `extra/checks` on a host, a
  message whose sender expected another type than its receiver takes is an issue (`expects`),
  even when its args were valid for both.
- **As an ask is asked and answered**: what it is asked with, and what comes of it, against
  what the ask says (`extra/component`).

It is an extra: no module needs a component to say what it needs.

## Its types

- `MessageMaker<N, S>`: what makes the messages of a name and a shape. `ArgsOfShape<S>` is the
  args a shape says, and `SentArgs<A>` those of a send: each as its shape says, or read later.
- `Asking<A>`: what a handler asks with. `UsedComponent`: what it gets of a component it uses.
- `Use<O>`, `ComponentUse<O>` and `ProvidedUse<T, O>` keep whether they are optional, so that
  what a handler gets may be null only for one that is.
- `Unmet`: what `unmetUses` gives.
