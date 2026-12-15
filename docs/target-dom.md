# target/dom

The DOM target. Imports `target`, `node`, `path`, `message`, `provide`, `target/vdom` and `target/drag`.

**`DomTarget(container)`** shows a tree by turning it into vnodes and having `target/vdom` change the
DOM that is there into what they describe. What didn't change is not touched, so an input keeps
its focus and caret, and a list item its node.

This is the only place a virtual DOM appears. Components, views, the static tree and the host
know nothing of it.

`target.show(tree)` is what makes the container hold the DOM of the tree: built the first time
(`vdom`'s `mount`), morphed after (`morph`). The vnodes of one display are kept for the next.

What is specific to the DOM as a target is what the sections below say: how a tree's `PathNode`s are
kept, which tree element each DOM element stands for, how a DOM event becomes a message at a
path, dragging, and the `focused` attr.

## lower

**`Lowering`** is how a tree becomes vnodes: `lowering.lower(node)` gives the vnode of a tree
node, and `lowering.lowerAll(nodes)` those of a list. What is inside a node is lowered with the
same `Lowering`, so a subclass that gives a node's vnode another way (one it kept:
[`extra/lowering`](extra-lowering.md)) is asked for every node. A target lowers with
`target.lowering`, a `Lowering` unless whoever has the target sets another. A plain one gives:

| Tree | Vnode |
|---|---|
| `Text(value)` | `VText(value)` |
| `Element(tag, attrs, events, children, ns)` | `VElement(tag, ns, attrs, children)`, without target attrs like `focused`; events are not the DOM's business |
| `PathNode(steps, children, identity)` (its steps as JSON: a field, an index, a key, or a provided name and key) | `VFragment([VComment(open), ...children, VComment(close)], key)` |

The `PathNode`'s identity becomes the fragment's key. `Render` and `RenderEach` set it to the component's
id, so when an item is removed from a list the virtual DOM knows which groups are the same ones
as before, and their nodes stay.

## How it keeps the `PathNode`s

As a pair of comments around what the `PathNode` wraps:

```html
<ul>
	<!--§[{"index":["counters",0]}]§-->
	<li class="counter">...</li>
	<!--§/§-->
	<!--§[{"index":["counters",1]}]§-->
	<li class="counter">...</li>
	<!--§/§-->
</ul>
```

The opening comment holds the `PathNode`'s steps as JSON, each step as data: `{ field: name }`,
`{ index: [field, index] }`, `{ key: [field, key] }` or `{ provided: [name, key] }`.
A step that is none of those is not one a tree's `PathNode` holds, and throws.

`pathOfDomNode(domNode, container)` reads a `Path` back: going backwards and up from the node,
every opening comment not closed before reaching the node is around it. A test checks that this
equals `pathAt(tree, location)` for every element of a tree.

Another target would keep them another way. A canvas has no comments; it could keep boxes.

## From a DOM event to a message

1. One listener per event type is on the container (`listenTo`), however many elements react
   to it, in the capture phase, since `blur` and `focus` don't bubble up to it.
2. The element that reacts is the nearest one, from where the event happened up to the
   container, whose tree element has a message or a `Reaction` that takes the event
   (`message`'s `reactionTo`). What a reaction reads to decide is the event's `type` and `key`,
   and `ctrl`, `alt`, `shift` and `meta`: whether each is held. `eventData(domEvent)` gives the
   DOM event as that plain data, and `reactingTo(domNode, event)` gives
   `{ domElement, reaction }`: the nearest element from `domNode` up with a reaction that takes
   the event, and that reaction, or null when none has.
3. A reaction that says `prevent` or `stop` has it done now, to the event: `preventDefault()`,
   `stopPropagation()`.
4. It is resolved in a `DomEventContext`, an `EventContext` holding those, the element's
   `value` and `checked` (what `new EventArg("value")` reads), and for a drag `drag`, `pointer`
   and `rect` (below), over `message`'s `eventData` defaults. It says where the elements in the
   reacting one of a `data-dragtype` are (`boundsOf(dragtype)`): what `DropAmong` counts. `eventContext(event, domEvent, domElement)` makes it: its `event` is what
   an `EventArg` can read of a DOM event. Beside it, and out of an `EventArg`'s reach, it has
   `domEvent` and `domElement`, the DOM's own event and the element reacting: an argument that
   needs what the plain data leaves out is a class that reads them and gives plain data
   (`extra/event-args`, `extra/files`).
5. Its path is read from the comments.
6. `target.onMessage(path, message)`.

From there it is a message like any other.

Events that happen while the DOM is being changed are ignored: an element removed while it has
the focus loses it, and that is not something the user did.

## Dragging

The target has a `DragTracker` (`target/drag`) and gives it every drag event before the event becomes
a message. It starts listening to them the first time an element reacts to `drop`: from then on
every event of a drag is listened to, as the tracker needs them.

- An element with `draggable: "true"` can be dragged; its `"data-dragtype"` says what it is.
- An element that reacts to `drop` is where things can be dropped. The nearest one up from the
  pointer is the one, in whatever component it is: a drop on a child's elements reaches the
  parent's `drop` when the child has none.
- An event's arguments read the drag: `new EventArg("drag")` is the `Drag` (`path`, `type`,
  `value`), or null for what comes from outside the page; `new DropHalf()` (in `extra/event-args`)
  is the half of the reacting element the pointer is in. What `DropHalf` reads is in the event's context: `pointer`,
  where the pointer is (`{ x, y }`, or null for an event without one), and `rect`, the box of
  the element reacting (`{ left, top, width, height }`).

```js
li(
	{
		draggable: "true",
		"data-dragtype": "todo",
		on: { drop: new Send("dropOn", { drag: new EventArg("drag"), half: new DropHalf() }) },
	},
	...
);
```

The drag's path is where the dragged element is shown. A handler that holds the items asks
`context.stepTo(args.drag.path)` for which of them that is.

## Detaching

`target.detach()` stops listening to the page: nothing that happens on it is a message any
more. What it shows stays as it is. It listens again as soon as it is given something to show
that reacts, so a target that is done with is simply not shown to again. It also forgets which
tree element each DOM element stands for, so what it is shown next is bound again, all of it.

## Which tree element a DOM element stands for

After each display, `bindElements` walks the DOM and the tree side by side: a `Text` is one DOM
node, an `Element` one, a `PathNode` its two comments and what is between. The virtual DOM made the
nodes; this walk is how the target learns which is which without asking it.

`bindElements(domParent, treeNodes)` notes which tree element each DOM element stands for (in
`target.elementOf`: that is where its events' messages are), listens for the events the elements
react to, and returns the DOM element whose tree element is `focused`, or null.

A DOM element that stands for the very tree element it stood for is passed over, with what is
in it: it is bound already. That only happens when trees are kept from one display to the next
([`extra/tree-cache`](extra-tree-cache.md)); a `focused` element inside is then not given the
focus again.

## The `focused` and `key` attrs

Conventions of the DOM targets, not of the tree: neither is written to the DOM. They are the
attrs that mean something to a DOM target.

- `input({ focused: true })`: after a display, the element that has it is given the focus,
  unless it has it already. What has the focus is asked of the container's root, so a
  container in a shadow root ([`bench/app-element`](bench-app-element.md)) is told
  of its own.
- `li({ key: todo.id })`: which element it is among those beside it. From one display to the
  next an element with the same key is moved, not rewritten, so it keeps its focus, caret and
  scroll wherever it goes. A loop's items and a rendered component have theirs already (a
  `PathNode`'s identity); this is for an element written by hand.

## Examples

Serve the repository (`npm run serve`) and open:

- [`../examples/counters/`](../examples/counters/)`index.html`: a list of counters.
- [`../examples/app/`](../examples/app/)`index.html`: tabs, TodoMVC and a picker. The todos use
  reactions (Enter and Escape on one input) and are moved by dragging.
- [`../examples/margaui/`](../examples/margaui/)`index.html`: the counters, styled by margaui
  from the class names in their views.

In each, the components and views are in files that touch no DOM, and `main.js` has a `Host`, a
`DomTarget`, and `join`, which joins them.

## Its types

- `DomNode` and `DomElement` name the DOM's own nodes and elements (`globalThis.Node`,
  `globalThis.Element`): in this module `Element` and `Text` are a tree's.
- `DomEvent` is a DOM event as far as the target reads one: any event, with what an event of a
  key, of a pointer or of a drag has (`key`, `ctrlKey`, `altKey`, `shiftKey`, `metaKey`,
  `clientX`, `clientY`, each optional).
- `TypedEventData` is an event as plain data (`message`'s `EventData`), with its `type`. It is
  what `eventData` gives and `reactingTo` and `eventContext` take.
