# bench/subject

What a bench has on it: an example, live, and what it says of itself as data. Imports `record`,
`message`, `deliver`, `extra/to-html`, `extra/environment`, `extra/story-acts`, `extra/story`,
`extra/explore`, `porcelain/app`, `porcelain/story` and `bench/example`.

A `Subject` is one run on one [`Driver`](extra-driver.md). The acts of a story are taken one
at a time, forwards and back, and whatever is done by hand (an event on what is shown, a
message, an answer, time let through) is an act too. So what was done reads as a story, runs
again, and is kept as one. Beside the run, the example's book is checked and explored.

Nothing here needs a page. It shows on the [environment](extra-environment.md) it is given,
the tree of the example's views unless said, and what it says of itself is plain data. An
agent, a test and a page all use it the same way.

```js
import { exampleOf } from "./bench/example.js";
import { Subject } from "./bench/subject.js";

const subject = new Subject(exampleOf(await import("./examples/counters/stories.js")));
subject.start();
subject.perform("back").cursor; // one act fewer taken
subject.perform("send", { name: "add", args: {} }).text; // what is shown now, as text
subject.perform("explore", { mode: "exhaustive" }).explorations;
subject.source; // the run so far, as the source of a story
subject.leave();
```

- **`new Subject(example, { environment, live, requestTurn })`**: `environment` is what the
  run under way is shown on. `live` says whether time passes by itself (`tick`), and whether
  asks go to whoever the example says answers them once the acts are done. `requestTurn(run)`
  is how what comes later (a promise's answer) gets its turn.
- **`start(title, { root, upTo, changes })`** puts a story on it, every act taken, or `upTo`
  of them. With `root` it goes on from there, with no acts of its own
  ([`example.start`](bench-example.md#carrying) gives one carried from another run).
- **`step()`, `back()`, `play()`, `restart()`** move through the acts. Going back runs the
  acts again from the start: a run is determined by its acts, so there is nothing to undo.
- **`did(act)`**: something is done by hand. It takes the place of what was after it.
  `answer(ask, outcome, text)`, `elapse(ms)` and `letPass()` are acts made short.
- **`tick(ms)`**: so much time passed in the world. It says whether anything changed. The
  time is an act once what waited for it is due; while nothing waits, none passes.
- **`explore(mode)`** and **`keep(mode)`**: the book explored at random or every way
  ([`explore`](extra-explore.md)), and the run it found kept as a story and put on.
- **`said()`**: all of it as data (`SubjectSaid`).
- **`perform(op, args)`**: one of the above by name, answered with `said()`. It is what a
  bench's ask is answered with ([`ui`](bench-ui.md)).
- **`runSaid(run)`** and **`issueSaid(issue)`**: a `Run` and a `LintIssue` as plain values.
- **`Given(root)`**: a start that is a root already made.

## What it can be asked

| `op` | `args` | Does |
|---|---|---|
| `look` | | nothing: what it says now |
| `start` | `{ title }` | another story |
| `step`, `back`, `play`, `restart` | | through the acts |
| `send` | `{ name, args }` | a message to the root |
| `act` | `{ act }` | any act, as data ([`vocabulary`](extra-vocabulary.md)): `{ $: "Fires", … }` |
| `answer` | `{ ask, outcome, text }` | answers what waits: `ok` with `text` read as JSON, `error`, `unhandled` |
| `letPass` | | time, until the first thing that waits for it |
| `elapse` | `{ milliseconds }` | so much time |
| `live`, `holding` | `{ on }` | whether time passes by itself, and whether every ask waits to be answered by hand |
| `explore` | `{ mode }` | `random` or `exhaustive` |
| `keep` | `{ mode }` | what that exploration found, as a story |

## What it says

`said()` gives `titles`, `shown`, `level`, `cursor`, `acts` (each `{ text, outcome, why }`,
`pending` when not taken yet), `ok`, `broken`, `source`, `text` (what is shown, below `dom`),
`state`, `records`, `asked`, `timers`, `now`, `rules` (each with what it remembers and
whether it is broken), `stories`, `covered`, `missing`, `explorations`, `issues`, and
`carried`, `changes`, `live`, `holding`.

## Which asks wait

An ask nobody answers always waits to be answered by hand. One somebody answers (said in
the scope the root was made in, or with the example's `asks`) is answered by them, unless the book holds it or an act of the story
answers it and acts are left to take. With `holding` on, every ask waits.

## What it doesn't do

- **An example with no book** is one story, its root as it is, with no rules and nothing to
  explore but what its messages declare.
- **It keeps the last 200 records** in what it says. The driver has all of them.

## Its types

`SubjectSaid`, `ActSaid`, `RunSaid`, `IssueSaid`, `SubjectOptions`, `StartOptions`.
