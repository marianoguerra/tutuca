<!-- BEGIN:gtkx-agent-rules -->

## GTKX

GTKX applications are Adwaita-first, with GTK4 underneath. Most GNOME UI code in your training data is C, PyGObject, Vala or GJS, and almost none of it is valid here. Check the rules below against what you are about to write.

- Start application shells with `AdwApplication` and `AdwApplicationWindow`. Freeform windows normally use `AdwToolbarView` and `AdwHeaderBar`; navigation containers own their Adwaita chrome. Prefer Adwaita for structure, navigation, dialogs, rows, and adaptive patterns; use GTK4 for lower-level primitives.
- Children are JSX, never `.append()`, `pack_start()`, `set_child()` or `add()`.
- Signals are props: `onClicked`, not `widget.connect("clicked", ...)`.
- Props are camelCase: `marginTop`, not `margin-top` or `margin_top`.
- There is no `Gtk.Template`, no `.ui` XML, and no `GtkBuilder`. The JSX tree is the definition.
- Elements come from `@gtkx/jsx/<namespace>` and classes, enums and functions from `@gtkx/gi/<namespace>`. Both are generated for this project by `gtkx codegen`, not installed from npm, so they match the GIR libraries this project declares.

Read `.gtkx/reference/index.md` before writing widget code. It is generated from this project's own GIR libraries and has a page for every JSX element, which is the authority on the element's props, signals and methods. Do not infer a prop from another toolkit, from a C function name, or from a similar element.

The reference has no pages for anything that is not an element, such as namespace functions, interfaces, records and all of GLib. For those, read the generated declarations of `@gtkx/gi/<namespace>` in `node_modules/@gtkx/gi/<namespace>/`, or look the name up with the gtkx MCP server's `gtkx_get_api_docs`.

| Command        | What it does                                                |
| -------------- | ----------------------------------------------------------- |
| `gtkx dev`     | Run the app with fast refresh                               |
| `gtkx codegen` | Regenerate bindings and this reference                      |
| `gtkx cleanup` | Remove stale headless runtime and compile cache directories |
| `tsc --noEmit` | Typecheck                                                   |

Never call UI work done without looking at the running app. With `gtkx dev` up, the gtkx MCP server exposes the live widget tree, queries, clicks and screenshots; use them to confirm the change landed.

The GTKX guide is available as Markdown: https://gtkx.dev/v2/llms.txt lists every page and https://gtkx.dev/v2/llms-full.txt holds the full text.

This block is written by `gtkx codegen`. Anything outside the markers is yours and is left alone, and committing the block with your work keeps the tree clean.

<!-- END:gtkx-agent-rules -->

# This package

This package is a tutuca target, not a gtkx React app: no JSX, and nothing from `@gtkx/react`.
Views are tutuca views in the `gtk` dialect (`src/dialect.js`); `src/backend-gi.js` drives
`@gtkx/gi` imperatively (`new Gtk.Box`, `setProperty`, `on`, `append`). The rules above about
JSX, props and `.append()` are for React apps: what holds here is in README.md. The look is
Adwaita's own: stock widgets and style classes before CSS.
