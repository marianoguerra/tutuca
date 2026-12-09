# extra/environment

What a run is shown on, as one level. Imports nothing.

A component can be run with nothing shown, shown as a tree, shown in a page, or shown in a
browser. Each gives all the one before it does, so what a run is given is one level
(`LEVELS`), and what is done or expected says the least it needs:

| Level | Given | What it adds |
|---|---|---|
| `"memory"` | `new Memory()` | state, messages, queries, asks, time |
| `"tree"` | `new Tree(makeTarget)` | what is shown, events on it, lint of its views |
| `"dom"` | `new Dom(window, makeTarget)` | a page: focus, what the controls keep, events of its own |
| `"browser"` | `new Browser(page, window, makeTarget)` | what is laid out and drawn |

- An **`Environment`** says its `level` and gives a `target()` for each run, a new one each
  time: `makeTarget()` gives it with its views defined, and is given the window when there
  is one.
- **`reaches(level, needed)`**: whether a level has all another needs.
- Nothing is imported: a window (jsdom's, happy-dom's) and a page are given by whoever has
  them. So what runs in memory or as a tree needs nothing installed, and a run asks for no
  more than what it does needs.

A `Driver` takes one (`extra/driver`), and a story's run says what it ran at
(`extra/story`): an act that needs more is left out, saying what it needs.

## Its types

- `Level` is one of the four. `MakeTarget` is what gives a target.
