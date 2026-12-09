// What a playground is: the files of an example beside a bench (`bench/ui`) that has what
// they say on it. Its own components say only the files, which is open, and why the source
// failed when it did: the app, its stories, what lint found and the rest are the bench's.
// No DOM is touched here: it is an app as any other, shown by whoever has a page
// (playground/element), which is told what it can't do itself with a notification:
// `runWanted`, `resetWanted`, `fileOpened`.
import { benchSpec, benchSpecs } from "../bench/ui.js";
import { component } from "../porcelain/component.js";
import { messages } from "../porcelain/message.js";
import { Schema } from "../porcelain/schema.js";

// What whoever has the page tells it, and what it does itself.
const Msg = messages({
	sourced: { files: Schema.Array(Schema.String) },
	ran: {},
	failed: { why: Schema.String },
	openFile: { name: Schema.String },
	run: {},
	reset: {},
	toggleCode: {},
});
// What it wants of whoever has the page.
const Wanted = messages({ runWanted: {}, resetWanted: {}, fileOpened: { name: Schema.String } });

// A query that says yes or no of a name.
const OfName = { args: [Schema.String], returns: Schema.Boolean };

export const playgroundSpec = component({
	name: "Playground",
	model: Schema.Struct({
		// The files of the example by name, and the one in the editor.
		files: Schema.Array(Schema.String),
		open: Schema.String,
		isCollapsed: Schema.Boolean,
		// How many times the source ran.
		runs: Schema.Int,
		// Why the source as it is now gives nothing to show: "" when it does.
		failure: Schema.String,
		// What has on it what the source says.
		bench: Schema.Component(benchSpec),
	}),
	messages: Msg,
	notifies: Wanted,
	queries: { isOpen: OfName },
}).make({
	queries: {
		isOpen(name) {
			return this.open === name;
		},
	},
	on: {
		// The files of an example, as they were fetched: the first is the one edited.
		sourced: (draft, { files }) => {
			draft.files = files;
			draft.open = files[0] ?? "";
		},
		// The source ran: what it says is on the bench.
		ran: (draft) => {
			draft.runs += 1;
			draft.failure = "";
		},
		// It didn't: what was shown stays, with why beside it.
		failed: (draft, { why }) => {
			draft.failure = why;
		},
		openFile: (draft, { name }, context) => {
			draft.open = name;
			context.notify(Wanted.fileOpened({ name }));
		},
		run: (_draft, _args, context) => {
			context.notify(Wanted.runWanted());
		},
		reset: (_draft, _args, context) => {
			context.notify(Wanted.resetWanted());
		},
		toggleCode: (draft) => {
			draft.isCollapsed = !draft.isCollapsed;
		},
	},
	view: (h, m) =>
		h.div(
			{ class: h.if(m.isCollapsed, "playground collapsed", "playground") },
			h.section(
				{ class: "code", hidden: m.isCollapsed },
				h.nav(
					{ class: "files" },
					m.files.each((name) =>
						h.button(
							{
								class: h.if(m.isOpen(name), "file open", "file"),
								"on:click": Msg.openFile.with({ name }),
							},
							name,
						),
					),
				),
				// The editor is the page's to give: whatever it puts in this slot.
				h.div({ class: "editor" }, h.slot({ name: "editor" })),
				h.div(
					{ class: "bar" },
					h.button({ class: "run", title: "Ctrl+Enter", "on:click": Msg.run() }, "Run"),
					h.button({ "on:click": Msg.reset() }, "Reset"),
					h.span({ class: "hint" }, "Ctrl+Enter runs"),
				),
			),
			h.section(
				{ class: "shown" },
				h.button(
					{ class: "toggle", "on:click": Msg.toggleCode() },
					h.if(m.isCollapsed, "Show code", "Hide code"),
				),
				h.if(m.failure, h.pre({ class: "failure", role: "alert" }, m.failure)),
				m.bench.render(),
			),
		),
});

// The components of the playground: what its app is given the views of.
export const playgroundSpecs = [...benchSpecs, playgroundSpec];

// How it looks. It takes the colours and the faces of the page it is in, from the custom
// properties a page may set (--fg, --bg, --muted, --line, --line-strong, --subtle, --hover,
// --bad, --good, --font-sans, --font-mono: examples/site.css sets them all), and when the page
// sets none, from its text and its scheme, light or dark.
export const playgroundStyles = `
:host {
	display: block; container-type: inline-size;
	font: 14px/1.5 var(--font-sans, ui-sans-serif, system-ui, sans-serif);
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
/* What the app is shown in: as tall as the element, so a --playground-height of 100% fills it. */
:host > div { height: 100%; }
.playground {
	--pg-fg: var(--fg, CanvasText);
	--pg-bg: var(--bg, Canvas);
	--pg-muted: var(--muted, color-mix(in srgb, currentColor 60%, transparent));
	--pg-line: var(--line, color-mix(in srgb, currentColor 12%, transparent));
	--pg-strong: var(--line-strong, color-mix(in srgb, currentColor 22%, transparent));
	--pg-subtle: var(--subtle, color-mix(in srgb, currentColor 3%, transparent));
	--pg-hover: var(--hover, color-mix(in srgb, currentColor 7%, transparent));
	--pg-bad: var(--bad, light-dark(#d93036, #ff6166));
	--pg-good: var(--good, light-dark(#297a3a, #62c073));
	--pg-mono: var(--font-mono, ui-monospace, Menlo, Consolas, monospace);
	display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
	height: var(--playground-height, 24rem); overflow: hidden;
	border: 1px solid var(--pg-line); border-radius: 8px; background: var(--pg-bg);
}
.playground.collapsed { grid-template-columns: minmax(0, 1fr); }
.code, .shown { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.code { border-right: 1px solid var(--pg-line); }
nav {
	display: flex; align-items: stretch; gap: 0.25rem; min-height: 2.5rem; padding: 0 0.5rem;
	overflow-x: auto; border-bottom: 1px solid var(--pg-line); background: var(--pg-subtle);
}
.bar {
	display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; padding: 0.5rem;
	border-top: 1px solid var(--pg-line);
}
button { font: inherit; color: inherit; cursor: pointer; }
nav button {
	border: 0; border-radius: 0; background: none; padding: 0 0.6rem; white-space: nowrap;
	color: var(--pg-muted); box-shadow: inset 0 -2px 0 transparent; transition: color 0.15s;
}
nav button:hover, .file.open, .tab.current { color: var(--pg-fg); }
.file.open, .tab.current { box-shadow: inset 0 -2px 0 var(--pg-fg); }
.file { font: 12.5px/1 var(--pg-mono); }
.shown { position: relative; }
.shown > .toggle {
	position: absolute; top: 0; right: 0; height: 2.5rem; z-index: 1; border: 0; background: none;
	padding: 0 0.8rem; color: var(--pg-muted); font-size: 13px; white-space: nowrap;
}
.shown > .toggle:hover { color: var(--pg-fg); }
.shown > .bench > nav { padding-right: 6rem; }
.shown > .failure {
	margin: 0; padding: 0.6rem 1rem; max-height: 40%; overflow: auto; white-space: pre-wrap;
	color: var(--pg-bad); background: color-mix(in srgb, var(--pg-bad) 6%, transparent);
	border-bottom: 1px solid var(--pg-line); font: 12px/1.5 var(--pg-mono); order: 1;
}
.shown > .bench { flex: 1; order: 2; }
.bar button {
	border: 1px solid var(--pg-strong); border-radius: 6px; background: var(--pg-bg);
	padding: 0.2rem 0.75rem; font-weight: 500; transition: background 0.15s;
}
.bar button:hover { background: var(--pg-hover); }
.bar .run { background: var(--pg-fg); border-color: var(--pg-fg); color: var(--pg-bg); }
.bar .run:hover { background: color-mix(in srgb, var(--pg-fg) 85%, var(--pg-bg)); }
:focus-visible { outline: 2px solid var(--pg-fg); outline-offset: -2px; }
.hint { color: var(--pg-muted); }
.hint { margin-left: auto; font-size: 12px; }
.editor { flex: 1; min-height: 0; overflow: auto; display: flex; }
::slotted(*) { flex: 1; min-width: 0; }
@container (max-width: 640px) {
	.playground { grid-template-columns: minmax(0, 1fr); height: auto; }
	.code { border-right: none; border-bottom: 1px solid var(--pg-line); }
	.editor { height: var(--playground-height, 24rem); flex: none; }
	.shown { min-height: 16rem; }
}
`;
