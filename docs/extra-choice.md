# extra/choice

What a run chose, as a list of numbers: tried at random, every way, and again. Imports
`extra/seeded`.

Something made at random is made from choices: which message, which of its values, how long a
list. A **`Choices`** gives each as a number from 0 up to what was asked for, and keeps them.
The list it kept is all there is to the run: given again it makes the same run, a shorter or
lower list makes a simpler one, and every list there is makes every run there is. So trying at
random, making a failure simple, searching every way and running something again are one
thing, told apart by where the numbers come from.

- **`Choices.random(seed)`**: numbers that follow from a seed (`extra/seeded`).
- **`Choices.replay(list)`**: the numbers of a list. One too high for what is asked is the
  highest there is, and past the end of the list each is 0: any list is a run.
- `choices.pick(n)` is a number from 0 up to n, never n. `int(min, max)` is a whole number,
  both included, `of(items)` one of a list, `bool()` true or false. Each takes one number.
- `choices.taken` is the numbers so far, and `choices.sizes` what each was chosen from.
- **`Discard`** is thrown to give a run up: what was made isn't something to try.

```js
import { Choices, trial } from "./extra/choice.js";

const failure = trial((choices) => {
	const list = [];
	for (let i = choices.int(0, 6); i > 0; i -= 1) list.push(choices.int(0, 100));
	if (list.some((n) => n >= 50)) throw new Error(`too high: ${list}`);
});
failure.choices; // [1, 50]: one number, the lowest that is too high
```

- **`trial(body, { seed, runs, tries })`** runs `body(choices)` `runs` times, each with numbers
  of its own. A body that throws has failed. It gives null when none did, and a **`Failure`**
  for the first that did, made as simple as `tries` runs can make it: its `choices`, the
  `error` they give, the `seed`, and `run`, which of the runs failed first. When every run was given up it
  throws: nothing was tried.
- **`mustHold(body, options)`** is `trial`, throwing what was found.
- **`shrink(list, fails, { tries, marks })`** is how a list is made simple: parts of it are
  left out, then each number is lowered. `fails(list)` gives the numbers the list really took
  when it still fails, and null when it doesn't. A body that chooses a different amount for
  each thing it does says where each begins with **`choices.mark()`**: those parts are left
  out whole first (`marks`, and the `marks` of what `fails` gives), since a number taken out
  of the middle of one leaves the rest to mean something else. A walk marks each step. **`isSimpler(a, b)`**: shorter, or as long and
  lower where they first differ.
- **`runWith(body, list)`** runs a body on a list: `{ choices, marks, value, error, discarded }`.
- **`every(body, { most })`** goes through every way a body can choose, in the order of its
  choices, and gives `{ choices, value }` for each: a generator, so that it can be stopped.
  What is chosen later may depend on what was chosen before.

A list of numbers is what Hypothesis makes its values from, and for the same reason: what
makes a value needs to say nothing of how it is made simpler, and nothing made is ever one its
maker wouldn't make.

## Its types

- `TrialOptions`, `Ran` (what `runWith` gives) and `Way` (what `every` gives).
