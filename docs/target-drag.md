# target/drag

Drag and drop on a page: where something may be dropped. Imports nothing: the DOM it works on
is given: a container, and the three things only whoever owns it can say.

What can be dragged is an element with `draggable="true"`; its `data-dragtype` says what kind
of thing it is. Where it can be dropped is an element that reacts to `drop`. All along the
drag, from the moment something is picked up to the moment it is let go, the browser asks
whether a drop may happen where the pointer is: the tracker answers yes over such an element,
and marks it.

- What is being dragged is a **`Drag(path, type, value)`**, `target`'s: every target that drags
  makes one. Here `type` is what the element says it is (`data-dragtype`, null without one).
- **`DragTracker(container, { pathOf, dragOf, dropElementOf })`**: keeps the `Drag` from
  `dragstart` to `dragend`, in `tracker.drag` (null when nothing of the container's is being
  dragged). The three functions are what only the owner of the DOM can say:
  - `pathOf(domElement)`: the path of where an element is shown.
  - `dragOf(path, dragtype)`: the `Drag` of what is there now (`target.dragOf`).
  - `dropElementOf(domNode)`: the nearest element, from a node up, that reacts to `drop`; null
    when none does.
- `tracker.before(domEvent)` and `tracker.after(domEvent)`: to call with every drag event,
  around whatever the event becomes. `before` comes before the event becomes a message, as the
  message's arguments may read the drag; `after` comes after, as the drag is over only once
  `dragend` had its message.
- `DRAG_EVENTS`, `DROP_EVENTS`: the event types. `DROP_EVENTS` are the ones over where something
  may be dropped; `DRAG_EVENTS` is every event a drag makes: what to listen to once something
  reacts to `drop`.

## What the tracker does

| Event | Does |
|---|---|
| `dragstart` | finds the nearest `[draggable="true"]`, makes the `Drag`, marks the element `data-dragging`, and gives the browser the empty data Firefox wants before it starts a drag |
| `dragenter`, `dragover` | over an element that reacts to `drop`: prevents the event, which is how the browser is told a drop may happen here, sets the cursor (move; copy for what comes from outside the page), and marks the element `data-draggingover` with the drag's type (`"external"` from outside) |
| `dragleave` | unmarks, when the pointer left the container |
| `drop` | prevents the event (the browser would open a dropped file) and unmarks; after its message, forgets the drag if what was dragged is no longer on the page: nobody would hear its `dragend` |
| `dragend` | forgets the drag, after its message |

A page styles the two marks: `[data-dragging]`, `[data-draggingover="todo"]`.

| Mark | On |
|---|---|
| `data-dragging` | the element being dragged |
| `data-draggingover` | the element it would drop on, with the drag's type as its value (`"external"` for something dragged from outside the page: a file) |

## Why it is here and not in the host

A drag is something the page is doing, between two messages. Nothing of it is in the root: the
host and the components hear of it only when something is dropped, as arguments of a message
like any other. So a component that takes drops is tested by sending it that message.

```js
on: {
	// In the list: which of my items was dragged, and which was it dropped on.
	moveTodo: (draft, args, context) => {
		const dragged = context.stepTo(args.drag.path); // IndexStep("todos", 2), or null
		const onto = context.sourceStep; // the child the notification came from
		...
	},
}
```

## Not here

What a drop says beyond the drag is in the extras, as message arguments:

- the files of a drop from outside, which gives `drag: null`: `DroppedFiles`
  ([`extra/files`](extra-files.md));
- the side of an item a drop landed on: `DropHalf` ([`extra/event-args`](extra-event-args.md)),
  which is enough to reorder;
- the position among several elements, by a selector: `DropIndex`
  ([`extra/event-args`](extra-event-args.md)).

## Its types

- **`Drag<P>`**, **`DragTracker<P>`**: `P` is the path, whatever whoever owns the DOM says where
  an element is shown with.
- **`DragOwner<P>`**: the three things only whoever owns the DOM can say (`pathOf`, `dragOf`,
  `dropElementOf`): the tracker's second argument.
- **`DragDomEvent`**: a DOM event, as far as a drag reads one: any event, with what an event of
  a drag has (`dataTransfer`, `relatedTarget`).
