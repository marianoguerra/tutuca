// Edits a logged event: when it happened, its measurements and notes
// (components/thing-tracker/panels/event-editor.js as a pure-tutuca module). The panel's chrome
// (panel.tutuca.ts) is imported; its closing messages (panel.js's closing()) and
// fromDatetimeLocal (time.js, used by no other port) are its own.

import { daysFromCivil } from "tutuca/data";
import {
	button,
	div,
	eventKey,
	field,
	footer,
	h2,
	header,
	input,
	label,
	p,
	renderEach,
	send,
	targetValue,
	textarea,
	when,
} from "tutuca/view";
import { MUTED } from "../common.tutuca.ts";
import { panel } from "../panel.tutuca.ts";
import type { Prompt } from "./measurement-wizard.tutuca.ts";

const MINUTE = 60000;
const DAY = 86400000;
const DIGITS = "0123456789";

/** Whether text[from, to) is all ASCII digits. */
function digitsAt(text: string, from: number, to: number): boolean {
	return text
		.slice(from, to)
		.split("")
		.every((ch) => DIGITS.includes(ch));
}
/** "YYYY-MM-DDTHH:MM[:SS]" in the local time tz minutes from UTC, as epoch ms; null when it
 * isn't one. As Date.UTC reads it: fields past their range carry over, years 0..99 are 19xx. */
function fromDatetimeLocal(text: string, tz: number): number | null {
	const long = text.length === 19;
	if (text.length !== 16 && !long) return null;
	const shape =
		digitsAt(text, 0, 4) &&
		text.slice(4, 5) === "-" &&
		digitsAt(text, 5, 7) &&
		text.slice(7, 8) === "-" &&
		digitsAt(text, 8, 10) &&
		text.slice(10, 11) === "T" &&
		digitsAt(text, 11, 13) &&
		text.slice(13, 14) === ":" &&
		digitsAt(text, 14, 16) &&
		(!long || (text.slice(16, 17) === ":" && digitsAt(text, 17, 19)));
	if (!shape) return null;
	const year = Number(text.slice(0, 4));
	const month = Number(text.slice(5, 7)) - 1;
	const y = (year <= 99 ? year + 1900 : year) + Math.floor(month / 12);
	const m = (((month % 12) + 12) % 12) + 1;
	const ms =
		daysFromCivil(y, m, 1) * DAY +
		(Number(text.slice(8, 10)) - 1) * DAY +
		Number(text.slice(11, 13)) * 3600000 +
		Number(text.slice(14, 16)) * MINUTE +
		(long ? Number(text.slice(17, 19)) * 1000 : 0);
	if (Math.abs(ms) > 8.64e15) return null;
	return ms - tz * MINUTE;
}

export type EntryMeasurement = { measurementId: string; value: number };
export type Entry = {
	mode: "create" | "edit";
	id: string;
	thingId: string;
	recordedAt: number;
	actualAt: number;
	notes: string;
	measurements: EntryMeasurement[];
};

export type EventEditor = {
	mode: "create" | "edit";
	eventId: string;
	thingId: string;
	heading: string;
	subtitle: string;
	recordedAt: number;
	when: string;
	tz: number;
	notes: string;
	values: Prompt[];
	confirming: boolean;
	readonly keepLabel: string;
	readonly actualAt: number | null;
	readonly isInvalid: boolean;
	readonly isEdit: boolean;
	readonly primaryLabel: string;
	readonly confirmTitle: string;
	readonly confirmText: string;
};
export interface EventEditorNotifies {
	closePanel(): void;
	saveEntry(entry: Entry): void;
	deleteEntry(id: string): void;
}

export const EventEditor = {
	defaults: {
		mode: "create",
		eventId: "",
		thingId: "",
		heading: "Entry",
		subtitle: "",
		recordedAt: 0,
		when: "",
		tz: 0,
		notes: "",
		values: [],
		confirming: false,
	},
	constraints: { recordedAt: { int: true }, tz: { int: true, min: -840, max: 840 } },
	queries: {
		get keepLabel(): string {
			return "Keep editing";
		},
		get actualAt(): number | null {
			return fromDatetimeLocal(this.when, this.tz);
		},
		get isInvalid(): boolean {
			return this.actualAt === null;
		},
		get isEdit(): boolean {
			return this.mode === "edit";
		},
		get primaryLabel(): string {
			return this.isEdit ? "Save" : "Log entry";
		},
		get confirmTitle(): string {
			return this.isEdit ? "Discard changes?" : "Discard this entry?";
		},
		get confirmText(): string {
			return this.isEdit ? "Your edits won't be saved." : "Nothing has been logged yet.";
		},
	},
	loops: { fields: { view: "field" } },
	view: panel(
		field("heading"),
		field("subtitle"),
		"",
		"",
		div(
			{ class: "space-y-4" },
			div(
				{ class: "flex flex-col gap-1.5" },
				label({ class: "text-sm font-medium" }, "When did it happen?"),
				input({
					type: "datetime-local",
					class: "input input-sm w-full",
					"aria-label": "When did it happen?",
					"aria-invalid": when(field("isInvalid"), "true", "false"),
					value: field("when"),
					"on:input": send("setWhen", targetValue()),
				}),
				when(
					field("isInvalid"),
					p({ class: "text-xs text-error" }, "That isn't a valid time."),
					"",
				),
			),
			renderEach(field("values"), "fields"),
			div(
				{ class: "flex flex-col gap-1.5" },
				label({ class: "text-sm font-medium" }, "Notes (optional)"),
				textarea({
					class: "textarea w-full",
					rows: "3",
					"aria-label": "Notes",
					placeholder: "Anything worth remembering about this one?",
					value: field("notes"),
					"on:input": send("setNotes", targetValue()),
				}),
			),
		),
		[
			when(
				field("isEdit"),
				button(
					{ class: "btn btn-outline h-12 shrink-0 text-error", "on:click": send("remove") },
					"Delete",
				),
				"",
			),
			button(
				{
					class: "btn btn-primary h-12 flex-1 text-base",
					disabled: field("isInvalid"),
					"on:click": send("save"),
				},
				field("primaryLabel"),
			),
		],
	),
	on: {
		/** Escape and ✕ ask first: the editor always has something to lose. */
		requestClose: {
			changes: ["confirming"],
			run(next, []: []) {
				next.confirming = true;
			},
		},
		key: {
			changes: ["confirming"],
			run(next, [key]: [string]) {
				if (key !== "Escape") return;
				next.confirming = !this.confirming;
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
		setWhen: {
			changes: ["when"],
			run(next, [text]: [string]) {
				next.when = text;
			},
		},
		setNotes: {
			changes: ["notes"],
			run(next, [text]: [string]) {
				next.notes = text;
			},
		},
		save: {
			changes: [],
			run(next, [], ctx) {
				const actualAt = this.actualAt;
				if (actualAt === null) return;
				const measurements = this.values
					.filter((v) => v.base > 0)
					.map((v) => ({ measurementId: v.measurementId, value: v.base }));
				ctx.notify("saveEntry", [
					{
						mode: this.mode,
						id: this.eventId,
						thingId: this.thingId,
						recordedAt: this.recordedAt,
						actualAt,
						notes: this.notes,
						measurements,
					},
				]);
			},
		},
		remove: {
			changes: [],
			run(next, [], ctx) {
				ctx.notify("deleteEntry", [this.eventId]);
			},
		},
	},
};

export const register = { EventEditor: "EventEditor" };
