# effect/component

A component, its messages and what it uses, written with Effect's schemas. Imports `effect`,
`schema`, `extra/schema`, `extra/uses`, `porcelain/component`, `porcelain/message`,
`porcelain/uses` and `effect/schema`.

Each function here is `porcelain`'s of the same name, given the Tutuca types the schemas are of
([`toType`](effect-schema.md)). What comes of them is what `porcelain`'s give: a `Declaration`,
a complete `ComponentSpec`, a `Message`, an `Ask`, a `Use`. So a component is written the same
way with either, and a component written here is one like any other to a host, a target, lint,
stories and sync.

| Here | Is |
|---|---|
| `component(declaration)` | [`porcelain/component`](porcelain-component.md)'s, with `model`, `messages`, `notifies`, `queries`, and the locals of its `loops` and `locals`, said as schemas. Its `make` is the same |
| `messages(shapes)`, `message(name, shape, args)` | [`porcelain/message`](porcelain-message.md)'s, of shapes that are schemas |
| `ask(name, { args, success, error })` | `porcelain/message`'s, which is also something a `Layer` provides: `ask.service` is its key |
| `uses.message`, `uses.ask`, `uses.component`, `uses.provided` | [`porcelain/uses`](porcelain-uses.md)'s |
| `typeOfShape(shape)` | the Tutuca type of a shape: of a schema, of fields each a schema, or null |

```js
import { Schema } from "effect";
import { ask, component, messages, uses } from "./effect/component.js";

const Count = Schema.Struct({ many: Schema.Int.check(Schema.isGreaterThan(0)) });
const Msg = messages({ Took: Count, Baked: Count, Typed: { text: Schema.String } });

const SaveJar = ask("jar/Save", {
	args: Schema.Struct({ cookies: Schema.Int }),
	success: Schema.Struct({ at: Schema.Number }),
	error: Schema.Struct({ reason: Schema.String }),
});

const Jar = component({
	name: "Jar",
	model: Schema.Struct({
		cookies: Schema.Int.annotate({ description: "How many are left", default: 3 }),
		note: Schema.String,
	}),
	messages: Msg,
	queries: { isEmpty: Schema.Boolean },
	uses: { save: SaveJar, log: uses.message("Logged", { text: Schema.String }) },
});

const jarSpec = Jar.make({
	queries: {
		get isEmpty() {
			return this.cookies === 0;
		},
	},
	on: {
		Took: {
			run: (draft, { many }, ctx) => {
				draft.cookies -= many;
				ctx.uses.save({ cookies: draft.cookies });
			},
			pre: (jar, { many }) => jar.cookies >= many,
			why: "a jar gives no more cookies than it has",
		},
		Baked: (draft, { many }) => {
			draft.cookies += many;
		},
		Typed: (draft, { text }) => {
			draft.note = text;
		},
	},
	answers: {
		save: {
			ok: (draft, { at }) => {
				draft.note = `saved at ${at}`;
			},
			error: (draft, { reason }) => {
				draft.note = `not saved: ${reason}`;
			},
		},
	},
	view: (h, m) =>
		h.section(
			h.p(m.cookies, " cookies"),
			h.button({ "on:click": Msg.Took({ many: 1 }) }, "Take 1"),
			h.if(m.isEmpty, h.span("none left")),
		),
});
```

Written with Tutuca's own `Schema`, `component`, `messages`, `ask` and `uses`, the same lines
give a component that says the same of itself (`describe`), has the same fingerprint, shows the
same and passes the same stories: `examples/tour/contracts.js` and `contracts.effect.js` differ
only in their imports.

- **A model is a `Schema.Struct` whose fields are all there**, each of plain data or a
  component (`Component(spec)`, of `effect/schema`). One with an optional key has no Tutuca
  struct, and is refused as the declaration is made: state holds every field.
- **The two mix.** A Tutuca type is taken wherever a schema is, and what `messages` gave, an
  `Ask` or a `Use` made by `porcelain`'s functions is taken as it is.
- **A component in a model** is `Component(spec)` from `effect/schema`: Effect's `Schema` has
  no such thing to write it with.

## What Effect adds

| | Tutuca's `Schema`, plain JS | with TypeScript | Effect's `Schema` |
|---|---|---|---|
| Model, message args, view field names | as it runs, and lint | by the types | by the types |
| Every message the declaration says is handled | as the component is made | by the types | by the types |
| What a component `uses` is met | `unmetUses`, and lint | the same | **asks: by the types**, through the `Layer` (`effect/app`); the rest as it runs, a scope being what it is when it is asked |
| What an ask's error is | checked | typed | typed, and what an `Effect` fails with |
| Who answers an ask | a function, a promise | the same | an `Effect`: other services, interruption, what Effect has |
| Types beyond plain data | no | no | brands, refinements and classes by the types; checked as a `SchemaType` |

## Its types

- `Declared<Fs, Ms, Ns, Us, Qs, Ls, Lc>` is what a declaration takes here: `porcelain`'s,
  with its model, messages, notifications, queries, loops and locals said as schemas. Its
  name, uses, `implements`, `provides`, `meta` and `annotations` are `porcelain`'s own, so
  `provides` is checked against the model the same way. `ServedDeclaration` is what it gives:
  `porcelain/component`'s `Declaration` of the lowered types (`LowerFields`, `LowerShapes`,
  `LowerQueries`, `LowerLoops`, `LowerAllLocals`), whose spec also says, as a type, the
  services it needs (`Requiring<ServicesOf<Us>>`).
- `SaidType` is what may be said where a type is: a schema, a Tutuca type, or null. `SaidAsk`
  is what an ask says of itself, and `AskOfSaid` the ask of a name that says it: what `ask`
  and `uses.ask` both take and give.
- `ServedAsk<N, A, R, E>` is an ask made here: an `Ask` with its `service`, a
  `Context.Service` of `Answering<A, R, E>`, the function that answers it. `AskService<N>` is
  what says, in a type, which ask a service answers: its name.
- `Shape` is how a shape is written here, `LowerShape<S>` the Tutuca type it says and
  `ArgsOf<S>` its args.
