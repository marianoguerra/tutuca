# target/md

A target that shows a component as markdown. Imports `target` and `node`.

A component's views for it are trees of **mdast** nodes
([mdast](https://github.com/syntax-tree/mdast), with GFM's tables, task items and delete). An
element is a node: its tag is the node's type, its attrs are the node's fields, its children are
the node's. `target.mdast` is the tree as mdast, and `target.text` is that printed as markdown.
Neither is read back: the target takes no input.

```js
import { MdTarget } from "./target/md.js";
import { component, defineViews } from "./porcelain/component.js";
import { Schema } from "./porcelain/schema.js";
import { md } from "./porcelain/tags.js";

const { root, heading, list, listItem, paragraph } = md.tags;

const todoSpec = component({
	name: "Todo",
	model: Schema.Struct({ title: new StringType(), done: new BooleanType() }),
}).make({
	renders: { md: listItem({ checked: field("done") }, paragraph(field("title"))) },
});
const listSpec = component({
	name: "TodoList",
	model: Schema.Struct({
		name: new StringType(),
		todos: new ArrayType(new ComponentType(todoSpec)),
	}),
}).make({
	renders: { md: root(heading({ depth: 2 }, field("name")), list(renderEach("todos"))) },
});

const today = listSpec.make({
	name: "Today",
	todos: [todoSpec.make({ title: "Buy milk" }), todoSpec.make({ title: "Call", done: true })],
});
const target = defineViews(new MdTarget(), todoSpec, listSpec);
target.render(today);
target.text; // "## Today\n\n- [ ] Buy milk\n- [x] Call\n"
```

`field`, `$if`, `each`, `render`, `renderEach` and `pushView` work as they do in any view, so a
component renders its children's markdown among its own nodes: their trees are spliced in where
they are rendered.

## The nodes

| Flow | Phrasing | Only in their parent |
|---|---|---|
| `paragraph`, `heading` (`depth`), `thematicBreak`, `blockquote`, `list` (`ordered`, `start`, `spread`), `code` (`lang`, `meta`, `value`), `html` (`value`), `definition` (`identifier`, `label`, `url`, `title`), `table` (`align`) | `text` (`value`), `emphasis`, `strong`, `delete`, `inlineCode` (`value`), `break`, `link` (`url`, `title`), `image` (`url`, `alt`, `title`) | `root`; `listItem` (`checked`, `spread`) in a `list`; `tableRow` in a `table`; `tableCell` in a `tableRow` |

- **Text** in a node that holds phrasing (a paragraph, a heading, a link, a cell) is a `text`
  node, and text next to text is one. Text where flow goes (the root, a list item, a quote) is
  a paragraph of it; there, text that is only spaces is left out.
- A **literal** (`code`, `inlineCode`, `html`, `text`) takes its `value` from its attr, or from
  its text children.
- An attr that is null or undefined is left out of the node: a `listItem` whose `checked` is
  null isn't a task.
- At the top, a `root` is the tree; anything else gets a root around it.

What isn't markdown throws an **`MdError`** saying what and where (`error.location`, the
indexes of the children to it): an element of another dialect, a type mdast doesn't have, a
node where it can't be (a heading in a paragraph), an attr its type doesn't have, text in a
node that holds only nodes.

## Printing

**`toMarkdown(mdast)`** prints it as CommonMark with GFM: blocks a blank line apart, `-` for a
bullet, `1.` for a number, `[ ]` and `[x]` for tasks, what an item holds indented under its
marker, `***` for a break, fences longer than any run of backticks inside, and tables with an
align row. In text, what would mean something else (`*`, `_`, `` ` ``, `[`, `#` or `1.` at the
start of a line, ...) is escaped. A heading and a cell have one line: what is on more is put on
one. An item whose `spread` is false has a list in it right under what is before.

- **`toMdast(tree)`**: a static tree (of `node`) as mdast; **`MdLowering`** does it.
- **`MdPrinter`**: `print(node)`, `blocks(nodes)`, `line(nodes)`, `oneLine(nodes)`, `escape(text)`.
- **`MdKind`**, and **`ParentKind`**, **`LiteralKind`** and **`VoidKind`**: each type of node,
  where it may be, the fields it takes, and how it prints. `kindOf(type)` finds one.

## Its types

- **`MdNode`**: an mdast node. **`MdTags`**: the tags and their attrs, for `porcelain/tags`' `md`.
