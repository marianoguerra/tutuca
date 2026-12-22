# extra/driver

A host and what it is given, joined for a test. Imports `message`, `node`, `path`, `record`,
`schema`, `target`, `tasks`, `util/find`, `extra/component`, `extra/checks`, `extra/environment`, `extra/host`, `extra/lint` and `extra/seeded`.

A test of a component needs a host, the time, someone to answer its asks, something to show
it, and a way to tell what went wrong. A **`Driver`** is all of them, set so that a test says
what happens and when:

- **Nothing runs later.** `send`, `apply`, `fire`, `answer` and `elapse` run what they cause
  before they return; `settle()` does that alone.
- **Nothing is read from the world.** The clock, the ids and the numbers are a `Seeded`'s
  (`extra/seeded`), and time passes when `elapse(milliseconds)` says.
- **What goes out stays to be looked at.** An ask the driver holds waits until the test
  answers it, and what reaches the host is kept.
- **What goes wrong is a problem, not a throw.** A task that failed, what `extra/checks` found
  and lint's errors are in `driver.problems`.

```js
const driver = new Driver(root, { environment, seeded, on, hold });
```

- `environment`: what the root is shown on (`extra/environment`). In `Memory`, which it is
  when none is given, nothing is shown: messages are sent and the root is read. With a `Tree`
  or more, the root is shown on the target it gives, at the start and after each change, and
  its views are linted (`extra/lint`). `driver.level` is its level and `driver.target` the
  target.
- `seeded`: a `Seeded`; one starting at 0 when none is given.
- `on`: the host's own handlers.
- `hold`: the asks (or their names) the driver holds instead of handing them to whoever
  answers. Any other ask goes to its scope's answerer, as always.

| | |
|---|---|
| `driver.root`, `driver.tree` | the root now, and what the target shows of it |
| `driver.send(message, path)` | a message from outside, at a path (the root's when none) |
| `driver.apply(path, name, args)`, `driver.query(path, name, ...args)` | a pure message applied, a query read (`extra/host`) |
| `driver.fire(locator, type, event)` | an event on something shown; on a disabled control it throws |
| `driver.elapse(milliseconds)` | time passes, and what waited for it runs, the earliest first |
| `driver.onTime(callback)` | calls back after each thing that waited for time has run, as time passes; gives how it stops |
| `driver.asked` | the asks waiting for the test: `{ ask, args, path }` |
| `driver.answer(ask, outcome, value)` | the answer to the first of them: `"ok"` and its value, `"error"` and what was thrown, `"unhandled"` (which says the ask's name, as when nobody answers) |
| `driver.received` | the messages that reached the host: what the root notified and nobody stopped, the replies to what the host sent |
| `driver.problems` | what went wrong, in order |
| `driver.records`, `driver.lint` | every `Transition` and `HostEvent`; every issue lint found, warnings too |
| `driver.signature()` | where it is, as a text: the root as plain data, what is asked and what waits for time. Two drivers in the same state say the same: keys are in order, an id the seeded gave is told by where it first appears, and a timer by the time left |
| `driver.stop()` | the end: nothing more is checked or run, and what is shown tells nothing |

```js
import { Driver } from "./extra/driver.js";
import { ByPlaceholder, ByRole, ByText } from "./util/find.js";

const driver = new Driver(makeCart(), { environment: new Tree(makeTarget), hold: [placeOrder] });

driver.fire(new ByPlaceholder("Add one"), "keydown", { key: "Enter", value: "eggs" });
driver.fire(new ByRole("button", { name: "Order" }), "click");
assert.deepEqual(driver.asked, [{ ask: "placeOrder", args: { total: 2 }, path: new Path() }]);

driver.answer(placeOrder, "ok", { number: "A-1" });
new ByText("Ordered: A-1").one(driver.tree);
assert.deepEqual(driver.received, [new Message("orderPlaced", { number: "A-1" })]);
assert.deepEqual(driver.problems, []);
```

## Firing an event

`fire(locator, type, event)` finds the one thing the locator finds (`util/find`; something
already `Found` is taken as it is), and asks the tree what an event of that type sends there
(`node`'s `messageAt`). The message is delivered where it happened (`pathAt`, `host.arrive`),
as a target does it.

- **Who reacts** is the element, or the nearest around it that reacts to that type of event:
  a click on a text in a button is the button's.
- **`event`** is what the event carries, as the view's event args read it: `{ value: "milk" }`,
  `{ key: "Enter", ctrl: true }`, `{ checked: true }`. What reacts gives its own `value` and
  `checked` attrs when the event doesn't say them.
- A reaction for one key takes only that key (`On`), as on a page.
- **Nothing reacting throws**: a test that clicks what does nothing is wrong.

A tree isn't a page: an input doesn't keep what was typed in it unless the component does. An
event that reads the input's value says it: `fire(input, "keydown", { key: "Enter", value:
"milk" })`.

No DOM is involved, so the same test runs with the page's views (in a `TextTarget`) or the
terminal's. A target that takes events of its own (a `DomTarget` on
jsdom) is driven too: what it emits is delivered, and what it causes runs.

## How

The host is a `DrivenHost`, `extra/host`'s with one change: an ask of a name it holds is put
in the queue as a `HeldAskTask`, which waits as an ask does (its time limit, its group) with
nobody answering. `answer` settles what waits. The driver listens to the host, so a task that
throws is a `failed` transition, and attaches a `Checks`, so a broken contract is an issue.

Holding asks until the test answers them is Foldkit's "Commands stay as data until the test
supplies their result".

An ask answered with a promise by its scope isn't waited for: the test awaits it, then calls
`settle()`.

## Its types

- `DriverOptions`: the second argument. `Asked` is an `Ask` or its name.
- `Problem`: a `Transition`, an `Issue` or a `LintIssue`; `String()` of each is a line.
- `HeldAsk`: what `host.held` keeps of each ask it held. `Fired`: what an event carries.
