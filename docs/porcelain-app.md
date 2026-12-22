# porcelain/app

A page's app: a host and a DOM target, joined. Imports `ask`, `record`, `target`,
`target/dom`, `extra/host`, `extra/tree-cache`, `extra/lowering` and `porcelain/component`.

- **`app({ root, container, specs, views, asks, cache, requestTurn, wait, ...hostOptions })`** gives `{ host, target, stop }`:
  - `host` is `extra/host`'s `Host` of `root`, made with what is left of the options (`on`,
    `budget`, `clock`).
  - `target` is a `DomTarget` of `container`, given the views `specs` were written with
    (`defineViews`).
  - `views(target)`, when given, gives the target the views of specs written without them:
    those of the core's `ComponentSpec`, whose views are said to a target with
    `target.define(spec, { main: view })` (`examples/tour/*.core.js`).
  - The root is shown now, and again after each turn, and what happens on the page arrives at
    the host, delivered and shown at once: `target`'s `join`, whose `stop` is the one given.
  - `asks` says who answers each ask, as a list of `answer(ask, handler)`. It is said in the
    scope the root was made in, with `scope.registerAskHandler`, and no more: a scope further
    in may say another, and saying it by hand is the same. A root made in no scope has nowhere
    to say it, and `asks` is then refused.
  - `requestTurn` runs a turn soon (`setTimeout`), and `wait` is how an ask's time limit passes
    (`waitWithTimeout`), unless others are given.
  - What didn't change is kept from one display to the next: the target's `cache` is an
    `IdentityCache` and its `lowering` a `MemoLowering`. **`cache: false`** says not to: the
    target then keeps nothing, as a `DomTarget` made by hand does.
  - **`stop()`** is what a page does with an app it no longer shows: `host.stop()`, then
    `target.detach()`. What waits is given up, nothing that happens there is a message any
    more, and who `asks` said answers is taken out of the scope: another app can be made in it.

```js
import { app } from "./porcelain/app.js";

const { host, target } = app({
	root: scope.make(counterListSpec),
	container: document.getElementById("app"),
	specs: [counterSpec, counterListSpec],
});
host.listen((record) => console.log(String(record)));
```

- **`answer(ask, handler)`**: who answers an ask, to give to `app`. The handler is what a
  scope takes: `(args, { signal }) => value`, at once or as a promise. An `Answerer`.
- **`pageTarget(container, { specs, views, cache })`**: the target `app` makes, for whoever joins
  it to a host another way.
- **`waitWithTimeout(milliseconds, callback)`**: a host's `wait` with the page's timers. It gives
  how the wait is given up.
- **`registerAnswerers(root, answerers)`**: what `app` does with `asks`. It gives a function that
  takes them out of the scope again.

Written out it is what every page's `main.js` has:

```js
const host = new Host(root, {
	requestTurn: (run) => setTimeout(run, 0),
	wait: waitWithTimeout,
});
const target = defineViews(new DomTarget(container), specs);
target.cache = new IdentityCache(); // unless cache: false
target.lowering = new MemoLowering();
target.onMessage = (path, message) => host.arrive(path, message);
host.afterTurn((shown) => target.render(shown));
target.render(host.root);
```

With the cache on, an input whose component didn't change keeps what was typed in it, and a
`focused` element in a tree that didn't change is not given the focus again
([`extra/lowering`](extra-lowering.md)). A page that needs every display to write the state
back says `cache: false`.

A page that joins them another way (a terminal, two targets, a sync) writes those lines.

It is porcelain and not part of `host`: a host knows nothing of targets, and this is the one
place where both are named.

## Its types

`AppOptions<R>` is `host`'s `HostOptions` with `root`, `container`, `specs`, `views`, `asks` and
`cache`.
