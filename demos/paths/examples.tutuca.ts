// The paths tour's examples as a pure-tutuca module: the pieces they share, then one new kind
// of path step at a time, then small apps that combine them. The tour's example records (id,
// title, idea, which components, make) stay in examples.js: a make is the page's, not a
// component's. The workspace example has its own Page, so it is its own module
// (examples-workspace.tutuca.ts).
import {
	button,
	div,
	each,
	field,
	input,
	label,
	li,
	lookupBind,
	nav,
	provided,
	render,
	renderEach,
	renderIt,
	send,
	seqItem,
	sourceKey,
	span,
	strong,
	td,
	tr,
	ul,
	when,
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

/** A todo without tags, for the examples that are about the list. */
export type Task = { label: string; done: boolean; readonly labelClass: string };
export const Task = {
	meta: { "https://tutuca.dev/meta/classes": { classes: "flex-1 line-through opacity-50" } },
	defaults: { label: "", done: false },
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
	),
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

// --- one step at a time ------------------------------------------------------------------

/** field: the same component at two paths, .home and .away. */
export type Scoreboard = { home: Counter; away: Counter };
export const Scoreboard = {
	view: div({ class: CARD }, render(field("home")), render(field("away"))),
};

/** depth: a path is a list of steps, .sidebar then .search. */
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
export type Article = { likes: Counter };
export const Article = {
	view: div({ class: CARD }, span({ class: TITLE }, "Article"), render(field("likes"))),
};
export type Page = { sidebar: Sidebar; article: Article };
export const Page = {
	view: div(
		{ class: "grid grid-cols-2 gap-5" },
		render(field("sidebar")),
		render(field("article")),
	),
};

/** views: a view is not a step, two places in the page, one path, one state. */
export type Dashboard = { count: Counter };
export const Dashboard = {
	view: div(
		{ class: CARD },
		div({ class: "flex justify-end" }, render(field("count"), "compact")),
		render(field("count")),
	),
};

/** list: renderEach makes each item a step, [0], [1], [2]. */
export type Counters = { counters: Counter[] };
export const Counters = {
	defaults: { counters: [] },
	view: div(
		{ class: CARD },
		renderEach(field("counters")),
		button({ class: "btn btn-sm self-start", "on:click": send("add") }, "Add a counter"),
	),
	on: {
		add: {
			run(next, [], ctx) {
				next.counters.push(ctx.make("Counter", { label: `#${this.counters.length + 1}` }));
			},
		},
	},
};

/** each: items that aren't components are no step in the tree, but a frame in the path. */
export type Checklist = { items: { title: string; done: boolean }[] };
export const Checklist = {
	defaults: { items: [] },
	view: ul(
		{ class: CARD },
		each(
			field("items"),
			li(
				{ class: ROW },
				label(
					{ class: "flex flex-1 items-center gap-2" },
					input({
						type: "checkbox",
						class: "checkbox checkbox-sm",
						checked: field("done"),
						"on:change": send("toggle", sourceKey()),
					}),
					span(field("title")),
				),
				button({ class: "btn btn-xs btn-ghost", "on:click": send("remove", sourceKey()) }, "✕"),
			),
		),
	),
	on: {
		toggle: {
			run(next, [i]: [number]) {
				const item = next.items[i];
				if (item === undefined) return;
				item.done = !item.done;
			},
		},
		remove: {
			run(next, [i]: [number]) {
				next.items.splice(i, 1);
			},
		},
	},
};

/** it: each + renderIt, ✕ belongs to the list at [1], the checkbox to the Task inside it. */
export type TodoList = { todos: Task[] };
export const TodoList = {
	defaults: { todos: [] },
	view: ul(
		{ class: CARD },
		each(
			field("todos"),
			li(
				{ class: ROW },
				div({ class: "flex-1" }, renderIt()),
				button({ class: "btn btn-xs btn-ghost", "on:click": send("remove", sourceKey()) }, "✕"),
			),
		),
	),
	on: {
		remove: {
			run(next, [i]: [number]) {
				next.todos.splice(i, 1);
			},
		},
	},
};

/** filter: a loop keeps keys, not positions, the second open todo is still [2]. */
export type OpenTodos = { todos: Task[] };
export const OpenTodos = {
	defaults: { todos: [] },
	loops: {
		open: {
			filter(key: number, todo: Task): boolean {
				return !todo.done;
			},
		},
	},
	view: div(
		{ class: "grid grid-cols-2 gap-5" },
		div({ class: CARD }, span({ class: TITLE }, "Open"), renderEach(field("todos"), "open")),
		div({ class: CARD }, span({ class: TITLE }, "All"), renderEach(field("todos"))),
	),
};

/** keys: keys can be names, ["kitchen"] instead of [0]. */
export type Room = { name: string; lights: boolean; readonly text: string };
export const Room = {
	defaults: { name: "", lights: false },
	queries: {
		get text(): string {
			return this.lights ? "💡 on" : "🌑 off";
		},
	},
	view: div(
		{ class: ROW },
		span({ class: "w-20" }, field("name")),
		button({ class: "btn btn-sm", "on:click": send("flip") }, field("text")),
	),
	on: {
		flip: {
			run(next, []: []) {
				next.lights = !this.lights;
			},
		},
	},
};
export type House = { rooms: { [key: string]: Room } };
export const House = {
	defaults: { rooms: {} },
	view: div({ class: CARD }, renderEach(field("rooms"))),
};

/** index: seqItem, the step reads .current to know which of .tabs it is. */
export type Tab = { title: string; likes: number };
export const Tab = {
	defaults: { title: "", likes: 0 },
	view: div(
		{ class: ROW },
		strong(field("title")),
		button({ class: "btn btn-sm", "on:click": send("like") }, "👍 ", field("likes")),
	),
	on: {
		like: {
			run(next, []: []) {
				next.likes += 1;
			},
		},
	},
};
// The buttons that pick one of a collection's items: each sends pick with the item's key (the
// JS makes them with a helper, picker(name, loop); a view here is written out where it is).
export type Tabs = { tabs: Tab[]; current: number };
export const Tabs = {
	meta: { "https://tutuca.dev/meta/classes": { classes: "tab tab-active" } },
	defaults: { tabs: [], current: 0 },
	constraints: { current: { int: true, min: 0 } },
	loops: {
		nav: {
			enrich(key: number, item: Tab) {
				return { tabClass: key === this.current ? "tab tab-active" : "tab" };
			},
		},
	},
	view: div(
		{ class: CARD },
		div(
			{ class: "tabs tabs-box" },
			each(
				field("tabs"),
				button(
					{ class: lookupBind("tabClass"), "on:click": send("pick", sourceKey()) },
					field("title"),
				),
				"nav",
			),
		),
		render(seqItem("tabs", "current")),
	),
	on: {
		pick: {
			run(next, [i]: [number]) {
				next.current = i;
			},
		},
	},
};

/** route: the same step over a map, .current holds a name. */
export type Router = { pages: { [key: string]: Tab }; current: string };
export const Router = {
	meta: { "https://tutuca.dev/meta/classes": { classes: "tab tab-active" } },
	defaults: { pages: {}, current: "" },
	loops: {
		nav: {
			enrich(key: string, item: Tab) {
				return { tabClass: key === this.current ? "tab tab-active" : "tab" };
			},
		},
	},
	view: div(
		{ class: CARD },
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
	),
	on: {
		pick: {
			run(next, [key]: [string]) {
				next.current = key;
			},
		},
	},
};

/** provided: rendered in the toolbar, but its state is the App's .theme. */
// biome-ignore lint/complexity/noBannedTypes: a component with no fields
export type Toolbar = {};
export const Toolbar = {
	view: div(
		{ class: CARD },
		span({ class: TITLE }, "Toolbar"),
		div({ class: ROW }, span("Theme, from above:"), render(provided("theme"))),
	),
};
export type Editor = { toolbar: Toolbar };
export const Editor = {
	view: div({ class: CARD }, span({ class: TITLE }, "Editor"), render(field("toolbar"))),
};
export type App = { theme: Theme; editor: Editor };
export const App = {
	provides: { theme: "theme" },
	view: div(
		{ class: CARD },
		div({ class: ROW }, span({ class: TITLE }, "App"), render(field("theme"))),
		render(field("editor")),
	),
};

/** if: the tree follows the state, a step exists only while its branch renders. */
export type Disclosure = { open: boolean; details: Counter; readonly text: string };
export const Disclosure = {
	defaults: { open: false },
	queries: {
		get text(): string {
			return this.open ? "▾ Hide details" : "▸ Show details";
		},
	},
	view: div(
		{ class: CARD },
		button({ class: "btn btn-sm self-start", "on:click": send("flip") }, field("text")),
		when(field("open"), render(field("details")), ""),
	),
	on: {
		flip: {
			run(next, []: []) {
				next.open = !this.open;
			},
		},
	},
};

// --- the steps together ------------------------------------------------------------------

/** nested: a longer path, .todos[1] then .tags[0], one frame per loop item. */
export type TaggedTodos = { todos: Todo[] };
export const TaggedTodos = {
	defaults: { todos: [] },
	view: div({ class: CARD }, renderEach(field("todos"))),
};

/**
 * notify: a line tells whoever is above it what happened, it can't remove itself from a list
 * it doesn't own; the cart passes changed on, the shop handles it.
 */
export type Line = { name: string; price: number; quantity: number };
export interface LineNotifies {
	changed(): void;
	removeLine(): void;
}
export const Line = {
	defaults: { name: "", price: 0, quantity: 1 },
	constraints: { quantity: { int: true, min: 0 } },
	view: div(
		{ class: ROW },
		span({ class: "flex-1" }, field("name")),
		button({ class: "btn btn-xs", "on:click": send("step", -1) }, "−"),
		span({ class: "w-6 text-center tabular-nums" }, field("quantity")),
		button({ class: "btn btn-xs", "on:click": send("step", 1) }, "+"),
		button({ class: "btn btn-xs btn-ghost", "on:click": send("remove") }, "✕"),
	),
	on: {
		step: {
			run(next, [by]: [number], ctx) {
				next.quantity = Math.max(0, this.quantity + by);
				ctx.notify("changed", []);
			},
		},
		remove: {
			run(next, [], ctx) {
				ctx.notify("removeLine", []);
			},
		},
	},
};
export type Cart = { lines: Line[]; readonly total: string };
export const Cart = {
	defaults: { lines: [] },
	queries: {
		get total(): string {
			return this.lines.reduce((sum, line) => sum + line.price * line.quantity, 0).toFixed(2);
		},
	},
	view: div(
		{ class: CARD },
		span({ class: TITLE }, "Cart"),
		renderEach(field("lines")),
		strong({ class: "self-end" }, "Total $", field("total")),
	),
	on: {
		// It handles removeLine and stops it there; changed it has no handler for, so that one
		// passes through to the shop.
		removeLine: {
			sourceKey: { keyOf: "lines" },
			run(next, [], ctx) {
				if (ctx.sourceKey !== undefined) next.lines.splice(ctx.sourceKey, 1);
				ctx.stopNext();
			},
		},
	},
};
export type Shop = { cart: Cart; edits: number };
export const Shop = {
	defaults: { edits: 0 },
	view: div(
		{ class: CARD },
		div(
			{ class: ROW },
			span({ class: TITLE }, "Shop"),
			span({ class: "badge" }, field("edits"), " edits"),
		),
		render(field("cart")),
	),
	on: {
		changed: {
			run(next, []: []) {
				next.edits += 1;
			},
		},
	},
};

/** sendAt: the playlist tells the track .current picks to stop. */
export type Track = { title: string; playing: boolean; readonly text: string };
export interface TrackNotifies {
	chosen(): void;
}
export const Track = {
	defaults: { title: "", playing: false },
	queries: {
		get text(): string {
			return this.playing ? "▶ playing" : "⏸ stopped";
		},
	},
	view: div(
		{ class: ROW },
		span({ class: "flex-1" }, field("title")),
		span({ class: "text-xs opacity-60" }, field("text")),
		button({ class: "btn btn-xs", "on:click": send("choose") }, "play"),
	),
	views: {
		now: div(
			{ class: ROW },
			span({ class: TITLE }, "Now"),
			strong(field("title")),
			span(field("text")),
		),
	},
	on: {
		choose: {
			run(next, [], ctx) {
				next.playing = true;
				ctx.notify("chosen", []);
			},
		},
		stop: {
			run(next, []: []) {
				next.playing = false;
			},
		},
	},
};
export type Playlist = { tracks: Track[]; current: number };
export const Playlist = {
	defaults: { tracks: [], current: 0 },
	constraints: { current: { int: true, min: 0 } },
	view: div(
		{ class: CARD },
		renderEach(field("tracks")),
		div(
			{ class: "flex items-center gap-2 border-t border-base-300 pt-2" },
			div({ class: "flex-1" }, render(seqItem("tracks", "current"), "now")),
			button({ class: "btn btn-sm", "on:click": send("stopCurrent") }, "Stop"),
		),
	),
	on: {
		// Down by selector: the track .current picks, wherever it is by then.
		stopCurrent: {
			run(next, [], ctx) {
				ctx.sendAt("stop", [], { seqItem: "tracks", keyField: "current" });
			},
		},
		// Up from a track: it's the current one now, and the one before stops.
		chosen: {
			sourceKey: { keyOf: "tracks" },
			run(next, [], ctx) {
				const before = this.current;
				const at = ctx.sourceKey;
				if (at === undefined) return;
				next.current = at;
				if (before !== at) ctx.sendAt("stop", [], { item: "tracks", key: before });
				ctx.stopNext();
			},
		},
	},
};

/** jump: the path says how it was reached, .cards[1] then *theme; the state is the board's. */
export type Card = { title: string; votes: number };
export const Card = {
	defaults: { title: "", votes: 0 },
	view: div(
		{ class: ROW },
		span({ class: "flex-1" }, field("title")),
		button({ class: "btn btn-xs", "on:click": send("vote") }, "▲ ", field("votes")),
		render(provided("theme")),
	),
	on: {
		vote: {
			run(next, []: []) {
				next.votes += 1;
			},
		},
	},
};
export type Board = { theme: Theme; cards: Card[] };
export const Board = {
	defaults: { cards: [] },
	provides: { theme: "theme" },
	view: div({ class: CARD }, span({ class: TITLE }, "Board"), renderEach(field("cards"))),
};
