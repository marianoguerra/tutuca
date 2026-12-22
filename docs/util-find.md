# util/find

Finding things in a static tree, as whoever uses what it shows would name them. Imports
`node`.

A test of a view says "the button called Add", not "the third child of the second". A
**`Locator`** finds elements in a tree (`Text`, `Element`, `PathNode`: what evaluating a view gives)
by what they are to a user: their role, their label, their text. No DOM is needed, and the
same locator finds the same thing in the page's tree and in the terminal's.

| Locator | Finds |
|---|---|
| `new ByRole(role, { name })` | elements by what they are: the `role` attr, or the one the tag has (`button`, `a` is a link, `input` a textbox or what its `type` says, `h1` a heading, `li` a listitem, ...). `name` narrows it to the one called so: by its label, or by its text |
| `new ByLabel(text)` | a control by its label: its `aria-label`, the `label` that names it (`for`), or the `label` it is in |
| `new ByText(text)` | the innermost element that shows a text |
| `new ByPlaceholder(text)` | the one with that `placeholder` |
| `new ByAttr(name, value)` | the ones with an attr, or with it at a value: the way out when nothing a user sees says it (`data-id`) |
| `new ByTag(tag)` | the ones of a tag |
| `new Within(outer, inner)` | what `inner` finds inside what `outer` does |
| `new Nth(locator, index)` | one of what a locator finds, by its place among them: the first is 0 |

A text asked for is a string, the same as what is shown once runs of space are one, or a
`RegExp`.

- **`locator.all(tree)`**: everything it finds, in the order it is shown, each a `Found`.
- **`locator.one(tree)`**: the one it finds. None, or several, throws, and says what it looked
  for: `2 things shown are the button "Remove", not one`.
- **`elementsIn(tree)`**: every element of a tree, each a `Found`. **`disabledAt(tree, location)`**:
  the disabled control there or around it, which takes no event, or null.
- **`Found`**: the `node`, and its `location` from the tree it was looked for in, which is what
  `node`'s `nodeAt`, `pathAt` and `messageAt` take: where the thing is in the root, and what
  an event there sends.
- **`shown(text)`** and **`isSaid(text, asked)`**: text as it is shown (runs of space are one,
  and none at the ends), and whether it is what was asked for. The text of a node is `node`'s
  `textOf`. **`quoted(asked)`** is a value as an error or a title says it: a pattern as it is
  written, the rest as JSON.

```js
import { pathAt } from "./node.js";
import { ByRole, ByTag, Within } from "./util/find.js";

const remove = new Within(new ByTag("li"), new ByRole("button", { name: "Remove" }));
const [first] = remove.all(target.tree);
pathAt(target.tree, first.location); // .items[0]
```

A locator of one's own is a subclass that says which elements it `takes(found, all)` and what
it is called (`toString`).

Its roles and names are the common ones, read from the tree alone: what a stylesheet hides, an
`aria-labelledby`, or a role a browser works out from more than the tag isn't known here.

This is close to Testing Library's queries and Foldkit's locators, over the tree rather than
the DOM.

## Its types

- `Asked` is a text asked for: `string | RegExp`.
- A `Found`'s `node` is an `Element`: locators find elements, never a text or a path node alone.
