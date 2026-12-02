# target/vdom

A virtual DOM to read. Imports nothing, and knows nothing of the rest of Tutuca.

It is written to be understood before fast: no shapes, no templates, no caches, and one thing
done for time alone, finding the children of a long list (below).

## Vnodes

A vnode describes a DOM node.

- **`VText(text)`**, **`VComment(text)`**: each a vnode of one DOM node that holds only text
  (`VCharacters`); the subclass says which node that is.
- **`VElement(tag, ns, attrs, children, key = null)`**: `ns` is the namespace it is created in,
  null for HTML.
- **`VFragment(children, key = null)`**: a group with no DOM node of its own. Its children's
  nodes sit among those of the fragment's siblings. A key says which group it is.

A `key` says, among siblings, which one this is. Without a key, position says it.

**A vnode holds no DOM.** It is a value that says what should be there, and nothing in it
changes once it is made. So the very same vnode may be in the list before and in the list
after, and in two places of one list: each place has DOM nodes of its own. Which DOM nodes are
a vnode's is read from the page: the old vnodes and the DOM that is there agree, node for
node, and `vnode.domCount` says how many of them one stands for (1, or for a fragment those of
its children).

Each kind of vnode says how its DOM is built (`vnode.create(document)`, which gives the nodes)
and how the DOM of an old vnode of its kind, one it was paired with, becomes its own
(`vnode.patch(document, domNodes, old)`, given the old one's nodes, which gives its own).
`create` builds the node, and for an element everything in it, and doesn't put it anywhere.

## mount and morph

- **`mount(document, container, children)`**: empties the container and builds the DOM the
  vnodes describe.
- **`morph(document, container, oldChildren, newChildren)`**: changes the DOM that `oldChildren`
  made into what `newChildren` describe, touching as little as it can. `oldChildren` must be the
  vnodes that made the DOM that is there, and the container must hold nothing else.

The one thing it guarantees, and what its tests check on hand-written cases and on 300 pairs of
random trees: **after `morph(old, new)`, the container holds what `mount(new)` would give.**

Why bother, when `mount` gives the same? Because a DOM node holds things no vnode says: the
focus, the caret, the scroll, what the user typed. A node that isn't touched keeps them.

## How morph works

For one list of children, in the order the code does it:

0. **Split** (`split`). The DOM nodes of the old list are shared out among its vnodes, in
   order, each taking as many as it stands for.
1. **Pair** (`pair`). Each new vnode looks for an old one to reuse. First, every new vnode
   that is the very same object as an old one takes it. Then the rest: with a key, the old one
   of its kind with that key; without, the first old one of its kind, without a key, that
   nobody took. A vnode's `kind` is what it has to share with another to take its DOM: which
   of the four it is, and for an element its tag and namespace.
2. **Remove.** The DOM of the old vnodes nobody took goes.
3. **Patch or create** (each vnode's own `patch` and `create`). A vnode paired with itself is
   done: what it describes is there, and nothing in it is looked at. One paired with another
   updates that one's DOM: a text's data, an element's attrs that differ and, by this same
   procedure, its children. An unpaired one is built. Steps 0 to 3 are `reconcile`: it gives
   the DOM nodes of the new list, in order, and the DOM of the old vnodes that weren't reused
   is gone. The nodes are not yet in order on the page.
4. **Place** (`place`). Walk those nodes with a cursor over the parent's DOM. A node already at
   the cursor is left alone. Any other is put there: moved with `moveBefore` if it is already on
   the page and the browser has it, inserted with `insertBefore` if not (`putBefore`).
   `moveBefore` only moves within one connected tree, so a node just made, or a container not on
   the page, is inserted.

**How an old vnode is found** is the one thing here that is about time. A `Reusable` holds the
old children and gives them out one at a time, `takeSame(vnode)` and `takeAlike(vnode)`.
Looking through them for each new child is the whole of what pairing means, and would take the
square of the list's length (2000 items: four million looks at every update), so it first
notes where each child is, by the very vnode it is and by its kind and key (`Places`: places in
the list, taken in order), and then finds each without looking. A test checks the pairs it
gives against those of looking.

Removing before placing is what leaves most nodes where they are. Delete the first of three
items, and the other two are already in order: nothing moves.

**A moved node keeps its state only where the browser has `moveBefore`.** `insertBefore` on a
node already on the page takes it out and puts it back, and that loses its focus, caret and
scroll; `moveBefore` moves it with them. Which node moves is still the simple walk's choice (for
two rows swapped, the second one moves), so without `moveBefore` a focused row that is moved up
loses its focus. Chrome has it; Firefox has it from 144 by caniuse (other tables still say no);
Safari and jsdom don't, so the tests here take the `insertBefore` path except where they give
it one.

A fragment does steps 0 to 3 for its own children and leaves step 4 to whoever morphs the
element they are all in, since that is where their nodes are.

**The very same vnode is what lets a subtree be skipped.** Whoever makes the vnodes and gives
again the one it gave before (`extra/lowering`) has that part of the page left as it is: not
compared, not written. That includes `value` and `checked`, which a new vnode saying the same
would be compared with what the element has now.

## Attrs

An attr is set as a **property** of the element when the element has one of that name, and as
an **attribute** otherwise.

- A property takes what isn't text (`disabled: true`, `indeterminate: true`, `maxLength: 5`),
  and is what the element goes by once it is there: for `value` and `checked` the attribute is
  only where the property starts.
- An element outside HTML (svg, mathml) has attributes only: its properties aren't plain values.
- A few names are properties and are set as attributes all the same, because the property is
  read-only or takes something other than what is written: `width`, `height`, `href`, `list`,
  `form`, `tabIndex`, `download`, `rowSpan`, `colSpan`, `role`, `popover`. (`form` and `list`
  take something else; others say the same thing in other units.)
- **`className` and `htmlFor`** are the property names of `class` and `for`. Both spellings
  work in HTML; when the attr goes, it is the attribute `class` or `for` that is removed. In
  svg only `class` works.
- Off is `false`, `null` or `undefined`: a property goes back to nothing (`false` for one that
  is true or false, `""` for the rest) and its attribute is removed. An attribute is removed,
  and `true` sets it empty, except under a name with a dash (`aria-pressed`, `data-open`),
  where `true` and `false` are written as `"true"` and `"false"`: there both are values.
- `value` and `checked` are compared with what the element has now, which the user may have
  changed, and set only when they differ: setting an input's value moves its caret. Every other
  attr is compared with what the vnode before said.

## Example

```js
import { morph, mount, VElement, VFragment, VText } from "./target/vdom.js";

const item = (id, text) => new VFragment([new VElement("li", null, {}, [new VText(text)])], id);

const first = [item(1, "milk"), item(2, "eggs"), item(3, "tea")];
mount(document, list, first);
const eggs = list.children[1];

const second = [item(2, "eggs"), item(3, "green tea")];
morph(document, list, first, second);

list.children[0] === eggs; // true: the same node, not moved
list.children[1].textContent; // "green tea": the same li, its text changed
```

## Not here

Anything else for speed. Elements whose value depends on their children being there in some state
beyond "after them" (`select` is only handled as far as attrs being set after children),
`innerHTML`, custom elements.

## Its types

- **`VNode`**: any of the four vnodes.
- `VCharacters`: what `VText` and `VComment` share.
