# extra/event-args

Message arguments for what the event as plain data leaves out: the side of an item a drop
landed on, and what the DOM's own event and the element reacting say. Imports `message` and
`view`.

An `EventArg` reads the event as plain data: its key, the element's `value`, the pointer. What
that leaves out is read here: `DropHalf` from the event as any target gives it, the others from
what the DOM target also has in the context an argument is resolved in (`domEvent`,
`domElement`: its `DomEventContext`). Each gives plain data, so a handler still never gets the
DOM.

- **`DropHalf(axis = "y")`**: the half of the reacting element the pointer is in, `"before"` or
  `"after"`, along `"y"` or `"x"`. It reads `event.pointer` (`{ x, y }`) and `event.rect`
  (`{ left, top, width, height }`), which the DOM target and the terminal's put in every
  event's context, so it is the same on both. `"y"` is top and bottom, `"x"` left and right.
  Without a pointer it is `"before"`. It is what a drop on an item of a list needs to say on
  which side of it; a page may read them another way with `new EventArg("pointer")` and
  `new EventArg("rect")`.
- **`EventProperty(name)`**: a property of the DOM event by name, or null: a `CustomEvent`'s
  `detail`, a wheel's `deltaY`, a pointer's `pressure`.
- **`DropIndex(selector, axis = "y")`**: where among the elements `selector` matches inside the
  reacting element the pointer is: how many of them have their middle before it, along `"y"`
  or `"x"`. All of them without a pointer. It is what a drop on a list needs to say where in
  it, when the list reacts and not each item (`DropHalf` is for that).
- **`DropAmong(dragtype, axis = "y")`**: `DropIndex` on any target: how many of the elements
  of a dragtype in the reacting one have their middle before the pointer. Where they are is the
  target's to say, in its event context: `boundsOf(dragtype)`, their boxes in order, in the
  pointer's coordinates. The page's (by `data-dragtype`), the terminal's and GTK's say it; in a
  context that doesn't, there are none. All of them without a pointer.
- **`SvgPoint()`**: the pointer in the coordinates of the svg the event happened in, its
  viewBox's, to tenths: `{ x, y }`. Null for an event with no pointer, or outside an svg.
- **`Capture(send)`**: a send whose event also has its svg capture the pointer, so the moves
  and the release of a drag begun there reach that svg's reactions wherever the pointer goes.
  It is done as the event happens, as a reaction's `prevent` is. With an `On`, it goes inside:
  `new On(new Capture(send), { prevent: true })`. It evaluates to a `CapturingMessage`, an
  `AbstractMessage`.

```js
import { Capture, DropAmong, DropHalf, DropIndex, EventProperty, SvgPoint } from "./extra/event-args.js";

svgTag(
	{
		on: {
			pointerdown: new Capture(new Send("startLine", { at: new SvgPoint() })),
			pointermove: new Send("drawTo", { at: new SvgPoint() }),
			wheel: new Send("zoom", { by: new EventProperty("deltaY") }),
		},
	},
	...
);

ul({ on: { drop: new Send("dropAt", { drag: new EventArg("drag"), index: new DropIndex("li") }) } }, ...);
li({ on: { drop: new Send("dropOn", { drag: new EventArg("drag"), half: new DropHalf() }) } }, ...);
// The same list on any target: its items say they are dragged as "item".
ul({ on: { drop: new Send("dropAt", { drag: new EventArg("drag"), index: new DropAmong("item") }) } }, ...);
```

They are extras and not part of `target/dom` or `target/drag`: the target hands over the event and the element,
and nothing in it needs any one way of reading them. A page writes its own the same way: a
class with `resolve(context)`.

On a target that isn't the DOM's there is no `domEvent`: `EventProperty` is null, `DropIndex`
0, `SvgPoint` null, and a `Capture` is its send. `DropHalf` and `DropAmong` read no
`domEvent`.

## Its types

- **`DomContext`**: what these read of the context: `domEvent` and `domElement`, each optional.
- **`DropEvent`**: what `DropHalf` reads of an event: where the pointer is (`pointer`), and the
  box of the element reacting (`rect`).
