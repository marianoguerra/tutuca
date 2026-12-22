# tasks

The tasks that deliver messages, and the context a handler gets while one runs. Imports
`ask`, `deliver`, `message`, `path`, `provide`, `queue`, `record` and `task-group`.

A task here needs these of the host it runs in (a `TaskHost`): `host.state` (the `State` holding
the root), `host.push(task)` (to make a task wait its turn; it says whether it does),
`host.receive(message)` (for what is sent to the host itself), `host.asks` (a `Set` of the asks
waiting for an answer), `host.groups` (the `TaskGroups` that can be referred to by id),
`host.wait(milliseconds, callback)` (how an ask's time limit passes; null when the host can't
wait), which returns how to stop waiting, and `host.now()`, `host.uuid()` and `host.random()`
(what a handler reads of the world through its context).

A task remembers a component it will come back to by its **`Address`** (from `deliver`): a path
and the id of the instance there. `from` is an address, or the host. A path alone isn't enough:
an answer or a reply that arrives when the path leads to another component, or to none, isn't
run.

## The handler's context

What a handler gets as its third argument. **Nothing it asks for happens while the handler
runs**: each call adds tasks, pushed once the handler has returned. They are caused by the
message being handled, so they run, and what they cause, before anything that was waiting
when it came (`queue`): no other message comes between a change and what it asked for.

There are four ways to send, and each finds where to go by a different walk:

| Call | Goes | Found by |
|---|---|---|
| `context.sendAt(abstractPath, message, watch)` | down, to a component this one holds | an `AbstractPath` relative to this component, resolved when the message is about to be delivered |
| `context.forwardAt(abstractPath, message, watch)` | the same | the same; but the message goes on as its original sender's |
| `context.notify(message)` | up, to every component this one is in, then the host | the ancestors of this component's `Path`, nearest first |
| `context.reply(message)` | back, to whoever sent the message being handled | `from`: a component's `Address`, or the host |
| `context.ask(ask, args, { timeout, detached })` | to whoever answers | the **scope chain** of the scope this component was made in |

`ask` is the one that doesn't follow the tree. Where a component sits says who hears its
notifications; where it was made says who answers its asks.

- A message sent with `forwardAt` goes on as if its sender were the sender of the one being
  handled: a reply to it goes back to where things started, not to this component.
- `notify` sends to the component this one is in, then the one that is in, up to the root, and
  then the host, each in its own task. All of them get it unless one calls `stopNotification()`. A
  component with no handler for it lets it pass.
- `reply` reaches whoever sent the message being handled, wherever it moved to meanwhile, if it is
  still in the tree.
- `ask` is for something this component can't know or do by itself. `ask` is the `Ask` (the
  `ask` module's): whoever answers is found by its name, going up the scopes the component
  was made in, not the tree it is in. The answer comes back to this component, to the handler
  its spec's `answers` has for this ask. `timeout` is the milliseconds to wait for the answer:
  past them the answer is `timeout`, and whatever comes after is dropped. Null, which it is
  when not given, waits for as long as it takes. The limit starts before the host and the group
  know of the ask (`AskTask.wait(pending)`), so with a host that can't wait it throws and
  nothing is left waiting.

A context is `new HandlerContext(host, path, from, group = null, notification = null, scope = null)`:
`path` is where the component handling the message is; `from` is who sent it, a component's
`Address` or the host; `group` is the group the tasks it adds are in; `notification` is the
`Notification` being handled (the group of its hops), null for any other message; `scope` is
the scope the component handling the message was made in, or null.

## Task groups

Every task a context adds is in the group of the task whose handler asked for it, and so is
what those cause, and an ask's answer when it comes. Nothing has to be said for that.

**Detached**, a task is in no group of what caused it: `sendAt(abstractPath, message,
{ detached: true })`, `ask(ask, args, { detached: true })`. Whoever watches the cause doesn't
wait for it, and giving the cause up doesn't give it up. With `settled` or `progress` too, it
is watched in a group of its own, inside nothing.

`sendAt` and `forwardAt` take a third argument, `{ settled, progress, timeout }`. With any of
them the message is put in a group of its own (inside the one it would have been in), watched
by the component that sent it, and the call returns the group's id. Otherwise it returns null.

- `settled`: a `Message` delivered to this component when the group is done: when the message
  and all it caused have had their turn and every ask in it has been answered. It comes with
  one more arg, `report`: `{ id, outcome, tasks }`. `outcome` is `"ok"`, `"cancelled"` or
  `"timeout"`.
- `progress`: a `Message` delivered to this component after tasks of the group ran, with
  `report`: `{ id, tasks, open }`: how many tasks there were so far, and how much is left. One
  telling waits at a time, and its report is read when it is delivered, so it says how things
  are, not how they were.
- `timeout`: the milliseconds after which the group is given up, as `"timeout"`.

Both messages are tasks of the group around the watched one: that one isn't done until the
watcher has heard. They follow the watcher if it moved, and aren't delivered when it is no longer in the tree.

- **`context.cancelGroup(id)`**: gives up the group of that id, once this handler has returned and
  what it asked for was pushed (so a group opened by the same handler can be given up). The
  tasks of it still waiting aren't run, nothing more enters it, the asks it waits for are given
  up as `cancelAsk` does, and the groups inside it go the same way. A handler that is running
  is not interrupted. Then the group settles, as `"cancelled"`. An id that names no open
  group (it is done, or it is of another session) does nothing.

The id is a string to keep in the state: `draft.job = context.sendAt(...)`. A `settled` handler
compares `report.id` with it to know whether it is still the one it cares about.

Also:

- **`context.stopNotification()`**: in a handler of a notification, the components further up, and the host,
  don't get it. The hops of a notification are in a group of their own, and `stopNotification()` cancels
  it: the hops still waiting aren't run. What the hops' handlers ask for, this one's included,
  is not in that group but in the one the notification was sent in, and goes on.
- **`context.sourceStep`**: the step, from the component handling the message, towards the one
  that sent it. For a list that gets a notification from one of its items it is the `IndexStep`
  of that item: which of its children (or their children) the notification came from. Null when
  the sender isn't below it.
- **`context.stepTo(path)`**: the same step, towards any path below the component: which of its
  children what is at that path is in, null when it isn't below. `sourceStep` is
  `stepTo` of the sender's path. A drop's handler reads it to know which of its items was
  dragged (`context.stepTo(args.drag.path)`): it is what a handler reads to know which of its
  items something that came with a path is about.
- **`context.make(name, values)`**: a new component, made in the scope of the one handling the
  message: by the name it is registered under there. Or `context.make(spec, values)`, as a
  scope makes.
- **`context.uses`**: what the component says it uses, each by its key, as its spec gives it
  to a handler (`spec.usesIn(context)`). `component`'s spec gives none: `extra/component`'s
  says what there is (`extra/uses`).
- **`context.message`**: the message being handled, as the handler gets it: its `args` are the
  handler's (for a group that settled or progressed, with the `report`). Null for an answer. It
  is how whoever checks a handler knows what the message was made expecting
  (`message.expects`).
- **`context.provided(name)`**: what the nearest component above the one handling the message
  provides as name, along the path the message came by: what its views read.
- **`context.now()`**, **`context.uuid()`**, **`context.random()`**: the time in milliseconds,
  an id nobody else has, a number from 0 up to 1. They are what the host was given for them,
  so a handler reads them there and then, with no ask to wait for, and a test that gives the
  host its own gets the same run every time.
- **`context.cancelAsk(ask)`**: the asks of that `Ask` this component made that are still
  waiting are given up. Their answers are dropped when they come, and whoever answers is told:
  its signal is aborted. An ask asked for after it in the same handler isn't one of them, so
  `cancelAsk(search)` then `ask(search, ...)` is "only the latest counts".
- **`context.address`**: the component handling the message, as an `Address`: where it is, and
  which one it is. While a handler runs, the state still holds the root from before, where the
  component is the same one. It throws when no component is at the context's path.

## Tasks

- **`DeliveryTask`**: what delivers something to a component. Running it is one
  `host.state.update`, and then what the handler asked for is pushed, and what it asked to
  cancel is cancelled. `task.groupOfEffects` is the group of what its handler asks for: its
  own, unless a subclass says otherwise. `task.notification` is null, unless it is a hop. Afterwards `task.handled`
  says whether a handler ran. It delivers its `message` at its `path`, unless a subclass says
  otherwise: where (`pathIn(root)`, for the root as it is now; null for nowhere), which message
  the handler gets (`messageNow()`, said as the task runs) and what is delivered
  (`deliverIn(root, path, context)`, which gives the delivery: the root after it, and whether
  a handler ran). Its subclasses: `SendTask`, `SendAtTask`, `AnswerTask`, `SettledTask`.
- **`SendTask(host, path, message, from)`**: delivers one message at one path.
- **`SendAtTask(host, basePath, abstractPath, message, from)`**: a message for a component found by
  an abstract path, relative to the component at `basePath`. It works out the path when it runs,
  since the tree may have changed since it was asked for.
- **`Notification`**: a `TaskGroup` that is the hops of one `notify`: what `stopNotification()` cancels.
- **`NotifyTask`**: one hop of a notification on its way up. Its group is the hops', which is
  its `notification`; its `groupOfEffects` is the one outside it. Once the notification was
  stopped the queue takes it and doesn't run it.
- **`ReplyTask(host, to, message, from)`**: a reply, to the `Address` `to`. Its `shouldRun` is
  false when, by its turn, the sender was removed: another component may be in its place, and
  the reply wasn't for that one. A sender that only moved is found by its id (`address.find`).
- **`HostReceiveTask`**: `host.receive(message)`. It is one of two: a **`HostReplyTask`**, a reply to
  the host, or a **`HostNotifyTask`**, the last hop of a notification.
- **`AskTask(host, asker, name, args, timeout)`**: finds the ask's handler with
  `infoOf(asker).lookup("asks", name)` and calls it `handler(args, { signal })`:

  | The handler | The answer |
  |---|---|
  | isn't found (or the asker was made in no scope) | `unhandled` |
  | returns a value | `ok`, with the value |
  | throws | `error`, with what it threw |
  | returns a promise | nothing yet; `ok` or `error` when it settles |
  | hasn't answered after `timeout` milliseconds | `timeout`, with the milliseconds |

  The answer is itself a task, pushed now, or when a promise settles, or when the time limit is
  up. `signal` is an `AbortSignal`, aborted if the answer stops being wanted: the ask timed out
  or was cancelled. The task isn't run when the asker is no longer in the tree. Once it
  has run and found someone to answer, `task.pending` is the `PendingAsk`.

- **`PendingAsk`**: an ask waiting for its answer, in `host.asks`. It keeps the group of its
  `AskTask` open (`group.hold`) until its answer is pushed, in that group too. It comes out once, whichever
  is first of `ok`, `error`, `timeout` and `cancelled`; what comes after is dropped. All but
  `cancelled` push an `AnswerTask`: a cancelled ask was given up by the asker itself, who needs
  no telling. `timeout` and `cancelled` abort its signal.
  - `pending.waitAtMost(timeout)`: has the ask come out as `timeout` when that many milliseconds
    pass. It is called before whoever answers is: that one may answer at once, and settling
    stops the waiting.
  - `pending.answerWith(handler, args)`: has `handler` answer: with what it returns, at once or
    when its promise settles, or with what it throws.
  - `pending.settle(outcome, value)`: returns whether this was the ask's outcome, rather than
    something that came too late.
- **`CancelAskTask(host, asker, name)`**: gives up the waiting asks of that name whose asker has
  the same id.
- **`AnswerTask(host, asker, answer)`**: delivers the `Answer` to the asker, to
  the handler its spec's `AnswerHandler` for that ask has for the outcome. Like a reply, it follows the
  asker if it moved, and isn't run when the asker was removed. `outcome` is `ok`, `error`, `timeout` or `unhandled`
  (nobody answers that ask).

- **`ComponentWatcher(host, address, settled, progress)`**: the `Watcher` of a group a
  component opened: it pushes a `SettledTask` or a `ProgressTask` to that address.
- **`SettledTask(host, to, message, of)`**, **`ProgressTask`**: deliver `message` with the
  report of the group `of`. Like a reply, they follow `to` if it moved, and aren't run when it was removed.

## Example: a save that can be given up

```js
const editorSpec = component({
	name: "Editor",
	model: Schema.Struct({
		pages: new ArrayType(new ComponentType(pageSpec)),
		job: new StringType(),
		left: new NumberType(),
		status: new StringType(),
	}),
}).make({
	on: {
		save: (draft, _args, context) => {
			// saveAll sends "save" to every page; each page asks the scope to store it.
			draft.job = context.sendAt(new AbstractPath([]), new Message("saveAll"), {
				settled: new Message("saved"),
				progress: new Message("saving"),
				timeout: 5000,
			});
		},
		stopSaving: (draft, _args, context) => {
			// The pages not yet told aren't; the stores under way are aborted.
			context.cancelGroup(draft.job);
		},
		saving: (draft, { report }) => {
			draft.left = report.open;
		},
		saved: (draft, { report }) => {
			if (report.id !== draft.job) return; // an earlier save
			draft.job = "";
			draft.status = report.outcome; // "ok", "cancelled" or "timeout"
		},
	},
});
```

## Example: two components that can't see each other

A product and a cart are both in a shop. The product doesn't know there is a cart.

```js
const productSpec = component({
	name: "Product",
	model: Schema.Struct({ id: new StringType(), inCart: new NumberType() }),
}).make({
	on: {
		add: (draft, _args, context) => {
			context.notify(new Message("addToCart", { id: draft.id })); // up
		},
		added: (draft, args) => {
			draft.inCart = args.quantity;
		},
	},
});

const shopSpec = component({
	name: "Shop",
	model: Schema.Struct({
		catalog: new ComponentType(catalogSpec),
		cart: new ComponentType(cartSpec),
	}),
}).make({
	on: {
		addToCart: (_draft, args, context) => {
			// Down to the cart, still as the product's message.
			context.forwardAt(new AbstractPath([new FieldStep("cart")]), new Message("addLine", args));
			context.stopNotification();
		},
	},
});

const placeOrder = new Ask("placeOrder");

const cartSpec = component({
	name: "Cart",
	model: Schema.Struct({ lines: new ArrayType(new ComponentType(cartLineSpec)) }),
}).make({
	on: {
		addLine: (draft, args, context) => {
			// ...adds or increments a line...
			context.reply(new Message("added", { quantity })); // back, to the product
		},
		checkout: (draft, _args, context) => {
			context.ask(placeOrder, { total: draft.total }); // to whoever answers
		},
	},
	answers: [
		new AnswerHandler(placeOrder, {
			ok: (draft, order) => {
				draft.lines = [];
			},
			error: (draft, error) => {
				draft.error = error.message;
			},
		}),
	],
});
```

With `sendAt` in place of `forwardAt`, the cart's reply would come to the shop.

The whole of it is `examples/app/shop.js`.

One consequence of pushing all the hops of a notification at once: what an early hop's handler
asks for runs after the remaining hops, not before the next one.

## Example: only the latest search

```js
const search = new Ask("search");

const searchSpec = component({
	name: "Search",
	model: Schema.Struct({ query: new StringType(), matches: new ArrayType(new StringType()) }),
}).make({
	on: {
		type: (draft, args, context) => {
			draft.query = args.text;
			context.cancelAsk(search); // the one before, if it is still waiting
			context.ask(search, { query: args.text }, { timeout: 1500 });
		},
	},
	answers: [
		new AnswerHandler(search, {
			ok: (draft, found) => {
				draft.matches = found.matches;
			},
			timeout: (draft) => {
				draft.matches = [];
			},
		}),
	],
});

scope.registerAskHandler(search, ({ query }, { signal }) =>
	fetch(`/search?q=${query}`, { signal }).then((response) => response.json()),
);
```

Answers that come back in the other order, or late, or for a search that was removed meanwhile,
are dropped. The whole of it is `examples/app/search.js`.

## Its types

- **`WatchOptions`**: the third argument of `sendAt` and `forwardAt`.
- `TaskHost.push` says whether the task was queued, and a `TaskHost` has `groups`.
- **`Wait`**: how time passes: `wait(milliseconds, callback)` calls `callback` once, that long
  from now, unless what it returns is called first.
- **`TaskHost`**: the host a task runs in: what is said at the top. A `Host` (the
  `host` module's) is one.
- **`Sender`**: who sent a message: a component, by its address, or the host.
- **`AskOutcome`**: how an ask comes out. `"cancelled"` is the one nobody is told of.
- **`HandlerContext<I>`**: `I` is the component handling the message, when whoever is handed the
  context says (a handler of a spec does): what its abstract paths are checked against. Any
  component, when not said.
- `context.ask(ask, args, options)`: an ask that takes no args is asked without them.
