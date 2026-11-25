// The small components the app lists: a thing, a tag, a section of Track and a bucket of
// Insights (components/thing-tracker/rows.js as a pure-tutuca module).
import {
	button,
	div,
	each,
	field,
	h2,
	li,
	p,
	provided,
	renderIt,
	section,
	send,
	sourceKey,
	span,
	when,
} from "tutuca/view";
import { MUTED } from "./common.tutuca.ts";

/** "1 thing", "2 things". */
function plural(n: number, one: string): string {
	return `${n} ${n === 1 ? one : `${one}s`}`;
}

export type MeasureRef = { measurementId: string; unit: string };

/** One thing: a button on Track, a row in Manage. */
export type Thing = {
	id: string;
	emoji: string;
	title: string;
	description: string;
	measurements: MeasureRef[];
	color: string;
	archived: boolean;
	bundleId: string;
	/** Kept by the app from the events. */
	total: number;
	lastText: string;
	tagsText: string;
	readonly hasMeasurements: boolean;
	readonly ariaLabel: string;
	readonly hint: string;
	readonly borderStyle: string;
};
export interface ThingNotifies {
	logThing(id: string): void;
	backdateThing(id: string): void;
	editThing(id: string): void;
}

export const Thing = {
	defaults: {
		id: "",
		emoji: "⭐",
		title: "",
		description: "",
		measurements: [],
		color: "",
		archived: false,
		bundleId: "",
		total: 0,
		lastText: "never",
		tagsText: "No tags",
	},
	constraints: {
		emoji: { minLength: 1, maxLength: 16 },
		title: { minLength: 0, maxLength: 120 },
		total: { int: true, min: 0 },
	},
	queries: {
		get hasMeasurements(): boolean {
			return this.measurements.length > 0;
		},
		get ariaLabel(): string {
			return this.total === 0
				? `Log ${this.title}, never logged`
				: `Log ${this.title}, logged ${this.total} times, last ${this.lastText}`;
		},
		get hint(): string {
			return `${this.title} — tap to log now, hold to pick a time`;
		},
		get borderStyle(): string {
			return this.color === "" ? "" : `border-color: ${this.color}`;
		},
	},
	views: {
		main: button(
			{
				class:
					"flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border border-base-300 bg-base-100 px-1 py-2 select-none transition-transform active:scale-95",
				style: field("borderStyle"),
				title: field("hint"),
				"aria-label": field("ariaLabel"),
				"on:click": send("tap"),
				"on:contextmenu+prevent": send("hold"),
			},
			span(
				{ class: "emoji relative text-3xl leading-none" },
				field("emoji"),
				when(
					field("hasMeasurements"),
					span({ class: "absolute -top-0.5 -right-2 text-[0.5rem] opacity-60" }, "📏"),
					"",
				),
			),
			span(
				{ class: "w-full truncate text-center text-[0.6875rem] leading-tight font-medium" },
				field("title"),
			),
			span({ class: `text-[0.625rem] leading-none tabular-nums ${MUTED}` }, field("lastText")),
		),
		compact: button(
			{
				class:
					"flex aspect-square items-center justify-center rounded-xl border border-base-300 bg-base-100 select-none transition-transform active:scale-95",
				style: field("borderStyle"),
				title: field("hint"),
				"aria-label": field("ariaLabel"),
				"on:click": send("tap"),
				"on:contextmenu+prevent": send("hold"),
			},
			span({ class: "emoji text-3xl leading-none" }, field("emoji")),
		),
		row: li(
			{},
			button(
				{ class: "flex w-full items-center gap-3 py-2.5 text-left", "on:click": send("edit") },
				span({ class: "emoji text-2xl" }, field("emoji")),
				span(
					{ class: "min-w-0 flex-1" },
					span({ class: "block truncate text-sm font-medium" }, field("title")),
					span({ class: `block truncate text-xs ${MUTED}` }, field("tagsText")),
				),
			),
		),
	},
	on: {
		/** What the app derives from its events and tags. */
		setStats: {
			pure: true,
			changes: ["total", "lastText", "tagsText"],
			constraints: { total: { int: true, min: 0 } },
			run(next, [total, lastText, tagsText]: [number, string, string]) {
				next.total = total;
				next.lastText = lastText;
				next.tagsText = tagsText;
			},
		},
		/** Logged once more, last at lastText. */
		logged: {
			pure: true,
			changes: ["total", "lastText"],
			run(next, [lastText]: [string]) {
				next.total = this.total + 1;
				next.lastText = lastText;
			},
		},
		/** What the thing editor edits. */
		edited: {
			pure: true,
			changes: ["emoji", "title", "description", "measurements"],
			constraints: {
				emoji: { minLength: 1, maxLength: 16 },
				title: { minLength: 0, maxLength: 120 },
			},
			run(next, [emoji, title, description, measurements]: [string, string, string, MeasureRef[]]) {
				next.emoji = emoji;
				next.title = title;
				next.description = description;
				next.measurements = measurements;
			},
		},
		tap: {
			changes: [],
			run(next, [], ctx) {
				ctx.notify("logThing", [this.id]);
			},
		},
		/** A long press on touch, a right click with a mouse (the view's +prevent). */
		hold: {
			changes: [],
			run(next, [], ctx) {
				ctx.notify("backdateThing", [this.id]);
			},
		},
		edit: {
			changes: [],
			run(next, [], ctx) {
				ctx.notify("editThing", [this.id]);
			},
		},
	},
};

/** A tag ("group" in the data). */
export type Tag = {
	id: string;
	title: string;
	emoji: string;
	description: string;
	sortOrder: number;
	thingIds: string[];
	bundleId: string;
	readonly countText: string;
	readonly shareLabel: string;
};
export interface TagNotifies {
	editTag(): void;
	shareTag(): void;
}

export const Tag = {
	defaults: {
		id: "",
		title: "",
		emoji: "",
		description: "",
		sortOrder: 0,
		thingIds: [],
		bundleId: "",
	},
	constraints: {
		title: { minLength: 0, maxLength: 120 },
		sortOrder: { int: true, min: 0, max: 1000000 },
	},
	queries: {
		get countText(): string {
			return plural(this.thingIds.length, "thing");
		},
		get shareLabel(): string {
			return `Share ${this.title}`;
		},
	},
	views: {
		main: span({ class: "inline-flex items-center gap-1" }, field("emoji"), field("title")),
		row: li(
			{ class: "flex items-center gap-2" },
			button(
				{
					class: "flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left",
					"on:click": send("edit"),
				},
				span({ class: "emoji text-xl" }, field("emoji")),
				span({ class: "min-w-0 flex-1 truncate text-sm font-medium" }, field("title")),
				span({ class: `text-xs ${MUTED}` }, field("countText")),
			),
			button(
				{
					class: "btn btn-ghost btn-square btn-sm",
					"aria-label": field("shareLabel"),
					"on:click": send("share"),
				},
				"⇪",
			),
		),
	},
	on: {
		/** What the tag editor edits. */
		edited: {
			pure: true,
			changes: ["title", "emoji", "thingIds"],
			constraints: { title: { minLength: 0, maxLength: 120 } },
			run(next, [title, emoji, thingIds]: [string, string, string[]]) {
				next.title = title;
				next.emoji = emoji;
				next.thingIds = thingIds;
			},
		},
		/** The thing id is gone. */
		dropThing: {
			pure: true,
			changes: ["thingIds"],
			run(next, [id]: [string]) {
				next.thingIds = this.thingIds.filter((x) => x !== id);
			},
		},
		edit: {
			changes: [],
			run(next, [], ctx) {
				ctx.notify("editTag", []);
			},
		},
		share: {
			changes: [],
			run(next, [], ctx) {
				ctx.notify("shareTag", []);
			},
		},
	},
};

const GRID_COMPACT = "grid grid-cols-6 gap-2 px-4 pt-1 pb-2 min-[480px]:grid-cols-8";
const GRID = "grid grid-cols-4 gap-2 px-4 pt-1 pb-2 min-[480px]:grid-cols-6";

/** A collapsible section of Track; its members are the app's things it names. */
export type Section = {
	id: string;
	title: string;
	emoji: string;
	memberIds: string[];
	isOpen: boolean;
	compact: boolean;
	readonly count: number;
	readonly chevron: string;
	readonly gridClass: string;
};
export interface SectionNotifies {
	toggleSection(id: string): void;
	toggleAllSections(): void;
}

export const Section = {
	meta: { "https://tutuca.dev/meta/classes": { classes: `${GRID_COMPACT} ${GRID}` } },
	defaults: { id: "", title: "", emoji: "", memberIds: [], isOpen: true, compact: false },
	queries: {
		get count(): number {
			return this.memberIds.length;
		},
		get chevron(): string {
			return this.isOpen ? "▾" : "▸";
		},
		get gridClass(): string {
			return this.compact ? GRID_COMPACT : GRID;
		},
	},
	loops: {
		members: {
			/** The things of memberIds, in its order, each at its index in the app's things. */
			iter(items: Thing[]): [number, Thing][] {
				const out: [number, Thing][] = [];
				for (const id of this.memberIds) {
					const i = items.findIndex((thing) => thing.id === id);
					const thing = items[i];
					if (thing !== undefined) out.push([i, thing]);
				}
				return out;
			},
		},
	},
	view: section(
		{ class: "py-1" },
		h2(
			{},
			button(
				{
					class: `flex w-full items-center gap-1.5 px-4 py-2 text-left text-xs font-semibold tracking-wide uppercase select-none ${MUTED}`,
					"aria-expanded": when(field("isOpen"), "true", "false"),
					"on:click": send("toggle"),
					"on:contextmenu+prevent": send("toggleAll"),
				},
				span({ class: "w-3" }, field("chevron")),
				span({ class: "emoji" }, field("emoji")),
				span({ class: "truncate" }, field("title")),
				span({ class: "font-normal tabular-nums opacity-60" }, field("count")),
			),
		),
		// The members are the app's things, so a section alone shows only its header.
		when(
			field("isOpen"),
			when(
				provided("things"),
				div({ class: field("gridClass") }, each(provided("things"), renderIt(), "members")),
				"",
			),
			"",
		),
	),
	on: {
		setOpen: {
			pure: true,
			changes: ["isOpen"],
			run(next, [value]: [boolean]) {
				next.isOpen = value;
			},
		},
		toggle: {
			changes: [],
			run(next, [], ctx) {
				ctx.notify("toggleSection", [this.id]);
			},
		},
		/** From its members, on their way to the app. */
		logThing: {
			changes: [],
			run(next, [id]: [string]) {},
		},
		backdateThing: {
			changes: [],
			run(next, [id]: [string]) {},
		},
		toggleAll: {
			changes: [],
			run(next, [], ctx) {
				ctx.notify("toggleAllSections", []);
			},
		},
	},
};

export type Chip = { thingId: string; emoji: string; aria: string; tip: string; mark: string };

/** A bucket of Insights, or the quiet days between two. */
export type Bucket = {
	label: string;
	start: number;
	end: number;
	total: number;
	gap: number;
	chips: Chip[];
	readonly isGap: boolean;
	readonly gapText: string;
};
export interface BucketNotifies {
	openChip(thingId: string, start: number, end: number, label: string): void;
}

export const Bucket = {
	defaults: { label: "", start: 0, end: 0, total: 0, gap: 0, chips: [] },
	constraints: {
		start: { int: true },
		end: { int: true },
		total: { int: true, min: 0 },
		gap: { int: true, min: 0 },
	},
	queries: {
		get isGap(): boolean {
			return this.gap > 0;
		},
		get gapText(): string {
			return `· ${plural(this.gap, "quiet day")} ·`;
		},
	},
	view: when(
		field("isGap"),
		p({ class: "px-4 py-2 text-center text-xs opacity-60" }, field("gapText")),
		section(
			{ class: "border-b border-base-300/60 px-4 py-3" },
			h2(
				{
					class: `mb-2 flex items-baseline gap-2 text-xs font-semibold tracking-wide uppercase ${MUTED}`,
				},
				span({}, field("label")),
				span({ class: "font-normal tabular-nums opacity-60" }, field("total")),
			),
			div(
				{ class: "flex flex-wrap gap-1.5" },
				each(
					field("chips"),
					button(
						{
							class:
								"flex items-center gap-0.5 rounded-lg border border-base-300/60 bg-base-100 py-1.5 pr-1.5 pl-2 active:bg-base-200",
							"aria-label": field("aria"),
							title: field("tip"),
							"on:click": send("open", sourceKey()),
						},
						span({ class: "emoji text-xl" }, field("emoji")),
						span({ class: `text-xs ${MUTED}` }, field("mark")),
					),
				),
			),
		),
	),
	on: {
		open: {
			changes: [],
			constraints: { i: { keyOf: "chips" } },
			run(next, [i]: [number], ctx) {
				const chip = this.chips[i];
				if (chip === undefined) return;
				ctx.notify("openChip", [chip.thingId, this.start, this.end, this.label]);
			},
		},
	},
};

export const register = { Thing: "Thing", Tag: "Tag", Section: "Section", Bucket: "Bucket" };
