# tutuca-gpui

A [GPUI](https://www.gpui.rs/) target: tutuca's components, shown as native GPUI elements, in
[gpui-shell](https://github.com/longbridge/gpui-kit/tree/main/crates/shell), the runtime that
runs a script on GPUI. Nothing in a component knows it is there: it is shown on GPUI by
defining views for it on a `GpuiTarget`, as it is shown on GTK by defining views on a
`GtkTarget`.

```js
import { gpui } from "tutuca-gpui/src/dialect.js";
const { h_flex, div, Button } = gpui.tags;

target.define(counterSpec, {
	main: h_flex(
		{ class: "items_center", gap: 8 },
		div({ w: 48 }, field("count")),
		Button({ px: 12, py: 6, rounded: 6, bg: "#6355D8", on: { click: send("inc") } }, "+"),
	),
});
```

A component can also say its GPUI views itself: `renders: { gpui: … }`, in the `gpui` dialect's
tags, as the target's `ns` is `"gpui"`.

- **Tags** are the names the shell gives what makes an element: the functions `div`, `h_flex`,
  `v_flex`, and the types `Button`, `Link`, `Checkbox`, `Switch`, `Radio`, `Toggle`, `Input`.
  They are looked up in `gpui-base`, then `gpui-kit`; `gpuiApp({ modules })` takes others
  (`gpui-component`'s styled controls).
- **Attrs** are the methods of the element's builder, snake_case as the shell has them, called
  with the attr's value: `px: 12`, `bg: "#171924"`, `checked: field("isDone")`. One that is
  null isn't called.
- **`class`** names the methods that take nothing, space separated:
  `class: "size_full items_center font_bold"`.
- **`on`** holds the element's events: `click`, `change`, `hover`, `mouse_move`, `mouse_down`
  and `mouse_up` (of the left button), `key_down`. The event has `checked` (a control's new
  value), and `pointer` and `rect` when the shell says where the pointer is in the element.
  The shell tells every element around the one an event happened on: only the innermost that
  reacts does.
- The target's own attrs:
  - `key`: the element's id among those beside it, when its place isn't it (a list reordered);
  - `draggable` and `dragtype`: the element can be dragged, as what.
- **Text** children are children as any other.
- **Inputs** (`Input`, `NumberInput`, `Textarea`) show state the shell keeps from one render
  to the next. The target makes it, keeps it by the element's id and releases it. `value` and
  `placeholder` are written to it, the value only when the view changes it and the state
  doesn't hold it already, so the cursor stays where it is. Its events are `change`, `submit`
  (Enter), `focus` and `blur`, with the text as `value`.
- **Dropping**: `on: { drop: … }` makes an element a place to drop on. `eventDrag()` is what
  was dragged (its `path`, `type`, `value`), or null for what isn't this target's (a file of
  the desktop). The shell doesn't say where in the element it was dropped: `dropHalf()` is
  `"before"`.
- **Theme**: an attr's value that starts with `theme.` is read of the shell's theme, by the
  names after it: `bg: "theme.colors.surface"`, `gap: "theme.spacing.md"`. It is light or dark
  as the system is. The colors are `background`, `foreground`, `surface`, `primary`,
  `secondary`, `muted`, `accent`, `destructive` (each with its `_foreground`), `border`,
  `input` and `ring`.
- Look: none of its own. `gpui-base`'s controls draw nothing until a view says how
  (padding, background, radius). A color is the theme's or a `#rrggbb`. What the shell draws
  itself is in the theme's colors, whatever the view's are: an input's caret is the theme's
  `foreground`, so an input on a background of the view's own may show none.

## How it shows

The shell keeps no element: its view describes all of them again, with new builders, each time
it renders. So `GpuiTarget.display` keeps what to show and asks for a render (`cx.notify`), and
`describe` makes the builders when the shell asks. There is nothing to reconcile: what lasts
between renders is each element's id (the component it is of, and its place or `key` in what
holds it) and the states of inputs.

Tutuca runs in the shell's script engine (QuickJS), not in Node: an app is one bundled module
and a manifest, in a folder the shell runs. `bin/app.js` makes them.

## Running

Needs Node 22 or later. gpui-shell is downloaded the first time it is run (1.0.0, for Linux
x86-64 and macOS; its checksum is checked) into `gpui/.shell/`, which is where it keeps its
own files too; `GPUI_SHELL` names another to run. Then, in `gpui/`, after `npm install`:

| Command | What it does |
| --- | --- |
| `node ../examples/counters/gpui.js` | The counters, in a window |
| `node ../examples/kanban/gpui.js` | The kanban board, in a window; with `--sync relay --doc automerge:…`, the same board as a page, a terminal and a GTK window on that document |
| `node ../examples/counters/gpui.js dev` | The counters, built and loaded again as their sources change |
| `node ../examples/counters/gpui.js check --print-spec` | Loads and renders them once with no window, and prints what they describe |
| `node bin/app.js <build\|run\|dev\|check> <entry.js>` | The same for any entry: `build` leaves the bundle and its manifest in `dist/<name>/` |
| `npm test` | The target on a fake backend: no shell needed |
| `npm run test:native` | The counters and a form in the real shell, each in a window of its own, driving itself |
| `node bin/shell.js types -d dist/counters` | Writes `gpui-kit.d.ts` there: every element and method the shell has |

An example has two modules: the one the shell loads (`gpui-app.js`), which default-exports
what `gpuiApp` (`src/shell.js`) gives, the shell's view with a `Host` joined to the target;
and the one Node runs (`gpui.js`), which bundles the first and runs the shell on it (`runGpui`,
`bin/app.js`).

```js
// gpui-app.js
export default gpuiApp({ root: makeRoot(), views: defineGpuiViews });
// gpui.js
process.exitCode = await runGpui({ entry: fileURLToPath(new URL("./gpui-app.js", import.meta.url)) });
```

`root` may be a promise, or a function given the context of a task of the shell's that gives
one: nothing is shown until it comes. What an app waits for, it waits for in such a task
(`cx.spawn`): a render asked for after waiting anywhere else may not happen. That is how a root kept elsewhere
is shown (`examples/sync/gpui-app.js`): the shell runs no WebAssembly, so a document Automerge
keeps is held by the process that started the shell, and comes over a socket.

The shell's script engine can start a callback with an error of its own pending, and fail
there ("invalid JIT helper state"). The target clears it as each event comes
(`entered`, `src/backend-shell.js`); a callback an app registers itself (a timer, a socket's
read) calls it too.

## What isn't here yet

- A title bar: the shell's window has none of its own (no controls to move or close it by,
  but the system's), and these views draw none.

- A lint of views against what the shell has (as `gtk/src/lint.js` against `gtk-manifest.json`):
  an unknown method is an error as the view is described, in the shell. `gpui-shell types`
  writes what a manifest would be made of.
- `focused`: read (core's `focusedIn` finds it) and shown as nothing. The shell focuses through
  a handle a view keeps (`cx.focus_handle()`, `track_focus`), and an `Input`, where `focused` is
  most wanted, makes its own and takes none.
- The native checks give an event to what the render described; they don't move a pointer.
