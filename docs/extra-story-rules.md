# extra/story-rules

What holds over a whole run, as data. Imports `util/find`, `extra/host`, `extra/vocabulary`,
`extra/environment` and `extra/story-acts`.

A **`Rule`** is said of a run: `start(stage)` gives a monitor, which is told of each step and
of the end, and remembers no more than its `state`. A monitor whose
`end` lets time pass says `passesTime`, and is asked after the others.

| Rule | Says |
|---|---|
| `new Always(claim)`, `new Never(claim)` | at the start and after every step |
| `new LeadsTo(from, to, within)` | once `from` holds, `to` does: within `{ steps }` (a step that changes nothing isn't one), within `{ ms }` of the driver's clock, or by the end of the run, once what waits for time has run. A run that ends before a deadline in `ms` is judged as if that time had passed, and none is judged at its end while an ask waits |
| `new OnlyAfter(claim, earlier)` | `claim` holds only once `earlier` has |
| `new CanAlways(claim)` | from wherever a run is, something can be done that leads to it: told by `extra/explore`, from every run |
| `new Agrees(other, view)` | the same done to another start leaves both the same, as plain data or by a named view. With no other, done twice: a handler that reads the world itself is told |
| `new Handled()` | nothing sent is left unhandled |
| `new EndsClean()` | nothing waits at the end: no ask, no timer |

There is no "next" and no "the step before": both mean something else when a step that
changes nothing is put in.

## Its types

- `Monitor` and `Stage`: what a rule gives and is given. `Within`: the deadline of a `LeadsTo`.
