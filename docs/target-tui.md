# target/tui

The terminal target: a tree shown as text in a grid of cells, with keys and a mouse.
Imports `target`, `node`, `path` and `message`; `target/cells` for what a character takes on
the screen.

It is the second target, there to hold the first to its word. Nothing in it is the DOM's, and
nothing in `component`, `view`, `host` or `tasks` knows it is there: a component is shown in a
terminal by defining views for it on a `TuiTarget`, as it is shown on a page by defining views
on a `DomTarget`.

```js
import { tui } from "./porcelain/tags.js";
import { TuiTarget } from "./target/tui.js";

const { box, text, button } = tui.tags;

const target = new TuiTarget({ columns: 40, rows: 10 });
target.define(counterSpec, {
	main: box(
		{ direction: "row", gap: 1 },
		button({ on: { click: new Send("dec") } }, "-"),
		text({}, new Field("count")),
		button({ on: { click: new Send("inc") } }, "+"),
	),
});
target.render(counterSpec.make({ count: 3 }));
target.text; // "[-] 3 [+]"
```

## The elements

| Tag | Shows | Attrs | Events |
|---|---|---|---|
| `box` | its children, one under the other or side by side | `direction` (`"column"`, `"row"`), `gap`, `padding`, `border`, `title`, `width`, `height`, `grow`, `align`, `overflow` | |
| `text` | its text, a line per line | `wrap` | |
| `button` | its text between brackets | `disabled` | `click` |
| `checkbox` | `[x]` or `[ ]`, and its text | `checked` | `change`, with `checked` |
| `input` | its `value`, and a caret when it has the focus | `value`, `placeholder`, `width` | `input`, with `value` |

- The tags are `porcelain/tags`'s `tui` dialect: `const { box, text, button, checkbox, input } = tui.tags`.
- A box's `direction` is `"column"` unless it says `"row"`. Its `title` is written on its
  `border`. In a row, a child with `grow` takes what is left, and gives up what is missing when
  the others want more than there is; `align: "end"` puts the children at the bottom.
- A box with `overflow: "scroll"` and a `height` shows that many rows of what it has, scrolled:
  see [Scrolling](#scrolling).
- A text with `wrap: true` is broken into lines as wide as it is given, after a space where it
  can be (`target/cells`'s `wrap`). In a column that is the column's width; in a row, give it
  `grow` and it is what the others leave. Without `wrap`, what doesn't fit is cut.
- Any of them styles its text and its children's: `color`, `background`, `bold`, `dim`,
  `italic`, `underline`, `inverse`, `strikethrough`. A color is one of the terminal's eight
  (`"red"`), `"gray"`, a number of its 256 (`208`), or `"#rrggbb"`.
- Text put straight in a box is a `text`. A tag that isn't one of these is laid out as a box.
- Anything with `focusable: true` can have the focus, and Enter on it is a `click`.
- Anything with `draggable: true` can be dragged, and its `dragtype` says what it is: see
  [Dragging](#dragging).
- A checkbox and an input show what their attrs say, like everything else. Typing in an input
  that nobody listens to changes nothing.

Another element is a subclass of `Laid` (or of one of the five) and a line:
`target.elements.rule = LaidRule`.

## A display, in three steps

Each display does all three over the whole tree. Nothing is kept from the one before but which
node has the focus and how far the screen is scrolled.

1. **Build.** Each element becomes a laid node of the class for its tag (`LaidBox`, `LaidText`,
   `LaidButton`, `LaidCheckbox`, `LaidInput`).
2. **Lay out.** `measure()` says how big each node wants to be, from the leaves up: a text is as
   wide as its longest line, a column as wide as its widest child and as tall as all of them.
   `place(x, y, width)` says where each is, from the root down. In a column a box is as wide as
   it may be, so borders line up; in a row each child is as wide as it wants, and what is left
   goes to those that `grow`. Once a node knows how wide it is it knows how tall: a text that
   wraps may be taller than it measured, and the boxes around it are as tall as what they hold
   is then.
3. **Paint.** Each node writes itself into a `Region` of a `Screen`, a grid of cells of one
   character and a `Style`. `screen.toText()` is the characters; `screen.toAnsi(before)` is
   what a terminal takes to show it, after `before`.

A character is the cells `target/cells` says it takes: `"中"` and `"🎉"` two, `"é"` one, however
many code points it is.

## Styles and the screen

- **`Style({ color, background, bold, dim, italic, underline, inverse, strikethrough })`**: how text looks. It is what
  an element's attrs say, over what the elements around it said.
  - `style.with(attrs)` is the style with what the attrs say of it, and the same style when they
    say nothing.
  - `style.codes` is the style as the numbers a terminal takes (Select Graphic Rendition).
    `"gray"` is the bright black.
- **`Screen(columns, rows)`**: a grid of cells, each a character and its style. Nothing is
  written outside it.
  - `screen.put(x, y, text, style, { left, right })` writes text from a cell on, rightwards,
    each character in the cells it takes, and only between the columns `left` and `right` (the
    screen's edges without them). A character two cells wide is in its first; its second holds
    `""`. One that doesn't fit whole isn't written.
  - `screen.set(x, y, char, style)` is one character in its cells. A wide one written over in
    part is gone: what is left of it is a space.
  - `screen.toText()` is the characters alone, a line per row, with nothing after the last thing
    written.
  - `screen.toAnsi()` is the whole screen as a terminal takes it: from the top left, each row's
    cells with the style of each run of them (`screen.runOf(row, from, to)`), and the rest of
    the row cleared.
  - `screen.toAnsi(before)` is what a terminal showing `before` takes to show this one: for each
    run of cells that changed, the cursor moved there and the run. `""` when nothing changed;
    the whole screen when `before` is of another size.
- **`Region(screen, clip, shift, marks)`**: where a node is painted. `clip` is the cells it may
  write (`{ left, top, right, bottom }`, on the screen), and `shift` the row of the layout at
  the top of the screen: a node at row `y` is written on row `y - shift`. `marks` is what the
  target marks, `{ focused, dragged, over }`.
  - `region.put(x, y, text, style)` writes at a cell of the layout, if it is in the region.
  - `region.within(x, y, width, height, scroll)` is the part of it from a cell of the layout on,
    showing what is `scroll` rows further down: what a box that scrolls paints its children in.
  - `region.restyle(x, y, width, height, attrs)` gives the cells of a rectangle of the layout
    what the attrs say of a style, over theirs.
  - `region.focused` is the node with the focus; `region.lookOf(node)` how a node looks for
    being marked (dim when it is dragged, underlined where it would be dropped), or null.

## Laid nodes

**`Laid(element, path, parent, style)`** is an element with a place on the screen (`x`, `y`,
`width`, `height`). A subclass is a kind of element: it says how big it wants to be, how it
looks, and what it does with a key or a click when it is the one that has the focus. Its `path`
is the steps of the `PathNode`s around the element.

| Member | What it is |
|---|---|
| `key` | which node it is, from one display to the next: the ids of the components it is in (`within`), its tag, its element's `key` when it has one, and which of those in them it is (`"t/12/31 button 1"`) |
| `holdsChildren` | whether its element's children are laid out in it. What only shows its text holds no nodes: its text is read from the element (`textOf(node)`, the text an element holds, whatever it is wrapped in) |
| `isFocusable`, `isDraggable`, `scrolls` | whether it can have the focus, be dragged, and scrolls what it has |
| `measure()` | sets `width` and `height` to what the node wants, its children's first |
| `place(x, y, width)` | sets where the node is, and how tall it is now that it knows how wide. `width` is what it may take; a node takes no more than it wants |
| `paintIn(region)` | paints the node, and then looks as it is marked: what the target calls |
| `paint(region)` | writes the node into the region |
| `caret`, `caretAt(wanted)` | where the caret is in it, when it has the focus and one (null when it has none); and where it is when it was wanted somewhere (null: where it starts) |
| `eventData()` | what an event from this node can read of it: an input's `value`, a checkbox's `checked` |
| `onKey(event, send)` | what the node does with a key, when it has the focus and nothing prevented it: it calls `send(type, data)` for the event the key becomes, and returns whether the key was the node's |
| `onClick(send, column)` | the same for a click, `column` cells from its left |
| `contains(x, y)`, `nodeAt(x, y)`, `childAt(x, y)` | whether a cell of the layout is in it; the deepest node there, null when the cell isn't in this one; the deepest of its children's |
| `all()` | this node and every one in it, in the order they are in the tree |

- **`LaidText`**: its text, a line per line; `rows` is the lines it shows, wrapped or not. Its
  `baseStyle` is how it looks when it doesn't have the focus; with the focus it is shown
  inverse.
- **`LaidButton`**: its text between brackets. It can have the focus, and is shown inverse when
  it has. A `disabled` one can't, and is shown dim.
- **`LaidCheckbox`**: Enter, space or a click is a `change`, with what `checked` would become.
- **`LaidInput`**: its `value`, underlined, with a caret when it has the focus: the character
  at the caret shown inverse, or a space after the last. See [The caret](#the-caret). Its
  `width` is in cells, 24 without one. A value longer than that shows what is around the
  caret, and without the focus its end; `firstShown(graphemes, caret)` is the first character
  shown, and `from` the one last painted, which a click counts from.
- **`LaidBox`**: its children `gap` cells apart, `padding` cells in from its edges, inside a
  `border` if it has one. `box.gaps` is the cells between its children, all together, and
  `box.inset` how far in from its edges its children are. `placeColumn(inner)` places them one
  under the other, `placeRow(inner)` side by side: each as wide as it wants, and what is left
  (or missing) shared by those that grow. `contentHeight` is how tall what it holds is; for
  `scroll`, `innerHeight`, `scrollTo(rows)` and `paintThumb(region)` see
  [Scrolling](#scrolling).

In the target, `build(element, path, parent, style)` gives the laid node of an element, with
those of its children in it, and `buildAll(treeNodes, path, parent, style)` the laid nodes of a
list of tree nodes.

## How it keeps the `PathNode`s

It doesn't keep them anywhere: when the tree is built, a `PathNode` leaves no node, and its steps
are added to the path of everything inside it (what is inside is built at the path its steps
lead to). Every laid node has its `path`, and an event on
it is a message at that path.

The DOM target writes the same steps as comments and reads them back. Both give `pathAt` of
the tree, for every element: that is what "where a tree came from is in the tree" means for a
target.

## Focus and keys

One node has the focus. It is known, from one display to the next, by its `key`: so it stays on
the same todo when the list is shown again, wherever the todo is in it then, and when that node is gone it goes to the one now
where it was. A node whose `focused` attr is true takes it when a tree is
shown, as on a page, and Tab or a click moves it from there.

What can have it is a button, a checkbox, an input, or anything `focusable`. In the target:

- `target.focused` is the node that has the focus; null when nothing can have it.
- `findFocus()` runs after a layout and says which node has it now, by the rules above.
- `focus(node)` gives the focus to a node. The one that had it is told: a `blur`.
- `moveFocus(direction)` gives it to the next node that can have it (the one before, for -1),
  around.
- `redraw()` shows the tree again as it is: after the focus moved, or the screen.
- `send(node, type, data)` is how an event from a node becomes a message at a path: the element
  that reacts is the nearest one, from the node up, with a reaction that takes the event. It
  returns that reaction, or null when nothing reacts. What the message reads of the event is
  `data`, the node's `eventData()`, `drag` (the `Drag` under way, or null), `pointer` (the middle
  of the cell of a drop, `{ x: column + 0.5, y: row + 0.5 }`, or null) and `rect` (where the reacting node is on the screen), over `message`'s
  `eventData` defaults: so `DropHalf`, of `extra/event-args`, is the same here as on a page. It
  is resolved in a `TuiEventContext`, an `EventContext` that holds the reacting node too
  (`laid`), for an argument that reads what the data leaves out, and says where the nodes in it
  of a dragtype are on the screen (`boundsOf(dragtype)`): what `DropAmong` counts.
- `senderOf(node)` is the `send(type, data)` a node is given for what it does with a key or a
  click; `settle(node)` is what comes after, and shows a caret that moved when no display came
  of it.

`target.key({ key, ctrl, alt, shift, meta })` is a key pressed, named as the DOM names it
(`"a"`, `"Enter"`, `"ArrowUp"`):

1. It is a `keydown` from the node that has the focus. The nearest element from it up with a
   reaction that takes the event reacts (`message`'s `reactionTo`): the message is resolved
   with the event, the node's `value` or `checked`, and sent at the element's path.
2. Unless that reaction says `prevent`, the key does what it does by itself:
   - Tab and Shift+Tab move the focus, around. The node that had it sends a `blur`.
   - PageUp and PageDown move the box that scrolls around the focus a page, or the screen over
     a tree taller than it (`target.page(direction)`).
   - The node may have a use for it: in an input, what [the caret](#the-caret) does; Enter or
     space on a button is a `click`, on a checkbox a `change`.
   - The arrows up and down move the focus when the node has none.

The mouse is a pointer on a cell of the screen:

- `target.mouseDown(x, y)`: the first button pressed. The node there, or the nearest one around
  it that can have the focus, takes the focus.
- `target.mouseUp(x, y)`: let go. On the node it was pressed on, and with nothing dragged
  between, it is a click on it: Enter on a button, a change on a checkbox, the caret put where
  it lands in an input.
- `target.click(x, y)` is the two, on one cell.
- `target.mouseMove(x, y)` with the button held, and `target.wheel(x, y, rows)`: see
  [Dragging](#dragging) and [Scrolling](#scrolling).
- `target.nearest(node, is)` is the nearest node, from one up, that is so: what each of these
  looks for.

## The caret

An input that has the focus has a caret, in `target.caret`: how many characters (graphemes) of
its value are before it. It stays there from one display to the next while the focus is on the
same input (`target.caretKey` is the key of the node it is in), and is never past the end of the
value it shows now. The focus brought to an input puts it at the end.

- ArrowLeft and ArrowRight move it a character, Home and End to the start and the end.
- A character typed goes in at the caret, Backspace takes away the one before it, Delete the one
  after: each an `input`, with the value that would give. The caret moves as it would on a
  page, before the message is sent, so it is where it should be when the display comes.
- A click puts it on the character clicked, or after the last.

Nothing else is selected: there is no selection, no word moves, no clipboard.

## Scrolling

The screen scrolls over a tree taller than it: `target.scrollTop` is the row of the tree at its
top, and `target.scroll(rows)` moves it. A box with `overflow: "scroll"` and a `height` scrolls
what it holds the same way, inside itself: it is that tall, its children are laid out as if it
were not, and it shows the rows of them from its `scroll` on (`box.innerHeight` of them), in a
region of its own (`region.within`). With a border, a thumb on its right side says where those
rows are among all of them.

- How far each box is scrolled is the target's, by the box's key (`target.scrolls`), so it is
  where it was when it is shown again. `box.scrollTo(rows)` scrolls it, never past what it has;
  `target.scrollBox(box, rows)` scrolls it by so many rows and shows it.
- The focus is brought into view (`target.reveal(node)`): each box around it is scrolled, from
  the nearest out, and then the screen.
- PageUp and PageDown scroll the box around the focus a page; the wheel scrolls the box under
  the pointer (`target.scrollerOf(node)`, the nearest one up), three rows a notch, or the
  screen when there is none.
- A click inside a box is on what it shows there; what is scrolled out of it can't be clicked.
- `target.rectOf(node)` is where a node is on the screen, whatever is scrolled around it.

## Dragging

A node with `draggable: true` can be dragged with the mouse: pressed, moved with the button
held, and let go. Where it may be dropped is a node that reacts to `drop`: the nearest one up
from the pointer (`target.dropTargetOf(node)`), as on a page.

1. Moved off the cell it was pressed on, the drag starts: `target.drag` is a `Drag`
   (`target/drag`): the path of where it is shown, its `dragtype` (null without one), and what
   was at the path. It sends a `dragstart`.
2. While it is moved, what is dragged is shown dim, and where it would be dropped underlined.
3. Let go over where it may be dropped, that node sends a `drop`, with the `pointer` and its
   `rect`. Then what was dragged sends a `dragend`, and the drag is over. A drag is not a
   click: nothing is clicked when it ends.

```js
box(
	{
		draggable: true,
		dragtype: "todo",
		on: { drop: new Send("dropOn", { drag: new EventArg("drag"), half: new DropHalf() }) },
	},
	new Field("title"),
);
```

`target.pressed` is the node pressed and the one that can be dragged around it, while the
button is held; `target.draggedKey` and `target.overKey` the keys of what is dragged and where
it would be dropped.

## A terminal

What is outside is given: `new TuiTarget({ columns, rows, write })`. `columns` and `rows` are
the size of the screen, in cells. `write(text)` gets what each display changed, as text with
ANSI escapes: the whole screen the first time and after a resize, and then only the cells that
changed (`target.written` is the screen it was last given). A display that changed nothing
writes nothing. Null keeps it. Without one the target is a picture to read (`target.text`, the
screen as text, to look at and to compare), which is all a test needs.

- `eventsOf(data)`: the keys and the mouse in what a terminal sent (`"\x1b[A"` is
  `{ key: "ArrowUp" }`). `target.input(data)` does each in turn. They come in order: a key as
  `{ key, ctrl, shift }`, the mouse as a `Mouse`, on a cell counted from 0: `MouseDown`,
  `MouseMove` and `MouseUp` for the first button, and `Wheel` with the rows it turned (3 a
  notch, less than 0 up). Each says what it is on a target: `mouse.happenOn(target)`. What it
  doesn't know is left out.
- `attachTerminal(target, input, output, quit)` joins a target to `process.stdin` and
  `process.stdout`, or anything like them: raw input, the terminal's other screen, clicks
  reported, the target resized with the terminal. Ctrl+C calls `quit`, once what was typed before it is done. It returns how to give
  the terminal back as it was: call it. `input` is anything that gives what was typed as
  `'data'` events, `output` anything with `write`, `columns` and `rows`. The terminal is shown
  with no cursor; the mouse is reported as it is pressed, moved while held and let go; the
  target is written there and gets what is typed.

```js
const target = new TuiTarget();
defineTuiViews(target);
const detach = attachTerminal(target, process.stdin, process.stdout, () => {
	detach();
	process.exit(0);
});
join(host, target);
```

The last line is the one that joins a `DomTarget` to a host (`target`'s `join`).

## Examples

```
node examples/counters/tui.js
node examples/app/tui.js
node examples/kanban/tui.js
```

Each is its example's components with other views (`tui-views.js`) and another `main`
(`tui.js`). No component changed to be shown here. What differs is what a terminal doesn't
have: a todo has an "edit" button where a page has a double click, the books' orders are
buttons where a page has a select, and the todos' filters send their message themselves where a
page has links and the address bar. A todo is dragged onto another with the mouse, and its
`dropOn` is the page's. The board's cards and lists are dragged too, onto a list: where among
its cards a drop landed is read from the screen (`DropAmong`, of the board's `tui-views.js`)
where a page's views read it from the page, a card is edited with Enter on its title, and the
lists that don't fit in the terminal's width aren't shown.

## Not here

Layers drawn over the rest (a dialog), a textarea, a selection in an input and a clipboard,
borders of other styles, colors reduced for a terminal that has fewer, and keeping the laid
nodes of what didn't change.

## Its types

- `Color` is a color as an attr says it; `StyleOptions` is what a style says, and so the attrs
  of an element that say it.
- `Cell` is one character and its style; `Columns` the columns a write may reach. `Clip` is the
  cells a region may write, and `Marks` what the target marks.
- `TextAttrs`, `BoxAttrs`, `ButtonAttrs`, `CheckboxAttrs` and `InputAttrs` are the attrs each
  tag of the terminal's dialect takes, and `TuiTags` the tags: `porcelain/tags`'s `tui` is a
  `Dialect` of these.
- `TuiAttrs` is the attrs this target reads of an element, whichever its tag: an element's attrs
  are any, and these are the ones that mean something here.
- `KeyEvent` is a key, as plain data: the key named as the DOM names it, and the keys held with
  it.
- `SendEvent` is how a laid node says the event a key or a click becomes: `send(type, data)`.
- `LaidClass` is the class that lays out a tag: what `target.elements` holds.
- `TerminalInput` is what typed text comes from, as far as it is needed: anything that gives it
  as `'data'` events (`process.stdin`). `TerminalOutput` is where the screen is written:
  anything with `write`, `columns` and `rows` (`process.stdout`).
