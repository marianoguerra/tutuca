# tutuca-gtk

A GTK 4 / libadwaita target: tutuca's components, shown as native widgets, on
[gtkx](https://github.com/gtkx-org/gtkx)'s GObject bindings (not its React renderer). Nothing in
a component knows it is there: it is shown on GTK by defining views for it on a `GtkTarget`, as
it is shown in a terminal by defining views on a `TuiTarget`.

```js
import { gtk } from "tutuca-gtk/src/dialect.js";
const { AdwActionRow, GtkButton, GtkLabel } = gtk.tags;

target.define(counterSpec, {
	main: AdwActionRow(
		{ title: "Count" },
		GtkLabel({ slot: "suffix", class: "numeric" }, field("count")),
		GtkButton({ slot: "suffix", iconName: "list-add-symbolic", class: "flat", on: { clicked: send("inc") } }),
	),
});
```

A component can also say its GTK views itself: `renders: { gtk: … }`, in the `gtk` dialect's tags,
as the target's `ns` is `"gtk"`.

- **Tags** are GType names: `GtkBox`, `AdwHeaderBar`.
- **Attrs** are the widget's properties, camelCase: `marginTop`, `iconName`. An enum is said by
  its name (`orientation: "vertical"`). A property is written only when the view changes it and
  the widget doesn't already hold it, so an entry's `text` doesn't move the cursor.
- **`on`** connects the widget's signals: `clicked`, `toggled`, `changed`, `notify::text`. The
  event has `value` (text, or a range's value) and `checked` (`active`), read as the signal comes.
- The target's own attrs:
  - `key`: matches the widget across displays;
  - `focused`: grabs focus as it is shown;
  - `slot`: where in its parent it goes (a header bar's `start`/`end`/`title`, a toolbar view's
    `top`/`bottom`, a row's `prefix`/`suffix`);
  - `class`: style classes, space separated;
  - `draggable` and `dragtype`: the widget can be dragged, as what.
- **Text** children are the text of the widget that says it (`label`, `title` or `text`).
  Anywhere else, text is an error.
- **Dropping**: `on: { drop: … }` makes a widget a drop target. `eventDrag()` is what was
  dragged (its `path`, `type`, `value`), `dropHalf(axis)` the half it was dropped on, and
  `dropAmong(dragtype)` how many of the widgets of that dragtype it is past (the target's event
  context says where they are: `boundsOf`).
- Containers: `src/placements.js` lists what each one does with its children. A container it
  doesn't know is an error.
- Look: Adwaita's own. Use stock widgets and style classes (`boxed-list`, `flat`, `numeric`,
  `suggested-action`, `heading`, `dim-label`) before CSS. `runGtk({ css })` takes some if
  there is no other way.

## Running

Needs Node ≥ 26.7, GTK 4 and libadwaita with their GIR files (`libgtk-4-dev`,
`libadwaita-1-dev`, `libgirepository1.0-dev`). Then, in `gtk/`:

| Command | What it does |
| --- | --- |
| `npm run codegen` | Generates `@gtkx/gi` for this machine's GTK |
| `npm run manifest` | Writes `gtk-manifest.json`: every widget's properties and signals |
| `npm test` | The target and its lint, on a fake backend: no GTK needed |
| `npm run test:native` | The examples on real widgets, on a Broadway display of their own |
| `node ../examples/counters/gtk.js` | The counters, in a window |
| `node ../examples/kanban/gtk.js` | The kanban board, in a window; with `--sync relay --doc automerge:…`, the same board as a page and a terminal on that document |

`runGtk` (`src/run.js`) makes the application and window, and joins a `Host` to the target.

## Lint

`lintGtk(target, manifest)` (`src/lint.js`) checks a target's views against
`gtk-manifest.json`, with no GTK loaded. It reports:

- tags no widget has, with "did you mean";
- properties a widget doesn't have, or can't write (read-only, construct-only, when the value
  isn't constant);
- values of the wrong type, and unknown enum names;
- unknown signals;
- slots a parent doesn't have;
- children a parent can't hold;
- text where no widget says it.
