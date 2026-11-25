// The entries of a thing, a tag or a day, to open one in the event editor
// (components/thing-tracker/panels/entry-list.js as a pure-tutuca module). The panel's chrome
// (panel.tutuca.ts) is imported; its closing messages (panel.js's closing()) are its own.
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
import { MUTED } from "../common.tutuca.ts";
import { panel } from "../panel.tutuca.ts";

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
