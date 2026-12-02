# extra/to-html

A tree as HTML text, for looking at one and comparing two, and the plainest target, which
keeps the tree so. Imports `node` and `target`.

- **`toHTML(tree)`**: a `Text` is its value, escaped; an `Element` its tag, attrs and children;
  a `PathNode` only its children. `PathNode`s and events leave no trace.
- An attr that is `false`, `null` or `undefined` is left out, and one that is `true` is written
  bare (`hidden`). An attr with a dash in its name (`aria-pressed`, `data-open`) is written
  `"true"` or `"false"`: there both are values, not a presence and an absence.
- An attr named as the DOM's property is written as its attribute: `className` as `class`,
  `htmlFor` as `for`.

```js
import { toHTML } from "./extra/to-html.js";
import { html } from "./porcelain/tags.js";

const { label } = html.tags;
toHTML(label({ className: "big", htmlFor: "name", "aria-hidden": false, hidden: false }, "Name"));
// <label class="big" for="name" aria-hidden="false">Name</label>
```

- **`TextTarget(name = "text")`**: a `Target` whose `display(tree)` sets `target.text` to
  `toHTML(tree)`. It takes no input, so it never calls `onMessage`; its tree is still in
  `target.tree`, for `pathAt` and `messageAt`.

```js
import { TextTarget } from "./extra/to-html.js";
import { html } from "./porcelain/tags.js";
import { Field } from "./view.js";

// counterSpec as in component.md
const target = new TextTarget();
target.define(counterSpec, { main: html.tags.span({}, new Field("count")) });
target.render(counterSpec.make());
target.text; // <span>0</span>
```

They are an extra and not part of `node` or `target`: a page has the DOM target and a terminal
the TUI's, and nothing in the modules needs a tree as HTML. They are what the tests and the
docs look at trees and show components with, where a target is needed and a DOM is not.
