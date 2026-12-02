# ask

Something a component asks for, and what comes of it. Imports nothing.

**`Ask(name)`** is something a component can't know or do by itself, and asks for: what time it
is, an order placed. The ask is
what is written wherever it is meant: `context.ask(ask, args)`, `scope.registerAskHandler(ask,
handler)`, `new AnswerHandler(ask, handlers)`. Whoever answers is found by its name, in the scopes
the component was made in, so another
`Ask` of the same name is the same ask. Its type also says what it is asked
with and what answers it: `new Ask<{ query: string }, Found>("search")`.

**`Ask(name, { args, success, error })`** may also say it as values: the type of what it is
asked with, of what an answer that came out `"ok"` gives, and of what one that came out
`"error"` gives. A type left out isn't said. This module has no types (it imports nothing): it
only keeps them, for whoever checks what is asked and answered, which `extra/component` does
for the asks a spec knows.

- **`Answer(askName, outcome, value)`**: what came of an ask, for the component that asked: the
  name of the ask, how it came out and the value that came with it. `"ok"` comes with the
  answer, `"error"` with what was thrown, `"timeout"` with the milliseconds waited and
  `"unhandled"` (nobody answers it) with the ask's name.
- **`AnswerHandler(ask, { ok, error, timeout, unhandled })`**: what a component does with the
  answers to an ask, a handler for each outcome it handles. It is what a spec's `answers` lists
  (`component`).

```js
import { AnswerHandler, Ask } from "./ask.js";
import { MessageHandler } from "./handler.js";

const price = new Ask("price");

const priceAnswers = new AnswerHandler(price, {
	ok: new MessageHandler((draft, value) => {
		draft.price = value;
	}),
	timeout: new MessageHandler((draft) => {
		draft.isStale = true;
	}),
});
```

These three are only what is said. Who answers an ask is registered in a scope
(`component`'s `ComponentScope`), asking is something a handler's context does (`tasks`), and
the answer is handled as a message is (`deliver`'s `deliverAnswer`).

## Its types

- `Ask<A, R, E>`: `A` is what it is asked with, `R` what an answer that came out ok gives and
  `E` what one that came out in error gives. Its `types` field is nothing at run time: it is
  what keeps the three part of the type. `AnyAsk` is an ask of any args and answer.
- `AskTypes<A, R, E>`: what an `Ask` is made with besides its name: the type of each of the
  three, as something that checks a value (`Checks<T>`: what has `is(value)`). One left null
  isn't said.
- `AnswerOutcome`: how an ask came out, for the component that asked: `"ok"`, `"error"`, `"timeout"`
  or `"unhandled"`.
- `HandlersByOutcome<I, R>`: what handles each way an ask may come out. `ok` gets the answer (`R`),
  `error` what was thrown, `timeout` the milliseconds waited, `unhandled` the ask's name.
- `AnswerHandler<I, R>`: `I` is the component, `R` what answers the ask.
- `Answer`: what came of an ask: `askName`, `outcome` (an `AnswerOutcome`) and `value`.
