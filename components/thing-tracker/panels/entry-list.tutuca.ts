// The entries of a thing, a tag or a day, to open one in the event editor
// (components/thing-tracker/panels/entry-list.js as a pure-tutuca module). The panel's chrome
// and closing messages (panel.js) are this module's own: component modules share only types.
import {
	button,
	div,
	each,
	eventKey,
	field,
	footer,
	h2,
	header,
	li,
	p,
	send,
	sourceKey,
	span,
	ul,
	when,
} from "tutuca/view";

const MUTED = "text-base-content/60";

/** The chrome of a full screen panel (panel.js); progress "" for none. */
function panel(
	title: unknown,
	description: unknown,
	extra: unknown,
	progress: unknown,
	body: unknown,
	foot: unknown[],
): unknown {
	return div(
		{
			class: "absolute inset-0 z-40 flex flex-col bg-base-100",
			role: "dialog",
			"aria-modal": "true",
			"on:keydown": send("key", eventKey()),
		},
		header(
			{ class: "shrink-0 border-b border-base-300 pt-2 pb-2" },
			div(
				{ class: "mx-auto flex max-w-2xl items-center gap-2 px-3" },
				button(
					{
						class: "btn btn-ghost btn-square",
						"aria-label": "Close",
						"on:click": send("requestClose"),
					},
					"✕",
				),
				div(
					{ class: "min-w-0 flex-1" },
					div({ class: "truncate text-sm font-medium" }, title),
					when(description, div({ class: `truncate text-xs ${MUTED}` }, description), ""),
				),
				extra,
			),
		),
		progress === ""
			? ""
			: div(
					{ class: "h-0.5 bg-base-200" },
					div({ class: "h-full bg-primary transition-all", style: progress }),
				),
		div(
			{ class: "min-h-0 flex-1 overflow-y-auto overscroll-contain" },
			div({ class: "mx-auto max-w-2xl px-4 py-4" }, body),
		),
		footer(
			{ class: "shrink-0 border-t border-base-300 pt-3 pb-3" },
			div({ class: "mx-auto flex max-w-2xl gap-2 px-4" }, ...foot),
		),
		when(
			field("confirming"),
			div(
				{ class: "absolute inset-0 z-50 flex items-center justify-center bg-black/50 p-4" },
				div(
					{
						class:
							"grid w-full max-w-xs gap-4 rounded-lg border border-base-300 bg-base-100 p-6 shadow-lg",
						role: "alertdialog",
					},
					div(
						{ class: "flex flex-col gap-2" },
						h2({ class: "text-lg leading-none font-semibold" }, field("confirmTitle")),
						p({ class: `text-sm ${MUTED}` }, field("confirmText")),
					),
					div(
						{ class: "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end" },
						button(
							{ class: "btn btn-outline btn-sm", "on:click": send("keepEditing") },
							field("keepLabel"),
						),
						button({ class: "btn btn-error btn-sm", "on:click": send("discard") }, "Discard"),
					),
				),
			),
			"",
		),
	);
}

export type EntryRow = { id: string; head: string; line: string; notes: string; recorded: string };

/** A list of entries: of one thing in one bucket, or all of them. */
export type EntryList = {
	heading: string;
	subtitle: string;
	rows: EntryRow[];
	remaining: number;
	confirming: boolean;
	readonly confirmTitle: string;
	readonly confirmText: string;
	readonly keepLabel: string;
	readonly isEmpty: boolean;
	readonly hasMore: boolean;
	readonly moreText: string;
};
export interface EntryListNotifies {
	closePanel(): void;
	editEntry(id: string): void;
	deleteEntry(id: string): void;
	moreEntries(): void;
}

export const EntryList = {
	defaults: { heading: "All entries", subtitle: "", rows: [], remaining: 0, confirming: false },
	constraints: { remaining: { int: true, min: 0 } },
	queries: {
		get confirmTitle(): string {
			return "";
		},
		get confirmText(): string {
			return "";
		},
		get keepLabel(): string {
			return "";
		},
		get isEmpty(): boolean {
			return this.rows.length === 0;
		},
		get hasMore(): boolean {
			return this.remaining > 0;
		},
		get moreText(): string {
			return `Show ${Math.min(this.remaining, 200)} more (${this.remaining} left)`;
		},
	},
	view: panel(
		field("heading"),
		field("subtitle"),
		"",
		"",
		div(
			{},
			ul(
				{ class: "divide-y divide-base-300/60" },
				when(field("isEmpty"), li({ class: `py-4 text-sm ${MUTED}` }, "No entries."), ""),
				each(
					field("rows"),
					li(
						{ class: "flex items-center gap-2 py-2.5" },
						button(
							{ class: "min-w-0 flex-1 text-left", "on:click": send("open", sourceKey()) },
							when(field("head"), div({ class: "text-sm font-medium" }, field("head")), ""),
							div({ class: "text-sm tabular-nums" }, field("line")),
							when(field("notes"), div({ class: `truncate text-xs ${MUTED}` }, field("notes")), ""),
							when(
								field("recorded"),
								div({ class: "text-[0.6875rem] opacity-50" }, field("recorded")),
								"",
							),
						),
						span({ class: "opacity-40" }, "›"),
						button(
							{
								class: "btn btn-ghost btn-square btn-sm",
								"aria-label": "Delete entry",
								"on:click": send("remove", sourceKey()),
							},
							"🗑",
						),
					),
				),
			),
			when(
				field("hasMore"),
				button(
					{ class: "btn btn-outline mt-3 w-full", "on:click": send("more") },
					field("moreText"),
				),
				"",
			),
		),
		[button({ class: "btn btn-outline h-12 flex-1", "on:click": send("requestClose") }, "Close")],
	),
	on: {
		/** Escape and ✕ close it: it has nothing to lose. */
		requestClose: {
			changes: [],
			run(next, [], ctx) {
				ctx.notify("closePanel", []);
			},
		},
		key: {
			changes: ["confirming"],
			run(next, [key]: [string], ctx) {
				if (key !== "Escape") return;
				if (this.confirming) next.confirming = false;
				else ctx.notify("closePanel", []);
			},
		},
		keepEditing: {
			changes: ["confirming"],
			run(next, []: []) {
				next.confirming = false;
			},
		},
		discard: {
			changes: ["confirming"],
			run(next, [], ctx) {
				next.confirming = false;
				ctx.notify("closePanel", []);
			},
		},
		/** The entries it shows, how many more there are and, unless null, its subtitle. */
		showRows: {
			pure: true,
			changes: ["rows", "remaining", "subtitle"],
			constraints: { remaining: { int: true, min: 0 } },
			run(next, [rows, remaining, subtitle]: [EntryRow[], number, string | null]) {
				next.rows = rows;
				next.remaining = remaining;
				if (subtitle !== null) next.subtitle = subtitle;
			},
		},
		open: {
			changes: [],
			constraints: { i: { keyOf: "rows" } },
			run(next, [i]: [number], ctx) {
				const row = this.rows[i];
				if (row !== undefined) ctx.notify("editEntry", [row.id]);
			},
		},
		remove: {
			changes: [],
			constraints: { i: { keyOf: "rows" } },
			run(next, [i]: [number], ctx) {
				const row = this.rows[i];
				if (row !== undefined) ctx.notify("deleteEntry", [row.id]);
			},
		},
		more: {
			changes: [],
			run(next, [], ctx) {
				ctx.notify("moreEntries", []);
			},
		},
	},
};

export const register = { EntryList: "EntryList" };
