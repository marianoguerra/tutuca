# handler

What handles a message: a function, run on a draft of what is at a path. Imports `record`.

A handler is a **`MessageHandler`** around a function: `new MessageHandler((draft, args, context) => ...)`.
The function gets an immer draft of the instance, and may change it, put another in its place,
or both:

- What it changes in the draft is kept. The result is the same component, later: same spec,
  same id. A function that changes nothing leaves the very same instance.
- What it returns, when it returns something, takes the component's place: one of another
  spec, or a new one of the same. Returning nothing, or the draft itself, puts nothing in
  its place.
- What it returns is a component: anything else throws a `TypeError`, and nothing is changed.
  Mind an arrow with no braces: `(draft) => draft.count++` returns a number, and throws.
- Nothing else is checked: it may change the draft and return something too (what is returned
  is what is left).

The kinds that say what a handler may do are `extra/component`'s: a `Change` only changes, a
`Replace` only puts another in its place, a `PureChange` needs no host. A function that
keeps to a kind's rule does the same as a plain one.

What handles a message is anything with `handler.handle(root, path, args, context)`, which
gives the root after the component at the path has handled a message with those args. It is
given the root and the path to the component, not the component alone, since putting another
component in its place is something only what holds it can do.

Nothing here knows about components: a handler works on any record at a path of a root, and
the root may be the record itself (`new Path()`). `component` is where a spec says which
handler handles which message, and `deliver` where one is found and run.

```js
import { MessageHandler } from "./handler.js";
import { FieldStep, Path } from "./path.js";

const add = new MessageHandler((draft, args) => {
	draft.count += args.amount;
});

// counter is a record with a count; holder holds it in its field `held`.
add.handle(counter, new Path(), { amount: 5 }, null); // -> a counter, 5 more
add.handle(holder, new Path([new FieldStep("held")]), { amount: 5 }, null); // -> a holder
```

The second gives the holder after: another holder (same spec, same id) holding another
counter, and everything else it held the very same.

## Its types

A message's arguments are whatever whoever sends it put there, so nothing here says them: a
handler says what it takes. Where the types leave something to the handler it is `Given` (any).

- `Run<I, A>`: what a `MessageHandler`'s function is, `(draft, args, context) => unknown`.
  It may change a draft of the component `I`, and return what takes its place.
- `Handles<A>`: what handles a message for a component: anything with
  `handle(root, path, args, context)`.
- `MessageHandler<I, A, Fn>`: `Fn` is its function, a `Run<I, A>`; a kind of `extra/component` says
  its own. Written in a spec's `on`, a `MessageHandler`'s `draft` isn't inferred from the spec: say
  it (`new MessageHandler<Counter>(...)`), or write the component with `porcelain/component`, where a
  function's is.
