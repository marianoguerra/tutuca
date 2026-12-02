# effect/app

A page's app whose asks are answered by Effect services. Imports `effect`, `record` and
`porcelain/app`.

An ask is what a component can't know or do by itself. To Tutuca, who answers one is a function
of its args that gives a value or a promise, said in a scope. Here it may be a service an Effect
`Layer` provides: a function of the args that gives an `Effect`. Tutuca's host, tasks and turns
are as they are, and a component can't tell which kind answered.

- **`answer(ask, answering)`**: who answers an ask made by [`effect/component`](effect-component.md)'s
  `ask`, as a `Layer` that provides its service. `answering` is the function that answers
  (`(args) => Effect`), or an `Effect` that gives it, which may read other services: they
  become what the layer needs.
- **`app({ root, container, specs, layer, asks, ...options })`**: [`porcelain/app`](porcelain-app.md),
  given a `layer`.
  - A `ManagedRuntime` is made of the layer. It is built when first needed.
  - Each ask the specs know that a service answers is answered, in the scope the root was made
    in, by running that service there.
  - An ask the scope already says who answers, or that `asks` does (plain functions, as
    `porcelain/app` takes them), is left to them: the two sit side by side.
  - It gives what `porcelain/app` gives and the `runtime`, and its **`stop()`** disposes the
    runtime besides, when the host is stopped and the target detached: what the layer acquired
    is released. It gives a promise of that.
- **`answererOf(runtime, ask)`**: the function a scope takes to answer an ask, of a runtime
  that has its service. It is what `app` registers, for whoever joins a host by hand.
- **`askedBy(specs)`**: the asks the specs know that a service answers.

```js
import { Effect, Layer } from "effect";
import { answer, app } from "./effect/app.js";

const SaveJarLive = answer(
	SaveJar,
	Effect.gen(function* () {
		const http = yield* HttpClient;
		return ({ cookies }) => save(http, cookies); // Effect<{ at }, { reason }>
	}),
);

const { host, stop } = app({
	root: scope.make("Jar"),
	container: document.getElementById("app"),
	specs: [jarSpec],
	layer: SaveJarLive.pipe(Layer.provide(HttpClientLive)),
});
```

## What comes of an ask

| The effect | The ask comes out | Its handler gets |
|---|---|---|
| succeeds | `ok` | the value, checked against the ask's `success` |
| fails with an error | `error` | the error, checked against the ask's `error` |
| dies (a defect), or its service isn't provided | `error`, with what it died of | nothing: it isn't what the ask says an error is, so the answer is refused and changes nothing. Whoever checks the host is told (`watch`, `extra/checks`) what was thrown; with no one, it is thrown out of the turn |
| is still running when the ask is given up (`cancel`) or passes its time limit | nothing, or `timeout` | Tutuca aborts the signal it gave, which interrupts the fiber: its finalizers run |

An answer by a service always comes through a promise, so never in the turn it was asked in.

## What the types say

`app` here doesn't compile until its `layer` provides the service of every ask the specs'
declarations use, with nothing left that the layer itself needs:

```ts
app({ root, container, specs: [jarSpec] });
// error: the jar uses jar/Save, and no layer provides it
app({ root, container, specs: [jarSpec], layer: SaveJarLive });
// error: the layer still needs an HttpClient
```

It is what Effect's requirements are to a program, for a component. Only asks are said this
way: a component's other uses (a message, a component by name, a provided value) are met in a
scope, which is what it is when it is asked, and components arrive over time. A plain function
registered in a scope for an ask is one the types don't see: with it, give `app` a layer that
provides the service too, or declare the ask with `porcelain`'s `ask`.

With plain JavaScript nothing compiles: a service nobody provides is said as its ask comes out.

## Its types

- `RequirementsOf<Specs>`: the services the specs need. `ServedAppOptions<R, Specs>`: what
  `app` takes: `layer` may be left out only when they need none.
