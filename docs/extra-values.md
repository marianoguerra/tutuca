# extra/values

Values made from choices, as the components say what they take. Imports `extra/choice` and
`extra/component`.

A component says the type of each field and of each message's args. **`Values`** makes a
value of a type, and an instance of a spec, from a `Choices` (`extra/choice`): the same
choices make the same value, lower ones a simpler one (a shorter text, a number nearer zero, an
emptier list), and a small type has few enough to go through every one.

```js
import { Choices } from "./extra/choice.js";
import { Values } from "./extra/values.js";

const values = new Values({ scope, size: "wide" });
values.value(new StringType({ checks: [new MaxLength(6)] }), Choices.random(1));
values.instance(todoSpec, Choices.replay([])); // the simplest todo there is
```

- **`new Values({ scope, size })`**: `scope` is where the components are, and what instances
  are made in. `size` is one level, `"small"` or `"wide"` (`VALUE_SIZES`):

  | | texts | numbers | lists | made again |
  |---|---|---|---|---|
  | `"small"` | of `a` and `b`, 2 long at most | -1, 0, 1 | 2 long at most | never |
  | `"wide"` | of letters, digits and marks, 8 long at most | within 1000 of zero | 3 long at most | 20 times |

  Small is what is gone through every way, wide what is tried at random. What a size says can
  be said apart: `maxDepth`, `maxLength`, `textLength`, `numberRange`, `letters`, `tries`.
- **`values.value(type, choices)`** is a value the type is valid for. A type is told by its
  `kind`, so `schema`'s and `extra/schema`'s are made alike, and what narrows one is read
  from its checks: a length, a bound, a pattern. What making can't follow (a filter) is met by
  making again, `tries` times, and then the run is given up with a `Discard`.
- **`values.instance(spec, choices)`** is an instance of a spec made in the scope, each field
  valid, whose invariants hold. What holds itself ends: past `maxDepth` it is made with its
  defaults.
- `values.specs` is the components of the scope by name, and `values.specNamed(name)` one.

## Its types

- `ValueSize` is `"small"` or `"wide"`. `ValuesSaid` is what a `Values` is made from.
