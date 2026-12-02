# porcelain/uses

What a component needs from others, written short. Imports `ask`, `extra/uses` and
`porcelain/message`.

| Written | Is |
|---|---|
| `uses.message(name, shape, options)` | `new MessageUse(name, shapeOf(shape), options)` |
| `uses.ask(name, { args, success, error }, options)` | `new AskUse(ask(name, { args, success, error }), options)` |
| `uses.component(name, { implements, optional })` | `new ComponentUse(name, { implements, optional })` |
| `uses.provided(name, type, options)` | `new ProvidedUse(name, type, options)` |

A shape is written as [`messages`](porcelain-message.md) takes them: a type, or fields
(`{ text: Schema.String }`).

- **`toUse(said, key)`**: a use, from how it was written in a declaration's `uses`:
  - a use is itself;
  - an `Ask` is a use that asks it, so an ask two components share is imported and given as it is;
  - what `messages` gave for a name (`Msg.Took`) is a use that sends it.

```js
import { component } from "./porcelain/component.js";
import { ask, messages } from "./porcelain/message.js";
import { Schema } from "./porcelain/schema.js";
import { uses } from "./porcelain/uses.js";

const SaveJar = ask("jar/Save", {
	args: { cookies: Schema.Int },
	success: Schema.Struct({ at: Schema.Number }),
	error: Schema.Struct({ reason: Schema.String }),
});

const Jar = component({
	name: "Jar",
	model: Schema.Struct({ cookies: Schema.Int, saved: Schema.String }),
	messages: { Took: { many: Schema.Int } },
	uses: {
		save: SaveJar, // shared: imported
		log: uses.message("Logged", { text: Schema.String }), // not shared: a name and a shape
		theme: uses.provided("theme", Schema.Literals(["light", "dark"]), { optional: true }),
	},
});

const jarSpec = Jar.make({
	on: {
		Took: (draft, { many }, ctx) => {
			draft.cookies -= many;
			ctx.uses.save({ cookies: draft.cookies });
			ctx.notify(ctx.uses.log({ text: `took ${many}` }));
		},
	},
	// By the key of the ask it uses.
	answers: {
		save: {
			ok: (draft, { at }) => {
				draft.saved = `at ${at}`;
			},
			error: (draft, { reason }) => {
				draft.saved = `not saved: ${reason}`;
			},
		},
	},
});
```

It is porcelain and not part of `extra/uses`: a use is the same however it was written.

## Its types

- `Bound<U>` is what a handler gets for a use, and `BoundUses<Us>` for all a declaration says:
  `context.uses` in `make`'s handlers is that, so a key it doesn't say doesn't compile.
- `AskOf<U>`, `SuccessOf<K>` and `ErrorOf<K>`: the ask of a use, and what comes of it. They are
  what type `make`'s `answers`: `ok` gets what the ask says an answer gives, `error` what it
  says an error is.
- `SaidUse`: how a use may be written in a declaration. `SaidAsk<S, R, E>`: what an ask says
  of itself, written short.
