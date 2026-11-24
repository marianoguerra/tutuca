// The notes list for the sync demos as a pure-tutuca module (components/notes/index.js). Each
// field shows a sync level: the title and notes are shared (replicated and persisted), the
// filter is local (kept on this device only) and the draft is none (lost on reload).
import {
	button,
	div,
	each,
	field,
	form,
	input,
	label,
	option,
	p,
	renderIt,
	select,
	send,
	span,
	targetValue,
	when,
} from "tutuca/view";

export type Note = { text: string; done: boolean };
export interface NoteNotifies {
	removeNote(): void;
}

export const Note = {
	defaults: { text: "", done: false },
	on: {
		toggle: {
			run(next, []: []) {
				next.done = !this.done;
			},
		},
		setText: {
			pure: true,
			run(next, [text]: [string]) {
				next.text = text;
			},
		},
		setDone: {
			pure: true,
			run(next, [done]: [boolean]) {
				next.done = done;
			},
		},
		remove: {
			run(next, [], ctx) {
				ctx.notify("removeNote", []);
			},
		},
	},
	view: div(
		{ class: "group flex items-center gap-3 py-1" },
		input({
			type: "checkbox",
			class: "checkbox checkbox-sm",
			"aria-label": "Done",
			checked: field("done"),
			"on:change": send("toggle"),
		}),
		input({
			class: "input input-sm input-ghost flex-1",
			"aria-label": "Note",
			value: field("text"),
			"on:input": send("setText", targetValue()),
		}),
		button(
			{
				class: "btn btn-ghost btn-xs opacity-0 group-hover:opacity-100",
				"aria-label": "Remove note",
				"on:click": send("remove"),
			},
			"✕",
		),
	),
};

export type NotesFilter = "all" | "open" | "done";

function shows(filter: NotesFilter, note: Readonly<Note>): boolean {
	if (filter === "open") return !note.done;
	if (filter === "done") return note.done;
	return true;
}
function hasNote(notes: Readonly<Note[]>, i: number): boolean {
	return Number.isInteger(i) && i >= 0 && i < notes.length;
}
function openCount(notes: Readonly<Note[]>): number {
	return notes.filter((n) => !n.done).length;
}
function summaryOf(notes: Readonly<Note[]>): string {
	return `${openCount(notes)} open of ${notes.length}`;
}

export type Notes = {
	title: string;
	notes: Note[];
	filter: NotesFilter;
	draft: string;
	readonly summary: string;
	readonly outline: string;
	readonly isEmpty: boolean;
};

export const Notes = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Notes",
			icon: "📝",
			description: "A list of short notes to tick off.",
		},
		// An agent adds, edits, ticks off and removes notes by their index (in the outline).
		"https://tutuca.dev/meta/agent": {
			prompt:
				"A list of short notes, each open or done, by index from 0 (indexes move when a note is removed: read them from the outline each time).",
			summary: "outline",
			tools: [
				{
					name: "add_notes",
					kind: "message",
					target: null,
					description: "Add notes at the end, one per text.",
					params: ["texts"],
					result: null,
				},
				{
					name: "set_note",
					kind: "message",
					target: null,
					description: "Change a note's text.",
					params: ["index", "text"],
					result: null,
				},
				{
					name: "set_done",
					kind: "message",
					target: null,
					description: "Tick a note off, or open it again.",
					params: ["index", "done"],
					result: null,
				},
				{
					name: "remove_note",
					kind: "message",
					target: null,
					description: "Remove a note.",
					params: ["index"],
					result: null,
				},
				{
					name: "set_title",
					kind: "message",
					target: "setTitle",
					description: "Change the list's title.",
					params: ["title"],
					result: null,
				},
			],
		},
	},
	defaults: { title: "Shared notes", notes: [], filter: "all", draft: "" },
	sync: { filter: "local", draft: "none" },
	queries: {
		get summary(): string {
			return summaryOf(this.notes);
		},
		// The title and each note, by index, for an agent.
		get outline(): string {
			const lines = this.notes.map((n, i) => `${i}. [${n.done ? "x" : " "}] ${n.text}`);
			return `${this.title} (${summaryOf(this.notes)})\n${lines.length === 0 ? "No notes." : lines.join("\n")}`;
		},
		get isEmpty(): boolean {
			return !this.notes.some((n) => shows(this.filter, n));
		},
	},
	loops: {
		visible: {
			filter(key: number, note: Note): boolean {
				return shows(this.filter, note);
			},
		},
	},
	view: div(
		{ class: "mx-auto flex max-w-xl flex-col gap-4 p-4" },
		input({
			class: "input input-lg input-ghost w-full font-semibold",
			"aria-label": "Title",
			value: field("title"),
			"on:input": send("setTitle", targetValue()),
		}),
		form(
			{ class: "flex gap-2", "on:submit+prevent": send("add") },
			input({
				class: "input input-sm input-bordered flex-1",
				"aria-label": "New note",
				placeholder: "A new note (not saved until added)",
				value: field("draft"),
				"on:input": send("setDraft", targetValue()),
			}),
			button({ type: "submit", class: "btn btn-sm btn-primary" }, "Add"),
		),
		div(
			{ class: "flex items-center justify-between text-sm" },
			span({ class: "opacity-70" }, field("summary")),
			label(
				{ class: "flex items-center gap-2" },
				"Show (this device only)",
				select(
					{
						class: "select select-sm select-bordered",
						value: field("filter"),
						"on:change": send("setFilter", targetValue()),
					},
					option({ value: "all" }, "All"),
					option({ value: "open" }, "Open"),
					option({ value: "done" }, "Done"),
				),
			),
		),
		div({ class: "flex flex-col" }, each(field("notes"), renderIt(), "visible")),
		when(field("isEmpty"), p({ class: "py-6 text-center text-sm opacity-60" }, "No notes"), ""),
	),
	on: {
		setTitle: {
			run(next, [title]: [string]) {
				next.title = title;
			},
		},
		setDraft: {
			run(next, [text]: [string]) {
				next.draft = text;
			},
		},
		setFilter: {
			run(next, [filter]: [NotesFilter]) {
				next.filter = filter;
			},
		},
		add: {
			run(next, [], ctx) {
				const text = this.draft.trim();
				if (text === "") return;
				next.notes.push(ctx.make("Note", { text }));
				next.draft = "";
			},
		},
		// Pure, as the JS original's: its ctx makes the Notes.
		add_notes: {
			pure: true,
			pre(prev, [texts]: [string[]], info) {
				return texts.every((text) => text.length >= 1);
			},
			why: "every note needs a text",
			run(next, [texts]: [string[]], ctx) {
				for (const text of texts) next.notes.push(ctx.make("Note", { text }));
			},
		},
		set_note: {
			pure: true,
			constraints: { i: { int: true }, text: { minLength: 1 } },
			pre(prev, [i, text]: [number, string], info) {
				return hasNote(prev.notes, i);
			},
			why: "there's no note at that index",
			run(next, [i, text]: [number, string]) {
				const note = next.notes[i];
				if (note === undefined) return;
				next.notes[i] = tutuca.apply(note, "setText", text);
			},
		},
		set_done: {
			pure: true,
			constraints: { i: { int: true } },
			pre(prev, [i, done]: [number, boolean], info) {
				return hasNote(prev.notes, i);
			},
			why: "there's no note at that index",
			run(next, [i, done]: [number, boolean]) {
				const note = next.notes[i];
				if (note === undefined) return;
				next.notes[i] = tutuca.apply(note, "setDone", done);
			},
		},
		remove_note: {
			pure: true,
			constraints: { i: { int: true } },
			pre(prev, [i]: [number], info) {
				return hasNote(prev.notes, i);
			},
			why: "there's no note at that index",
			run(next, [i]: [number]) {
				next.notes.splice(i, 1);
			},
		},
		removeNote: {
			sourceKey: { keyOf: "notes" },
			run(next, [], ctx) {
				ctx.stopNext(); // The notes may be inside another component.
				if (ctx.sourceKey !== undefined) next.notes.splice(ctx.sourceKey, 1);
			},
		},
	},
};

export const register = { Note: "Note", Notes: "Notes" };
