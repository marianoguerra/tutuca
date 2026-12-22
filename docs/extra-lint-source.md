# extra/lint-source

What the text of a function says of what it does. Imports nothing.

A handler is a function, and nothing says what it reads: what can be told without running it is
in its text (`String(run)`). A function that hides what it does, or calls another that does it,
isn't found.

- **`worldReadsIn(run)`**: the calls in it whose results differ between runs (`Date.now()`,
  `Math.random()`), each `{ call, instead }`, with what a handler's context has for it.
- **`assignsToThis(run)`**: whether it assigns to a field of `this`, which a query may not.
- **`contextUsedBy(run)`**: what it calls its context, its third parameter, when it does more with
  it than `make`; null when it doesn't, or when the parameter is taken apart where it is received.
