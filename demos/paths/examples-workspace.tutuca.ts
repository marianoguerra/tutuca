// The paths tour's last example as a pure-tutuca module: every step in one app, a router, a
// provided theme, a filtered loop, lists in lists and a table. Its Page isn't the depth
// example's (examples.tutuca.ts), so it is a module of its own; the pieces it shares with the
// others it imports from there.
import {
	button,
	div,
	each,
	field,
	h2,
	lookupBind,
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
} from "tutuca/view";
import type { Counter, Sidebar, Theme, Todo } from "./examples.tutuca.ts";

const CARD = "flex flex-col gap-5 rounded-box border border-base-300 bg-base-100 p-5";
const ROW = "flex items-center gap-3";
const TITLE = "text-xs font-bold uppercase opacity-60";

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
