# extra/explore

A book's rules, tried on runs nobody wrote: at random, and every way. Imports `record`,
`extra/schema`, `extra/host`, `extra/choice`, `extra/values`, `extra/vocabulary`,
`extra/environment`, `extra/story-acts`, `extra/story-rules`, `extra/story` and `extra/moves`.

A story is one run somebody wrote. A book's rules are said of every run, so an
**`Explorer`** makes others: from where each story starts and from where it ends, it does what
the book's moves say can be done (`extra/moves`), and each run is checked by the same rules a
story's is. What it finds is a `Run`, as a story's is: it reads as a story, is kept as data,
and is run again.

```js
import { check } from "./extra/explore.js";

const report = check(cartBook, { explore: { random: { runs: 200 }, exhaustive: { depth: 6 } } });
report.verdict; // "ok", "broken" or "error"
console.log(String(report));
// Cart: broken, at tree
//   ✓ an order is placed
//   exhaustive: 41 states, then
//   Cart › explored
//     1. fires click on the text "-": ok
//     2. fires click on the text "-": failed: always holds: no count is below zero: it doesn't hold
```

- **`check(book, { environment, names, explore, size })`** runs the book's stories and explores
  it as `explore` says, each when it is said: `random`, `exhaustive`, `anywhere`. With no
  environment it runs on the tree the book's names say how to show, and in memory when they
  say none. It needs no page, no browser and no test runner: it is the whole of what tells
  whether a book holds.
- It gives a **`Report`**: the `level` it ran at, the `stories`' runs, the `explorations`, the
  `coverage`, what is `missing` of it, how many acts were `skipped` for needing more than the
  level, and a `verdict`. `String(report)` is the lines above.

## How it explores

**`new Explorer(book, { environment, names, size })`**, then:

- **`random({ seed, runs, steps })`**: `runs` runs, each of `steps` things done at most. The
  first that fails is made as simple as can be (`extra/choice`): fewer acts, then simpler
  ones. The same seed finds the same. `explorer.replay(choices)` is the run choices make.
- **`exhaustive({ depth, states })`**: every state within `depth` things done, `states` of them
  at most, each reached once, the nearest first: the first failure found is the shortest
  there is. Values are small ones (`extra/values`), so that there are few enough. It says
  whether it saw every state there is (`complete`).
- **`anywhere(spec, { seed, runs, steps })`**: runs that start from any instance of a spec the
  types allow, and not only from where a story leads. What holds then holds whatever came
  before. A failure found there may start where nothing leads, so a way to where it started is
  looked for from the stories: `reachable` is in how many acts one was found, and false when
  none was, which says that something that always holds is unsaid.

Each gives an **`Exploration`**: its `mode`, how many `runs` and `states`, and the `failure`,
a `Run`, or null.

Two states are the same when the driver's signature is (`extra/driver`) and every rule
remembers the same: two ways to one state are two when a rule tells them apart ("only after").
A state past the book's `bounds` is looked at, and nothing is done from it.

What one run can't tell is told from every run, and so only every way:

- `canAlways(claim)` is broken at a state from which nothing that can be done leads to the
  claim.
- `leadsTo(from, to)` with no time said is broken where nothing more can be done and it never
  did, and where what can be done goes round without getting there. What is done and changes
  nothing is no step. At random it isn't judged: a run that merely stops says nothing.

What is judged at the end of a run (`endsClean`) is judged at random and in a story, and not by
every way: a state passed through is no end.

Runs that start `anywhere` count for no coverage: what they do may be where no story gets to.

## Coverage

A **`Coverage`** says, by the name of each spec, the `messages` it handled and the `fields`
that changed, over every run of a check. `coverage.missing(cover)` is what never happened, a
line each (`Todo.rename was never handled`). A book that says `cover: "messages"` or
`"fields"` is broken while something is missing: a rule that nothing exercises holds for no
reason.

## As data

**`VOCABULARY`** is everything a story, a book, a move and what is found of them is made of
(`extra/vocabulary`): `VOCABULARY.said(report)` is what a page shows and what is kept, and
`VOCABULARY.read` gives it back. **`Drawn(spec, choices, size)`** is the start of a run from
anywhere: an instance made from choices.

It takes from Bombadil that what is on the page says what can be done, and that what is found
is the shortest; from Typed TLA+ that what a rule remembers is part of the state, that a
bound prunes and doesn't hide, and that what leads where is judged on the whole graph.

## Its types

- `ExplorerOptions`, `RandomOptions`, `ExhaustiveOptions`, `CheckOptions`.
- `From`: where a run starts and what led there. `ExplorationMode`, `ExplorationSaid`,
  `ReportSaid`.
