# util/walk

Going over everything a view holds, without evaluating it. Imports `node` and `view`.

A view can be read before there is a component to show: which class names it uses, which
messages it sends, which fields it reads. A **`Walker`** visits every part of a view and, by
default, goes on into what the part holds. A subclass overrides the visits it cares about and
calls `super`'s to go on.

An expression that reads the component can't say what it will give: `new Field("itemClass")`
is a name, not a class. **`Among(source, values)`** is that expression with what it may give
said beside it:

- Evaluated, it gives what `source` gives. A value that isn't among `values` throws: the list
  is what is true.
- Read without evaluating, its `parts()` are the source and each of the values, so a walker
  meets them.

```js
li({ class: new Among(new Field("itemClass"), ["", "completed", "editing"]) }, ...);
```

A view is a tree of elements, path nodes, texts, expressions (`ViewExpression`) and everything else, which
is already what it is: a string, a number, null, a message.

| Method | Visits | By default |
|---|---|---|
| `visit(part)` | any part | calls the one below for what the part is |
| `element(element)` | an `Element` | `attr`, `event` and `child` for each of its own, in that order |
| `attr(element, name, value)` | an attr's value | visits it |
| `event(element, type, value)` | what the element does with a type of event: a message, a reaction, or several | visits it |
| `child(element, child)` | a child | visits it |
| `pathNode(pathNode)` | a `PathNode` | visits its children |
| `text(text)` | a `Text` | `constant` of its value |
| `viewExpression(viewExpression)` | an expression | visits its `parts()` |
| `list(parts)` | a list (the reactions under one event type) | visits each |
| `constant(value)` | anything with nothing to go into: a string, a number, null, a message | nothing |

What a part is, is its class. A walker that cares about one expression asks `instanceof`
in `viewExpression`.

**`walkViews(target, walker)`** visits every view of every component a target has; a walker
with a `view(spec, viewName, view)` method is handed each instead.

```js
import { Send } from "./view.js";
import { Walker, walkViews } from "./util/walk.js";

// The names of the messages the views of a target send.
class Sent extends Walker {
	names = new Set();
	viewExpression(viewExpression) {
		if (viewExpression instanceof Send) this.names.add(viewExpression.name);
		super.viewExpression(viewExpression);
	}
}
const sent = new Sent();
walkViews(target, sent);
sent.names; // Set { "inc", "dec", "remove", "add" }
```

## What the views give it

One method: `ViewExpression.parts()`, the parts an expression holds, in order (`docs/view.md`).
Elements, path nodes and texts need nothing: what they hold is in their fields.

## Its types

- `WalkedElement` and `WalkedPathNode` are an element and a path node of a view: what they hold is any
  part of one (`Element<unknown, unknown>`, `PathNode<unknown>`).
- `Walker` declares `view?(spec, viewName, view)`, optional: a walker that has it is given each
  view of a target by `walkViews`, instead of visiting it.
- `Viewed` is what `walkViews` needs of a target: its `views`, of each component, by name.
