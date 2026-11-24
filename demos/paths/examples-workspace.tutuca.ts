// The paths tour's last example as a pure-tutuca module: every step in one app, a router, a
// provided theme, a filtered loop, lists in lists and a table. Its Page isn't the depth
// example's (examples.tutuca.ts), so it is a module of its own, with its own copy of the pieces
// it shares with the others: an imported component state type is a record here, not that
// component (only an imported interface is a component type).
import {
	button,
	div,
	each,
	field,
	h2,
	input,
	label,
	lookupBind,
	nav,
	provided,
	pushView,
	render,
	renderEach,
	renderIt,
	send,
	seqItem,
	sourceKey,
	span,
	table,
	tbody,
	td,
	tr,
} from "tutuca/view";

const CARD = "flex flex-col gap-5 rounded-box border border-base-300 bg-base-100 p-5";
const ROW = "flex items-center gap-3";
const TITLE = "text-xs font-bold uppercase opacity-60";

// --- the pieces the examples share -------------------------------------------------------

/** A counter with a label; compact is the same state as a badge with one button. */
export type Counter = { label: string; count: number };
export const Counter = {
	defaults: { label: "", count: 0 },
	view: div(
		{ class: ROW },
		span({ class: "w-16 text-sm opacity-70" }, field("label")),
		button({ class: "btn btn-sm", "on:click": send("dec") }, "−"),
		span({ class: "w-8 text-center text-xl font-bold tabular-nums" }, field("count")),
		button({ class: "btn btn-sm btn-primary", "on:click": send("inc") }, "+"),
	),
	views: {
		compact: button(
			{ class: "btn btn-sm btn-outline", "on:click": send("inc") },
			field("label"),
			" ",
			span({ class: "badge badge-primary" }, field("count")),
		),
	},
	on: {
		inc: {
			run(next, []: []) {
				next.count += 1;
			},
		},
		dec: {
			run(next, []: []) {
				next.count -= 1;
			},
		},
	},
};

export type Tag = { label: string; on: boolean; readonly tagClass: string };
export const Tag = {
	meta: {
		"https://tutuca.dev/meta/classes": {
			classes: "badge badge-primary badge-outline cursor-pointer",
		},
	},
	defaults: { label: "", on: false },
	queries: {
		get tagClass(): string {
			return this.on ? "badge badge-primary cursor-pointer" : "badge badge-outline cursor-pointer";
		},
	},
	view: button({ class: field("tagClass"), "on:click": send("flip") }, field("label")),
	on: {
		flip: {
			run(next, []: []) {
				next.on = !this.on;
			},
		},
	},
};

/** A todo: main is a line with its tags, row a table row. */
export type Todo = { label: string; done: boolean; tags: Tag[]; readonly labelClass: string };
export const Todo = {
	meta: { "https://tutuca.dev/meta/classes": { classes: "flex-1 line-through opacity-50" } },
	defaults: { label: "", done: false, tags: [] },
	queries: {
		get labelClass(): string {
			return this.done ? "flex-1 line-through opacity-50" : "flex-1";
		},
	},
	view: label(
		{ class: ROW },
		input({
			type: "checkbox",
			class: "checkbox checkbox-sm",
			checked: field("done"),
			"on:change": send("toggle"),
		}),
		span({ class: field("labelClass") }, field("label")),
		renderEach(field("tags")),
	),
	views: {
		row: tr(
			td(
				input({
					type: "checkbox",
					class: "checkbox checkbox-xs",
					checked: field("done"),
					"on:change": send("toggle"),
				}),
			),
			td({ class: field("labelClass") }, field("label")),
		),
	},
	on: {
		toggle: {
			run(next, []: []) {
				next.done = !this.done;
			},
		},
	},
};

export type Theme = { dark: boolean; readonly text: string };
export const Theme = {
	defaults: { dark: false },
	queries: {
		get text(): string {
			return this.dark ? "🌙 dark" : "☀️ light";
		},
	},
	view: button({ class: "btn btn-sm", "on:click": send("flip") }, field("text")),
	on: {
		flip: {
			run(next, []: []) {
				next.dark = !this.dark;
			},
		},
	},
};

export type Search = { text: string };
export const Search = {
	defaults: { text: "" },
	view: div(
		{ class: ROW },
		span({ class: "badge badge-outline" }, "🔎 ", field("text")),
		button({ class: "btn btn-xs", "on:click": send("clear") }, "clear"),
	),
	on: {
		clear: {
			run(next, []: []) {
				next.text = "";
			},
		},
	},
};
export type Sidebar = { search: Search };
export const Sidebar = {
	view: nav({ class: CARD }, span({ class: TITLE }, "Sidebar"), render(field("search"))),
};

export type Page = { title: string; sidebar: Sidebar; notes: Counter };
export const Page = {
	defaults: { title: "" },
	view: div(
		{ class: CARD },
		div(
			{ class: ROW },
			h2({ class: "flex-1 font-bold" }, field("title")),
			render(provided("theme")),
		),
		render(field("sidebar")),
		render(field("notes")),
	),
};

export type Workspace = {
	theme: Theme;
	pages: { [key: string]: Page };
	current: string;
	todos: Todo[];
};
export const Workspace = {
	meta: { "https://tutuca.dev/meta/classes": { classes: "tab tab-active" } },
	defaults: { pages: {}, current: "", todos: [] },
	provides: { theme: "theme" },
	loops: {
		nav: {
			enrich(key: string, item: Page) {
				return { tabClass: key === this.current ? "tab tab-active" : "tab" };
			},
		},
		open: {
			filter(key: number, todo: Todo): boolean {
				return !todo.done;
			},
		},
	},
	view: div(
		{ class: "flex flex-col gap-5" },
		div(
			{ class: "tabs tabs-box" },
			each(
				field("pages"),
				button(
					{ class: lookupBind("tabClass"), "on:click": send("pick", sourceKey()) },
					field("title"),
				),
				"nav",
			),
		),
		render(seqItem("pages", "current")),
		div(
			{ class: "grid grid-cols-2 gap-5" },
			div({ class: CARD }, span({ class: TITLE }, "Open"), renderEach(field("todos"), "open")),
			div(
				{ class: CARD },
				span({ class: TITLE }, "All"),
				table(
					{ class: "table table-sm" },
					pushView("row", each(field("todos"), tbody(renderIt()))),
				),
			),
		),
	),
	on: {
		pick: {
			run(next, [key]: [string]) {
				next.current = key;
			},
		},
	},
};
