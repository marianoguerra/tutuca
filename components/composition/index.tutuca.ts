// components/composition/index.js as a pure-tutuca module: a notebook of interactive cells
// (notes, todos, a kanban board, a drawing, a tracker for a group of things, or another
// notebook), in the order you add them. A cell starts as a Picker, which becomes the component
// you choose; a tracker asks first which group of things to track.
//
// What JS reads by reflection, the port reads with tutuca/data: a cell's label is nameOf and
// metaOf of its content (JS: specOf, displayOf), a tracker cell's title through fieldsOf (JS:
// content.section.title). "One of this notebook's own cells" compares ctx.drag.path, less the
// cell's own two keys, with ctx.path (JS: drag.path.toNodePath().toParentPath()). Ctrl or ⌘ on
// a cell's toggle is the click's ctrlKey and metaKey, as send args (JS reads ctx.event).
//
// Differs from JS:
// - The picker's kinds are their components' display meta as those modules write it (KIND_LABELS):
//   JS reads it from the picker's scope (displayOf(spec, scope)), which a query can't here
//   (metaOf takes a component, not a name). The same words in a scope that has all six.
// - No drawing cell: Drawing (components/drawing/index.js) isn't ported, so become("drawing")
//   leaves the picker as it is; JS makes a Drawing. (ctx.tryMake("Drawing") gives an unknown,
//   which the cell's content, a Component, can't hold.)
// - A todos cell's today is the UTC day of ctx.now() (dateParts); JS's isoDay reads the machine's
//   local day (new Date(now).getFullYear() ...). The same but in the hours the two days differ.
import { dateParts, fieldsOf, get, metaOf, nameOf } from "tutuca/data";
import {
	button,
	div,
	dragKey,
	each,
	eventProperty,
	field,
	h2,
	header,
	p,
	render,
	renderIt,
	send,
	sourceKey,
	span,
	targetValue,
	when,
} from "tutuca/view";

import type { Board, Column } from "../kanban/kanban.tutuca.ts";
import type { Notes } from "../notes/notes.tutuca.ts";
import { BUNDLE_DEFS } from "../thing-tracker/bundle-defs.tutuca.ts";
import { findMeasurement } from "../thing-tracker/measure.tutuca.ts";
import type { Section, Thing } from "../thing-tracker/rows.tutuca.ts";
import { formatTime, pad } from "../thing-tracker/time.tutuca.ts";
import type { TodoApp } from "../todo/index.tutuca.ts";
import type { TodoProject } from "../todo/project.tutuca.ts";
import type { TodoTask } from "../todo/task.tutuca.ts";

const DISPLAY = "https://tutuca.dev/meta/display";

/** What a cell can be (JS: KINDS, by the component each makes). */
export type Kind = "notes" | "todos" | "kanban" | "drawing" | "tracker" | "notebook";
/** The groups of things a tracker can track: GROUPS's ids, from every bundle of the thing tracker. */
export type GroupId =
	| "group:habits/food"
	| "group:habits/exercise"
	| "group:habits/sleep"
	| "group:habits/activities"
	| "group:mood/mood"
	| "group:hydration/drinks"
	| "group:health/medication"
	| "group:health/symptoms"
	| "group:health/care"
	| "group:focus/work"
	| "group:focus/learning"
	| "group:screen/screens"
	| "group:home/chores"
	| "group:pets/care";

type MeasureRef = { measurementId: string; unit: string };
type GroupThing = {
	id: string;
	emoji: string;
	title: string;
	description: string;
	measurements: MeasureRef[];
	bundleId: string;
};
type Group = { id: string; title: string; emoji: string; thingIds: string[]; things: GroupThing[] };

function measuresOf(measures: Readonly<MeasureDef[] | undefined>): MeasureRef[] {
	const none: MeasureRef[] = [];
	return measures === undefined
		? none
		: measures.map((m) => ({ measurementId: m.slug, unit: m.unit }));
}
/** Every bundle's groups, each with its things (JS: GROUPS, from model.js's BUNDLES). */
function groupsOf(): Group[] {
	const out: Group[] = [];
	for (const def of BUNDLE_DEFS) {
		for (const g of def.groups) {
			const things = g.things.map((th) => ({
				id: `thing:${def.slug}/${th.slug}`,
				emoji: th.emoji,
				title: th.title,
				description: "",
				measurements: measuresOf(th.measures),
				bundleId: def.slug,
			}));
			out.push({
				id: `group:${def.slug}/${g.slug}`,
				title: g.title,
				emoji: g.emoji,
				thingIds: things.map((th) => th.id),
				things,
			});
		}
	}
	return out;
}
const GROUPS: Group[] = groupsOf();

/** The picker's choices: each kind's component's display meta (see the top). */
const KIND_LABELS: { id: Kind; label: string; description: string }[] = [
	{ id: "notes", label: "📝 Notes", description: "A list of short notes to tick off." },
	{ id: "todos", label: "✅ Todos", description: "Projects, labels and due dates." },
	{ id: "kanban", label: "🗂️ Kanban board", description: "Cards you drag between columns." },
	{ id: "drawing", label: "🎨 Drawing", description: "Shapes you draw, move and layer." },
	{ id: "tracker", label: "📈 Tracker", description: "A group of things to log with a tap." },
	{
		id: "notebook",
		label: "📓 Notebook",
		description: "Cells of notes, todos, boards, drawings and trackers, in the order you add them.",
	},
];

// -- the tracker cell ---------------------------------------------------------

/** A tracker of one group of things: the thing tracker's section of it, the things it provides
 * to the section, and what logging one does here instead of in the tracker app. */
export type TrackerCell = {
	section: Section;
	things: Thing[];
	tz: number;
	readonly summary: string;
};
export const TrackerCell = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Tracker",
			icon: "📈",
			description: "A group of things to log with a tap.",
		},
		// An agent logs things by their id: when someone says they did one.
		"https://tutuca.dev/meta/agent": {
			prompt:
				"A tracker of one group of things a person does (drink water, take a walk, ...): each thing has an id, a title, how many times it's been logged and when last. Log a thing when the person says they did it, once per time they did it.",
			tools: [
				{
					name: "log_thing",
					kind: "message",
					target: "logThing",
					description: "Log a thing as done now.",
					params: ["id"],
					result: null,
				},
			],
		},
	},
	defaults: { things: [], tz: 0 },
	constraints: { tz: { int: true, min: -840, max: 840 } },
	provides: { things: "things" },
	queries: {
		/** Each thing with its id and how often it's been logged, for an agent. */
		get summary(): string {
			const lines = this.things.map(
				(th) => `${th.id} ${th.emoji} ${th.title}: logged ${th.total} times, last ${th.lastText}`,
			);
			return `${this.section.title}:\n${lines.join("\n")}`;
		},
	},
	view: render(field("section")),
	on: {
		/** From the section's things. */
		logThing: {
			changes: ["things"],
			run(next, [id]: [string], ctx) {
				ctx.stopNext();
				const i = this.things.findIndex((thing) => thing.id === id);
				const thing = this.things[i];
				if (thing === undefined) return;
				next.things[i] = tutuca.apply(thing, "logged", formatTime(ctx.now(), this.tz));
			},
		},
		backdateThing: {
			changes: [],
			run(next, [id]: [string], ctx) {
				ctx.stopNext();
			},
		},
		toggleSection: {
			changes: ["section"],
			run(next, [id]: [string], ctx) {
				ctx.stopNext();
				next.section = tutuca.apply(this.section, "setOpen", !this.section.isOpen);
			},
		},
		toggleAllSections: {
			changes: ["section"],
			run(next, []: [], ctx) {
				ctx.stopNext();
				next.section = tutuca.apply(this.section, "setOpen", !this.section.isOpen);
			},
		},
	},
};

// -- making a cell's content --------------------------------------------------

/** A thing of a group, as the tracker's thingFrom makes it (records.js). */
function thingOf(ctx: Readonly<MakeCtx>, th: Readonly<GroupThing>): Thing {
	return ctx.make("Thing", {
		id: th.id,
		emoji: th.emoji === "" ? "⭐" : th.emoji,
		title: th.title.slice(0, 120),
		description: th.description,
		measurements: th.measurements
			.filter((m) => findMeasurement(m.measurementId) !== undefined)
			.map((m) => ({ measurementId: m.measurementId, unit: m.unit })),
		color: "",
		archived: false,
		bundleId: th.bundleId,
	});
}
function trackerCell(ctx: Readonly<MakeCtx>, groupId: string, tz: number): TrackerCell {
	const group = GROUPS.find((g) => g.id === groupId) ?? GROUPS[0];
	if (group === undefined) return ctx.make("TrackerCell", { tz });
	return ctx.make("TrackerCell", {
		tz,
		things: group.things.map((th) => thingOf(ctx, th)),
		section: ctx.make("Section", {
			id: group.id,
			title: group.title,
			emoji: group.emoji,
			memberIds: group.thingIds,
		}),
	});
}
/** "2026-10-16", the UTC day of ms (JS: isoDay(new Date(now)), the local one). */
function isoDay(ms: number): string {
	const d = dateParts(ms);
	return d === null ? "" : `${d.year}-${pad(d.month)}-${pad(d.day)}`;
}
/** A new cell's content of kind (JS: makeContent): group is what a tracker tracks, now and tz
 * the clock, key a nested notebook's first key. */
function makeContent(
	ctx: Readonly<MakeCtx>,
	kind: Kind,
	group: string,
	now: number,
	tz: number,
	key: string,
): Notes | TodoApp | Board | TrackerCell | Notebook {
	if (kind === "notes") return ctx.make("Notes", { title: "Notes" });
	if (kind === "todos")
		return ctx.make("TodoApp", {
			today: isoDay(now),
			projects: [ctx.make("TodoProject")],
			labels: [],
			tasks: [],
		});
	if (kind === "kanban")
		return ctx.make("Board", {
			columns: ["To do", "Doing", "Done"].map((title) => ctx.make("Column", { title })),
		});
	if (kind === "tracker") return trackerCell(ctx, group, tz);
	const entries: { [key: string]: Cell } = {};
	entries[key] = ctx.make("Cell", { content: ctx.make("Picker") });
	return ctx.make("Notebook", { title: "Inner notebook", tz, order: [key], entries });
}

// -- the picker ---------------------------------------------------------------

const CHOICE = "btn h-auto flex-col items-start gap-0 py-2 text-left";

export interface PickerNotifies {
	become(kind: Kind, group: GroupId | null): void;
}
/** A new cell's content, until you pick what it becomes. */
export type Picker = {
	step: "kind" | "tracker";
	readonly isPickingKind: boolean;
	readonly kinds: { id: Kind; label: string; description: string }[];
};
export const Picker = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "New cell",
			description: "Picks what a new cell becomes.",
		},
	},
	defaults: { step: "kind" },
	queries: {
		get isPickingKind(): boolean {
			return this.step === "kind";
		},
		/** What a cell can be, as the components it'd make say in their display meta. */
		get kinds(): { id: Kind; label: string; description: string }[] {
			return KIND_LABELS.map((k) => ({ id: k.id, label: k.label, description: k.description }));
		},
	},
	view: div(
		{ class: "flex flex-col gap-3" },
		when(
			field("isPickingKind"),
			div(
				{ class: "flex flex-col gap-2" },
				p({ class: "text-sm opacity-70" }, "What do you want to add?"),
				div(
					{ class: "grid gap-2 sm:grid-cols-3" },
					each(
						field("kinds"),
						button(
							{
								class: CHOICE,
								"data-choice": field("id"),
								value: field("id"),
								"on:click": send("pick", targetValue()),
							},
							span({ class: "font-bold" }, field("label")),
							span({ class: "text-xs font-normal opacity-70" }, field("description")),
						),
					),
				),
			),
			div(
				{ class: "flex flex-col gap-2" },
				p({ class: "text-sm opacity-70" }, "What do you want to track?"),
				div(
					{ class: "grid gap-2 sm:grid-cols-4" },
					...GROUPS.map((g) =>
						button(
							{ class: CHOICE, "data-choice": g.id, "on:click": send("pickGroup", g.id) },
							span({ class: "font-bold" }, `${g.emoji} ${g.title}`),
							span(
								{ class: "text-xs font-normal opacity-70" },
								g.things.map((th) => th.emoji).join(" "),
							),
						),
					),
				),
				button({ class: "btn btn-ghost btn-sm self-start", "on:click": send("back") }, "← Back"),
			),
		),
	),
	on: {
		pick: {
			changes: ["step"],
			run(next, [kind]: [Kind], ctx) {
				if (kind === "tracker") next.step = "tracker";
				else ctx.notify("become", [kind, null]);
			},
		},
		pickGroup: {
			changes: [],
			run(next, [group]: [GroupId], ctx) {
				ctx.notify("become", ["tracker", group]);
			},
		},
		back: {
			changes: ["step"],
			run(next, []: []) {
				next.step = "kind";
			},
		},
	},
};

// -- a cell -------------------------------------------------------------------

export interface CellNotifies {
	collapseAll(collapsed: boolean): void;
	removeCell(): void;
}
/** One cell of a notebook: a header to drag it by, collapse it or remove it, and its content. */
export type Cell = {
	content: Component;
	collapsed: boolean;
	readonly label: string;
	readonly isOpen: boolean;
	readonly chevron: string;
};
export const Cell = {
	defaults: { collapsed: false },
	queries: {
		/** What the content says it is in its display meta; a tracker, which group it tracks. */
		get label(): string {
			const name = nameOf(this.content) ?? "";
			const display = metaOf(this.content, DISPLAY);
			const icon = get(display, "icon");
			const title = get(display, "title");
			if (name === "TrackerCell") {
				const section = get(fieldsOf(this.content), "section");
				const sectionTitle = String(get(fieldsOf(section), "title"));
				const parts: string[] = typeof icon === "string" && icon !== "" ? [icon] : [];
				if (sectionTitle !== "") parts.push(sectionTitle);
				return parts.join(" ");
			}
			if (typeof title !== "string" || title === "") return name;
			return typeof icon === "string" && icon !== "" ? `${icon} ${title}` : title;
		},
		get isOpen(): boolean {
			return !this.collapsed;
		},
		get chevron(): string {
			return this.collapsed ? "▸" : "▾";
		},
	},
	view: div(
		{
			class: "rounded-box border border-base-300 bg-base-100 shadow-sm data-[dragging]:opacity-40",
		},
		header(
			{
				class: "flex cursor-grab items-center gap-2 px-3 py-2",
				draggable: "true",
				"data-dragtype": "cell",
				title: "Drag to move this cell",
			},
			span({ class: "opacity-40", "aria-hidden": "true" }, "⠿"),
			button(
				{
					class: "btn btn-ghost btn-xs w-6 px-0",
					title: "Collapse or expand (Ctrl+click: every cell)",
					"aria-expanded": when(field("isOpen"), "true", "false"),
					"on:click": send("toggle", eventProperty("ctrlKey"), eventProperty("metaKey")),
				},
				field("chevron"),
			),
			span({ class: "flex-1 text-sm font-bold opacity-60" }, field("label")),
			button(
				{ class: "btn btn-ghost btn-xs", title: "Remove this cell", "on:click": send("remove") },
				"✕",
			),
		),
		when(field("isOpen"), div({ class: "px-4 pb-4" }, render(field("content"))), ""),
	),
	on: {
		/** With Ctrl (⌘ on a Mac) held, every cell of the notebook does the same. */
		toggle: {
			changes: ["collapsed"],
			run(next, [ctrl, meta]: [boolean, boolean], ctx) {
				const collapsed = !this.collapsed;
				if (ctrl === true || meta === true) ctx.notify("collapseAll", [collapsed]);
				else next.collapsed = collapsed;
			},
		},
		setCollapsed: {
			pure: true,
			changes: ["collapsed"],
			run(next, [collapsed]: [boolean]) {
				next.collapsed = collapsed;
			},
		},
		/** Its content becomes content, a new component. */
		setContent: {
			pure: true,
			changes: ["content"],
			run(next, [content]: [Component]) {
				next.content = content;
			},
		},
		remove: {
			changes: [],
			run(next, []: [], ctx) {
				ctx.notify("removeCell", []);
			},
		},
		/** From the picker, on its way to the notebook, which makes what it becomes. */
		become: { changes: [], run(next, [kind, group]: [Kind, GroupId | null]) {} },
	},
};

// -- the notebook -------------------------------------------------------------

type Keys = (string | number)[];
/** Whether a drag is of one of this notebook's own cells, not one in a notebook inside it: the
 * cell's path is the notebook's and the cell's two keys ("entries", its key). */
function isOwnCell(
	drag: Readonly<{ type: string | null; path: Keys } | null>,
	path: Readonly<Keys>,
): boolean {
	if (drag === null || drag.type !== "cell" || drag.path.length !== path.length + 2) return false;
	return path.every((key, i) => drag.path[i] === key);
}

const GAP =
	"flex min-h-8 items-center justify-center rounded-box border-2 border-dashed border-transparent data-[draggingover=cell]:min-h-14 data-[draggingover=cell]:border-primary data-[draggingover=cell]:bg-primary/10";
const ADD = "btn btn-circle btn-ghost btn-sm opacity-50 hover:opacity-100";

export type Notebook = {
	title: string;
	/** An ordered map: cells by key, and the keys in order. Keys are uuids, so cells added on
	 * two devices don't collide when they sync. */
	entries: { [key: string]: Cell };
	order: string[];
	/** Minutes east of UTC, for the trackers. */
	tz: number;
};
export const Notebook = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Notebook",
			icon: "📓",
			description:
				"Cells of notes, todos, boards, drawings and trackers, in the order you add them.",
		},
	},
	defaults: { title: "Notebook", entries: {}, order: [], tz: 0 },
	constraints: { tz: { int: true, min: -840, max: 840 } },
	loops: {
		ordered: {
			iter(entries: { [key: string]: Cell }): [string, Cell][] {
				const out: [string, Cell][] = [];
				for (const key of this.order) {
					const cell = entries[key];
					if (cell !== undefined) out.push([key, cell]);
				}
				return out;
			},
		},
	},
	invariants: {
		orderHasEveryEntry(): boolean {
			const keys = Object.keys(this.entries);
			return (
				keys.length === this.order.length && this.order.every((k) => this.entries[k] !== undefined)
			);
		},
	},
	view: div(
		{ class: "flex flex-col gap-1" },
		h2({ class: "text-2xl font-bold" }, field("title")),
		each(
			field("entries"),
			div(
				{ class: "flex flex-col gap-1" },
				div(
					{ class: GAP, "on:drop": send("moveBefore", dragKey(), sourceKey()) },
					button(
						{ class: ADD, title: "Add a cell here", "on:click": send("addBefore", sourceKey()) },
						"+",
					),
				),
				renderIt(),
			),
			"ordered",
		),
		div(
			{ class: GAP, "on:drop": send("moveToEnd", dragKey()) },
			button({ class: ADD, title: "Add a cell at the end", "on:click": send("add") }, "+"),
		),
	),
	on: {
		add: {
			changes: ["entries", "order"],
			run(next, []: [], ctx) {
				const key = ctx.uuid();
				next.entries[key] = ctx.make("Cell", { content: ctx.make("Picker") });
				next.order.push(key);
			},
		},
		addBefore: {
			changes: ["entries", "order"],
			constraints: { before: { keyOf: "entries" } },
			run(next, [before]: [string], ctx) {
				const key = ctx.uuid();
				next.entries[key] = ctx.make("Cell", { content: ctx.make("Picker") });
				next.order.splice(this.order.indexOf(before), 0, key);
			},
		},
		/** A cell dragged onto the gap before the cell at before; drags from elsewhere are ignored. */
		moveBefore: {
			changes: ["order"],
			constraints: { key: { keyOf: "entries" }, before: { keyOf: "entries" } },
			run(next, [key, before]: [string | null, string], ctx) {
				if (key === null || key === before || !isOwnCell(ctx.drag, ctx.path)) return;
				const order = this.order.filter((k) => k !== key);
				order.splice(order.indexOf(before), 0, key);
				next.order = order;
			},
		},
		moveToEnd: {
			changes: ["order"],
			constraints: { key: { keyOf: "entries" } },
			run(next, [key]: [string | null], ctx) {
				if (key === null || !isOwnCell(ctx.drag, ctx.path)) return;
				next.order = [...this.order.filter((k) => k !== key), key];
			},
		},
		/** From the cells. */
		removeCell: {
			changes: ["entries", "order"],
			run(next, []: [], ctx) {
				ctx.stopNext();
				const key = ctx.sourceKey;
				if (typeof key !== "string") return;
				const entries: { [key: string]: Cell } = {};
				for (const k of Object.keys(this.entries)) {
					const cell = this.entries[k];
					if (k !== key && cell !== undefined) entries[k] = cell;
				}
				next.entries = entries;
				next.order = this.order.filter((k) => k !== key);
			},
		},
		collapseAll: {
			changes: ["entries"],
			run(next, [collapsed]: [boolean], ctx) {
				ctx.stopNext();
				for (const key of this.order) {
					const cell = this.entries[key];
					if (cell !== undefined) next.entries[key] = tutuca.apply(cell, "setCollapsed", collapsed);
				}
			},
		},
		/** From the picker of the cell at ctx.sourceKey: the cell's content becomes kind. */
		become: {
			changes: ["entries"],
			run(next, [kind, group]: [Kind, GroupId | null], ctx) {
				ctx.stopNext();
				const at = ctx.sourceKey;
				if (typeof at !== "string") return;
				const cell = this.entries[at];
				if (cell === undefined) return;
				// No drawing: components/drawing/index.js isn't ported (see the top).
				if (kind === "drawing") return;
				const now = ctx.now();
				// A nested notebook's first key; only a notebook takes one, as in JS.
				const key = kind === "notebook" ? ctx.uuid() : "";
				const content = makeContent(ctx, kind, group ?? "group:habits/food", now, this.tz, key);
				next.entries[at] = tutuca.apply(cell, "setContent", content);
			},
		},
	},
};
