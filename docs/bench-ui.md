# bench/ui

A bench, as components: what a subject says of itself, shown, and what is done to it, asked.
Imports `component`, `porcelain/component`, `porcelain/message`, `porcelain/tags` and
`porcelain/schema`.

Its state is only data: what [`Subject.said()`](bench-subject.md) gives, and which panel is
open. It does nothing to the subject itself. Each thing done is an ask, `BenchAsk`, which
whoever has the subject answers with what the subject says after. So a bench is an app as any
other: it runs on a driver in memory, it is tested by its own stories
(`tests/bench-ui.test.js`), and an agent can use it with no browser.

- **`benchSpec`**: the bench.
- **`storyRunSpec`**: a story as it ran. Pressing its title puts it on the stage.
- **`storybookSpec`**: a list of books and a bench for the one open.
- **`benchSpecs`**: all three, to give an app the views of.
- **`benchScope(specs)`**: a scope with them, or with those given. A root that asks is made in
  one, since who answers an ask is said in the scope its root was made in.
- **`BenchAsk`**: `bench/Do`, `{ op, args }`, answered with a `SubjectSaid`.
- **`BENCH_TABS`**: the names of the panels.
- **`paletteStyles`**: the page's colours and faces, under the names the styles of a bench and
  of a playground use.
- **`benchStyles`** and **`placeStyles`**: how it looks, and what each app it shows starts
  from before its example's own styles.

```js
import { Subject } from "./bench/subject.js";
import { BenchAsk, benchScope } from "./bench/ui.js";
import { answer, registerAnswerers } from "./porcelain/app.js";

const root = benchScope().make("Bench");
registerAnswerers(root, [answer(BenchAsk, ({ op, args }) => subject.perform(op, args))]);
// Sent `subject { stage: 1 }`, it looks at what is on it.
```

## The panels

A panel is there when what it shows is.

| Panel | Shows |
|---|---|
| Stage | the subject: on a page, in a `<tutuca-app>` named `stage N`; below that, as text. Above it the story shown (a list, when there is more than one), the acts taken (start again, back, next, all), whether time passes and whether asks are held. Below it what waits for an answer (answered, failed, or left to nobody, by hand), what waits for time, and the run, act by act |
| Stories | each story of the book as it ran, when the book has some |
| State | the rules and what each remembers, the root as data, and the run so far as the source of a story |
| Records | what the host recorded |
| Explore | exploring at random and every way, what each found, keeping it as a story, and what the stories cover and never did |
| Lint | what lint found |

While another panel is looked at the stage is hidden, not gone.

## What it is told, and what it asks

| It takes | Then |
|---|---|
| `subject { stage }` | another subject is on it: the place is asked for again, and it looks |
| `look {}` | it looks: the subject changed with nobody asking (an event on the page, time) |
| `failed { why }` | why is shown, until something is done |

Everything else it takes is from its own view, and asks `BenchAsk` with the `op` of the same
name ([what a subject can be asked](bench-subject.md#what-it-can-be-asked)).

`storybookSpec` takes `listed { books }`, each `{ title, src }`, and notifies
`bookWanted { src }` for the first and for each one opened.
