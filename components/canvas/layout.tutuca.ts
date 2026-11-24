// The canvas's holes and builtin layouts (layout.js) as a pure-tutuca module: components one
// under the other (VBox), side by side (HBox), in a grid (Grid) or as tabs (Tabs), each slot
// starting as a Hole. A layout has a main view and an edit view with what edits it: × removes a
// slot, + adds a hole, and the grid's - and + change its columns.
//
// A hole becomes what's picked there, asking the host what that can be: componentKinds lists
// the kinds it can become and makeComponent makes the one picked. Both are the page's to
// answer (layout.js's kindHandlers(kinds) does, registered as the scope's ask handlers: they
// read the asker's scope's specs and metas and run each kind's recipe, which a module can't).
// It notifies become with what's made, which the nearest layout or canvas puts in its place.

import { get, itemsOf, kindOf, range } from "tutuca/data";
import {
	button,
	div,
	each,
	field,
	input,
	li,
	p,
	renderIt,
	send,
	sourceKey,
	span,
	targetValue,
	ul,
	when,
} from "tutuca/view";

export type Choice = { id: string; title: string };
/** What componentKinds says of a kind: agent, whether an agent can drive what it makes, and
 * samples, the samples it can start from. */
export type Kind = {
	id: string;
	label: string;
	blurb: string;
	choices: Choice[];
	agent: boolean;
	samples: Choice[];
};
const NO_CHOICES: Choice[] = [];
const NO_ARGS: unknown[] = [];

// A host's kind, when it is one (layout.js's isKind: an id, a label and choices of ids and
// titles), as the record the hole keeps.
function choicesOf(value: unknown): Choice[] {
	const out: Choice[] = [];
	for (const c of itemsOf(value)) {
		const id = get(c, "id");
		const title = get(c, "title");
		if (typeof id === "string" && typeof title === "string") out.push({ id, title });
	}
	return out;
}
function isChoiceList(value: unknown): boolean {
	return (
		kindOf(value) === "list" &&
		itemsOf(value).every(
			(c) => typeof get(c, "id") === "string" && typeof get(c, "title") === "string",
		)
	);
}
function kindsOf(value: unknown): Kind[] {
	const out: Kind[] = [];
	for (const k of itemsOf(value)) {
		const id = get(k, "id");
		const label = get(k, "label");
		const blurb = get(k, "blurb");
		const agent = get(k, "agent");
		if (typeof id === "string" && typeof label === "string" && isChoiceList(get(k, "choices")))
			out.push({
				id,
				label,
				blurb: typeof blurb === "string" ? blurb : "",
				choices: choicesOf(get(k, "choices")),
				agent: agent === true,
				samples: choicesOf(get(k, "samples")),
			});
	}
	return out;
}

const MENU =
	"choices menu menu-sm w-full flex-nowrap overflow-y-auto rounded-box border border-base-300 bg-base-100";

export type HoleStep = "closed" | "kind" | "choice";
/** An empty slot: + asks what it can become and lists it, picking one (and then one of its
 * choices, if it has them) asks for it to be made. */
export type Hole = {
	/** A meta URI: only what says something under it can go here ("" for anything). */
	meta: string;
	step: HoleStep;
	/** The host's answer to componentKinds, while the menu is open. */
	kinds: Kind[];
	/** The kind whose choices are listed. */
	kindId: string;
	/** Why the last ask failed, empty when it didn't. */
	error: string;
	readonly isClosed: boolean;
	readonly isPickingKind: boolean;
	readonly choiceList: Choice[];
	readonly hasError: boolean;
};
export interface HoleAsks {
	/** The kinds that can go here, as the page's kindHandlers lists them (with meta, only those
	 * whose component says something under it). */
	componentKinds(meta: string): unknown;
	/** The kind id made (with choice, one of its choices or samples), as { content, label, width }. */
	makeComponent(id: string, choice: string | null): unknown;
}
export interface HoleNotifies {
	/** To the nearest layout or canvas: put content here, labeled label, width wide. */
	become(content: Component, label: string, width: number): void;
}

export const Hole = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Empty",
			icon: "",
			description: "An empty slot, to put a component in.",
		},
		"https://tutuca.dev/meta/canvas": { width: 240, transparent: true },
	},
	defaults: { meta: "", step: "closed", kinds: [], kindId: "", error: "" },
	sync: { step: "none", kinds: "none", kindId: "none", error: "none" },
	queries: {
		get isClosed(): boolean {
			return this.step === "closed";
		},
		get isPickingKind(): boolean {
			return this.step === "kind";
		},
		get choiceList(): Choice[] {
			return this.kinds.find((k) => k.id === this.kindId)?.choices ?? NO_CHOICES;
		},
		get hasError(): boolean {
			return this.error !== "";
		},
	},
	view: div(
		{
			class:
				"layout-root flex min-h-24 items-center justify-center rounded-box border-2 border-dashed border-primary/60 bg-base-100/60 p-2",
		},
		when(
			field("isClosed"),
			button(
				{
					class: "btn btn-circle btn-ghost btn-sm text-lg",
					title: "Put a component here",
					"on:click": send("open"),
				},
				"+",
			),
			div(
				{ class: "flex w-full flex-col items-stretch gap-1" },
				when(
					field("isPickingKind"),
					ul(
						{ class: `${MENU} max-h-80` },
						each(
							field("kinds"),
							li(
								button(
									{
										"data-choice": field("id"),
										title: field("blurb"),
										"on:click": send("pick", sourceKey()),
									},
									field("label"),
								),
							),
						),
					),
					ul(
						{ class: `${MENU} max-h-64` },
						each(
							field("choiceList"),
							li(
								button(
									{
										"data-choice": field("id"),
										value: field("id"),
										"on:click": send("pickChoice", targetValue()),
									},
									field("title"),
								),
							),
						),
					),
				),
				when(field("hasError"), p({ class: "text-center text-xs text-error" }, field("error")), ""),
				button({ class: "btn btn-ghost btn-xs", "on:click": send("close") }, "cancel"),
			),
		),
	),
	on: {
		open: {
			run(next, []: [], ctx) {
				next.error = "";
				ctx.ask("componentKinds", this.meta === "" ? NO_ARGS : [this.meta]);
			},
		},
		close: {
			run(next, []: []) {
				next.step = "closed";
				next.kinds = [];
				next.error = "";
			},
		},
		pick: {
			constraints: { at: { keyOf: "kinds" } },
			run(next, [at]: [number], ctx) {
				const kind = this.kinds[at];
				if (kind === undefined) return;
				if (kind.choices.length > 0) {
					next.step = "choice";
					next.kindId = kind.id;
				} else ctx.ask("makeComponent", [kind.id, null]);
			},
		},
		pickChoice: {
			run(next, [id]: [string], ctx) {
				if (this.choiceList.some((c) => c.id === id)) ctx.ask("makeComponent", [this.kindId, id]);
			},
		},
	},
	answers: {
		componentKinds: {
			ok(next, [kinds]: [unknown], ctx) {
				const listed = kindsOf(kinds);
				next.kinds = listed;
				next.step = "kind";
				if (listed.length === 0) next.error = "Nothing can go here.";
			},
			error(next, [error]: [unknown], ctx) {
				next.step = "kind";
				next.error = `What can go here couldn't be listed: ${tutuca.errorMessage(error)}`;
			},
			unhandled(next, []: [], ctx) {
				next.step = "kind";
				next.error = "Nothing can go here: the host lists no component kinds.";
			},
		},
		makeComponent: {
			ok(next, [made]: [unknown], ctx) {
				const content = get(made, "content");
				const label = get(made, "label");
				const width = get(made, "width");
				if (typeof label !== "string" || !Number.isInteger(width) || content === undefined) {
					next.error = "The host made something that can't go here.";
					return;
				}
				ctx.notify("become", [content, label, width]);
			},
			error(next, [error]: [unknown], ctx) {
				next.error = `It couldn't be made: ${tutuca.errorMessage(error)}`;
			},
			unhandled(next, []: [], ctx) {
				next.error = "Nothing can be made here: the host makes no components.";
			},
		},
	},
};

// A slot's buttons show while it's hovered and no slot inside it is, so a nested layout's
// don't cover its parent's.
const ON_HOVER =
	"opacity-0 pointer-events-none focus-visible:opacity-100 [.layout-slot:hover:not(:has(.layout-slot:hover))>&]:opacity-100 [.layout-slot:hover:not(:has(.layout-slot:hover))>&]:pointer-events-auto";
const EDITED = "outline-1 outline-dashed -outline-offset-1 outline-base-content/50 p-2";
// What's in a slot fills it; a layout or a hole in it stays see-through, anything else gets a
// background of its own.
const BACKED =
	"[&>:not(.layout-root)]:rounded-box [&>:not(.layout-root)]:bg-base-100 [&>:not(.layout-root)]:p-2";
const SLOT = `layout-slot relative grid min-w-0 [:where(&)>*]:w-full [:where(&)>*]:h-full ${BACKED}`;

// The items in their slots, used: each in a div with cls.
function slots(cls: string): unknown {
	return each(field("items"), div({ class: `${SLOT} ${cls}` }, renderIt()));
}
// The items in their slots, edited: each with a × to remove it.
function editedSlots(cls: string): unknown {
	return each(
		field("items"),
		div(
			{ class: `${SLOT} ${cls}` },
			renderIt(),
			button(
				{
					class: `slot-remove btn btn-xs btn-circle btn-ghost absolute -right-1 -top-1 z-10 text-error ${ON_HOVER}`,
					title: "Remove this slot",
					"on:click": send("removeAt", sourceKey()),
				},
				"×",
			),
		),
	);
}
function addButton(title: string, cls: string): unknown {
	return button(
		{
			class: `slot-add btn btn-xs btn-circle btn-ghost self-center ${cls}`,
			title,
			"on:click": send("add"),
		},
		"+",
	);
}

export type VBox = { items: Component[] };
export const VBox = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Vertical box",
			icon: "⬇️",
			description: "Components one under the other.",
		},
		"https://tutuca.dev/meta/canvas": { width: 320, transparent: true },
	},
	defaults: { items: [] },
	view: div({ class: "layout-root vbox flex flex-col items-stretch gap-2" }, slots("")),
	views: {
		edit: div(
			{ class: `layout-root vbox flex flex-col items-stretch gap-2 ${EDITED}` },
			editedSlots(""),
			addButton("Add a slot below", ""),
		),
	},
	on: {
		add: {
			run(next, []: [], ctx) {
				next.items.push(ctx.make("Hole", {}));
			},
		},
		removeAt: {
			constraints: { at: { keyOf: "items" } },
			run(next, [at]: [number]) {
				next.items.splice(at, 1);
			},
		},
		become: {
			sourceKey: { keyOf: "items" },
			constraints: { width: { int: true, min: 0 } },
			run(next, [content, label, width]: [Component, string, number], ctx) {
				ctx.stopNext();
				const at = ctx.sourceKey;
				if (at !== undefined) next.items[at] = content;
			},
		},
	},
};

export type HBox = { items: Component[] };
export const HBox = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Horizontal box",
			icon: "➡️",
			description: "Components side by side.",
		},
		"https://tutuca.dev/meta/canvas": { width: 560, transparent: true },
	},
	defaults: { items: [] },
	view: div({ class: "layout-root hbox flex flex-row items-stretch gap-2" }, slots("flex-1")),
	views: {
		edit: div(
			{ class: `layout-root hbox flex flex-row items-stretch gap-2 ${EDITED}` },
			editedSlots("flex-1"),
			addButton("Add a slot to the right", ""),
		),
	},
	on: {
		add: {
			run(next, []: [], ctx) {
				next.items.push(ctx.make("Hole", {}));
			},
		},
		removeAt: {
			constraints: { at: { keyOf: "items" } },
			run(next, [at]: [number]) {
				next.items.splice(at, 1);
			},
		},
		become: {
			sourceKey: { keyOf: "items" },
			constraints: { width: { int: true, min: 0 } },
			run(next, [content, label, width]: [Component, string, number], ctx) {
				ctx.stopNext();
				const at = ctx.sourceKey;
				if (at !== undefined) next.items[at] = content;
			},
		},
	},
};

const MAX_COLUMNS = 6;

export type Grid = {
	items: Component[];
	columns: number;
	readonly gridStyle: string;
	readonly rows: number;
	readonly atMinColumns: boolean;
	readonly atMaxColumns: boolean;
};
export const Grid = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Grid",
			icon: "▦",
			description: "Components in rows and columns.",
		},
		"https://tutuca.dev/meta/canvas": { width: 560, transparent: true },
	},
	defaults: { items: [], columns: 2 },
	constraints: { columns: { int: true, min: 1, max: 6 } },
	queries: {
		get gridStyle(): string {
			return `grid-template-columns:repeat(${this.columns},minmax(0,1fr))`;
		},
		// Rows, the last one maybe not full.
		get rows(): number {
			return Math.ceil(this.items.length / this.columns);
		},
		get atMinColumns(): boolean {
			return this.columns <= 1;
		},
		get atMaxColumns(): boolean {
			return this.columns >= MAX_COLUMNS;
		},
	},
	view: div({ class: "layout-root grid-box grid gap-2", style: field("gridStyle") }, slots("")),
	views: {
		edit: div(
			{ class: `layout-root grid-box flex flex-col gap-2 ${EDITED}` },
			div(
				{ class: "flex flex-wrap items-center gap-1 text-xs" },
				button(
					{
						class: "btn btn-xs",
						title: "Fewer columns",
						disabled: field("atMinColumns"),
						"on:click": send("fewerColumns"),
					},
					"-",
				),
				span({ class: "tabular-nums" }, field("columns"), " columns"),
				button(
					{
						class: "btn btn-xs",
						title: "More columns",
						disabled: field("atMaxColumns"),
						"on:click": send("moreColumns"),
					},
					"+",
				),
				span({ class: "tabular-nums opacity-60" }, field("rows"), " rows"),
			),
			div(
				{ class: "grid gap-2", style: field("gridStyle") },
				editedSlots(""),
				addButton("Add a cell", "justify-self-start"),
			),
		),
	},
	on: {
		add: {
			run(next, []: [], ctx) {
				next.items.push(ctx.make("Hole", {}));
			},
		},
		removeAt: {
			constraints: { at: { keyOf: "items" } },
			run(next, [at]: [number]) {
				next.items.splice(at, 1);
			},
		},
		become: {
			sourceKey: { keyOf: "items" },
			constraints: { width: { int: true, min: 0 } },
			run(next, [content, label, width]: [Component, string, number], ctx) {
				ctx.stopNext();
				const at = ctx.sourceKey;
				if (at !== undefined) next.items[at] = content;
			},
		},
		moreColumns: {
			run(next, []: []) {
				next.columns = Math.min(this.columns + 1, MAX_COLUMNS);
			},
		},
		fewerColumns: {
			run(next, []: []) {
				next.columns = Math.max(this.columns - 1, 1);
			},
		},
	},
};

// The tabs' headers: each one's label ("Tab n" while its name is empty), the name given and its
// class, the active one marked.
type TabHeader = {
	name: string;
	defaultLabel: string;
	label: string;
	cls: string;
	selected: string;
};
function tabHeaders(
	count: number,
	labels: Readonly<string[]>,
	active: number,
	cls: string,
): TabHeader[] {
	return range(0, count).map((i) => {
		const name = labels[i] ?? "";
		const defaultLabel = `Tab ${i + 1}`;
		const on = i === active;
		return {
			name,
			defaultLabel,
			label: name === "" ? defaultLabel : name,
			cls: on ? `tab tab-active ${cls}` : `tab ${cls}`,
			selected: on ? "true" : "false",
		};
	});
}
const PANEL = `tab-panel grid [:where(&)>*]:w-full [:where(&)>*]:h-full ${BACKED}`;

/** Components as tabs, one shown at a time, each with a name ("Tab n" until it's given one). */
export type Tabs = {
	items: Component[];
	/** The tabs' names, by item; a missing or empty one shows as "Tab n". */
	labels: string[];
	active: number;
	readonly headers: TabHeader[];
	readonly editedHeaders: TabHeader[];
};
export const Tabs = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Tabs",
			icon: "🗂",
			description: "Components as tabs, one shown at a time.",
		},
		"https://tutuca.dev/meta/canvas": { width: 480, transparent: true },
		// The cls of tabHeaders.
		"https://tutuca.dev/meta/classes": { classes: "tab tab-active gap-1" },
	},
	defaults: { items: [], labels: [], active: 0 },
	constraints: { active: { int: true, min: 0 } },
	invariants: {
		activeInRange() {
			return this.items.length === 0 || this.active < this.items.length;
		},
	},
	loops: {
		// Only the active tab's panel.
		shown: {
			iter(items: Component[], prepared: unknown): [number, Component][] {
				const out: [number, Component][] = [];
				const item = items[this.active];
				if (item !== undefined) out.push([this.active, item]);
				return out;
			},
		},
	},
	queries: {
		get headers(): TabHeader[] {
			return tabHeaders(this.items.length, this.labels, this.active, "");
		},
		get editedHeaders(): TabHeader[] {
			return tabHeaders(this.items.length, this.labels, this.active, "gap-1");
		},
	},
	view: div(
		{ class: "layout-root tabs-box flex flex-col gap-2" },
		div(
			{ role: "tablist", class: "tabs tabs-border" },
			each(
				field("headers"),
				button(
					{
						role: "tab",
						class: field("cls"),
						"aria-selected": field("selected"),
						"on:click": send("select", sourceKey()),
					},
					field("label"),
				),
			),
		),
		each(field("items"), div({ class: PANEL }, renderIt()), "shown"),
	),
	views: {
		edit: div(
			{ class: `layout-root tabs-box flex flex-col gap-2 ${EDITED}` },
			div(
				{ role: "tablist", class: "tabs tabs-border" },
				each(
					field("editedHeaders"),
					div(
						{
							role: "tab",
							class: field("cls"),
							"aria-selected": field("selected"),
							"on:click": send("select", sourceKey()),
						},
						input({
							class: "tab-name input input-ghost input-xs w-24",
							"aria-label": "Tab name",
							value: field("name"),
							placeholder: field("defaultLabel"),
							"on:input": send("rename", sourceKey(), targetValue()),
						}),
						button(
							{
								class: "tab-remove btn btn-xs btn-circle btn-ghost text-error",
								title: "Remove this tab",
								"on:click": send("removeAt", sourceKey()),
							},
							"×",
						),
					),
				),
				button({ class: "tab-add tab", title: "Add a tab", "on:click": send("add") }, "+"),
			),
			each(field("items"), div({ class: `${PANEL} layout-slot relative` }, renderIt()), "shown"),
		),
	},
	on: {
		become: {
			sourceKey: { keyOf: "items" },
			constraints: { width: { int: true, min: 0 } },
			run(next, [content, label, width]: [Component, string, number], ctx) {
				ctx.stopNext();
				const at = ctx.sourceKey;
				if (at !== undefined) next.items[at] = content;
			},
		},
		// A tab holding a hole after the last, shown.
		add: {
			run(next, []: [], ctx) {
				next.items.push(ctx.make("Hole", {}));
				next.labels = this.items.map((_item, i) => this.labels[i] ?? "").concat([""]);
				next.active = this.items.length;
			},
		},
		select: {
			constraints: { value: { keyOf: "items" } },
			run(next, [value]: [number]) {
				next.active = value;
			},
		},
		rename: {
			constraints: { at: { keyOf: "items" } },
			run(next, [at, name]: [number, string]) {
				next.labels = this.items.map((_item, i) => (i === at ? name : (this.labels[i] ?? "")));
			},
		},
		// Removing a tab before the active one, or the last while it's active, keeps one shown.
		removeAt: {
			constraints: { at: { keyOf: "items" } },
			run(next, [at]: [number]) {
				next.items.splice(at, 1);
				next.labels = this.items
					.map((_item, i) => this.labels[i] ?? "")
					.filter((_l, i) => i !== at);
				const shift = at < this.active ? this.active - 1 : this.active;
				next.active = Math.max(0, Math.min(shift, this.items.length - 2));
			},
		},
	},
};

export const register = { Hole: "Hole", VBox: "VBox", HBox: "HBox", Grid: "Grid", Tabs: "Tabs" };
export const hostAsks = ["componentKinds", "makeComponent"];
