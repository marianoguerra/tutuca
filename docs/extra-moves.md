# extra/moves

What can be done next from where a driver is, chosen with choices. Imports `record`, `path`,
`message`, `node`, `util/find`, `extra/schema`, `extra/describe`, `extra/vocabulary`,
`extra/story-acts` and `extra/story`.

A story says what is done. A **move** says what could be: `move.next(driver, choices, values,
names)` gives an action of `extra/story` (a `Sends`, a `Fires`, an `Answers`, an `Elapses`)
for where the driver is now, or null when it has nothing to do there. What it chooses it
chooses with a `Choices` (`extra/choice`), so one method serves a run at random, every run
there is, and a run made again.

| Move | Gives |
|---|---|
| `new Messages(specs)` | a message to a component of the root, with args of the type its spec says (`extra/describe`). Only a message whose spec says the type of its args is sent. `specs` names the specs it sends to: every one, when null |
| `new Events(types)` | an event on something shown that reacts to it, with what the reaction asks for (a key) and what the element would carry (a text no longer than its `maxlength`, a number within its `min` and `max`, one of its options, checked or not). `types` names the events it fires |
| `new Answering()` | the answer to an ask that waits: ok, with a value of the type the ask says (nothing, when it says none: say what an ask gives, with `uses`, for its answers to be explored), an error, or nobody answering |
| `new Time()` | time passes, until the first thing that waits for it is due |
| `new Weighted(moves, weights)` | one of several, each as likely as its weight says. One with nothing to do leaves it to the next |
| `new When(claim, move)` | a move, only where a claim holds |
| `new NamedMove(name)` | a function of the names, under `moves`: `(driver, choices, values) => action or null` |

An event is fired on a locator that finds its element again as whoever uses it would name it
(`util/find`): by its label, its placeholder or its text, and by its place among those of its
tag when none of those tells it apart. So what was found by a move reads as what was written
by hand: `clicks(byText("Order"))`. A drag isn't made: where it lands is read from a page.

- **`movesAt(level)`** is what is done to something nobody said the moves of: events when it
  is shown, messages when it isn't, with answers and time.
- **`componentPaths(root)`** is every component in a root with the path to it.
- **`MOVE_KINDS`** are their kinds (`extra/vocabulary`): a move is data, as an act is.

## Its types

Each move's `next` takes the driver, the choices, the values and the names, and gives an
`Action` or null.
