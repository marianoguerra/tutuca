// Creates or edits a tag and the things in it
// (components/thing-tracker/panels/tag-editor.js as a pure-tutuca module). The panel's chrome
// (panel.tutuca.ts) and the search of model.js (search.tutuca.ts) are imported; its closing
// messages (panel.js's closing()) are its own.
import {
	button,
	div,
	each,
	eventKey,
	field,
	footer,
	h2,
	header,
	input,
	label,
	li,
	p,
	render,
	send,
	sourceKey,
	span,
	targetValue,
	ul,
	when,
} from "tutuca/view";
import { MUTED } from "../common.tutuca.ts";
import type { EmojiPicker } from "../emoji-picker.tutuca.ts";
import { panel } from "../panel.tutuca.ts";
import { normalize, terms } from "../search.tutuca.ts";

export type Member = { id: string; emoji: string; title: string; checked: boolean };

/** How well a member matches the query (model.js's scoreThing): all terms must match; an exact
 * emoji query wins outright; 0 when it doesn't match. */
function scoreOf(m: Readonly<Member>, query: string): number {
	if (m.emoji === query.trim()) return 100;
	const title = normalize(m.title);
	return (
		terms(query).reduce((score, part) => {
			if (score === 0) return 0;
			if (title === part) return score + 40;
			if (title.startsWith(part)) return score + 25;
			if (title.includes(part)) return score + 12;
			return 0;
		}, 1) - 1
	);
}

export type SavedTag = { id: string; title: string; emoji: string; thingIds: string[] };

export type TagEditor = {
	mode: "create" | "edit";
	tagId: string;
	emoji: string;
	title: string;
	pickerOpen: boolean;
	picker: EmojiPicker;
	query: string;
	members: Member[];
	confirming: boolean;
	readonly confirmText: string;
	readonly keepLabel: string;
	readonly heading: string;
	readonly isEdit: boolean;
	readonly emojiText: string;
	readonly selectedText: string;
	readonly isEmpty: boolean;
	readonly cannotSave: boolean;
	readonly confirmTitle: string;
};
export interface TagEditorNotifies {
	closePanel(): void;
	saveTag(mode: "create" | "edit", tag: SavedTag): void;
	deleteTag(id: string): void;
}

export const TagEditor = {
	defaults: {
		mode: "create",
		tagId: "",
		emoji: "",
		title: "",
		pickerOpen: false,
		query: "",
		members: [],
		confirming: false,
	},
	queries: {
		get confirmText(): string {
			return "Nothing has been saved yet.";
		},
		get keepLabel(): string {
			return "Keep editing";
		},
		get heading(): string {
			return this.mode === "edit" ? "Edit tag" : "New tag";
		},
		get isEdit(): boolean {
			return this.mode === "edit";
		},
		get emojiText(): string {
			return this.emoji !== "" ? this.emoji : "＋";
		},
		get selectedText(): string {
			return `${this.members.filter((m) => m.checked).length} selected`;
		},
		get isEmpty(): boolean {
			return this.members.length === 0;
		},
		get cannotSave(): boolean {
			return this.title.trim() === "";
		},
		get confirmTitle(): string {
			return this.isEdit ? "Discard changes?" : "Discard this tag?";
		},
	},
	loops: {
		/** Alphabetical, by relevance while searching; ticking never reorders. */
		members: {
			iter(items: Member[]): [number, Member][] {
				const out: [number, Member][] = [];
				items.forEach((m, i) => {
					if (this.query.trim() === "" || scoreOf(m, this.query) > 0) out.push([i, m]);
				});
				return out;
			},
		},
	},
	view: panel(
		field("heading"),
		"Pick which things this tag collects.",
		"",
		"",
		div(
			{ class: "flex flex-col gap-3" },
			div(
				{ class: "flex items-center gap-3" },
				button(
					{
						class:
							"emoji flex size-11 items-center justify-center rounded-xl border border-base-300 text-2xl",
						"aria-label": "Choose an emoji",
						"on:click": send("togglePicker"),
					},
					field("emojiText"),
				),
				input({
					class: "input h-11 flex-1",
					placeholder: "Morning routine",
					"aria-label": "Tag name",
					value: field("title"),
					"on:input": send("setTitle", targetValue()),
				}),
			),
			when(field("pickerOpen"), render(field("picker")), ""),
			div(
				{ class: "flex items-center justify-between" },
				label({ class: "text-sm font-medium" }, "Things"),
				span({ class: `text-xs ${MUTED}` }, field("selectedText")),
			),
			input({
				type: "search",
				class: "input input-sm w-full",
				placeholder: "Search things…",
				"aria-label": "Search things",
				value: field("query"),
				"on:input": send("setQuery", targetValue()),
			}),
			when(
				field("isEmpty"),
				p({ class: `text-sm ${MUTED}` }, "No things to add yet."),
				ul(
					{ class: "flex flex-col" },
					each(
						field("members"),
						li(
							{},
							label(
								{ class: "flex items-center gap-3 py-2 text-sm" },
								input({
									type: "checkbox",
									class: "checkbox checkbox-sm",
									checked: field("checked"),
									"on:change": send("toggleMember", sourceKey()),
								}),
								span({ class: "emoji" }, field("emoji")),
								field("title"),
							),
						),
						"members",
					),
				),
			),
		),
		[
			when(
				field("isEdit"),
				button({ class: "btn btn-outline h-12 text-error", "on:click": send("remove") }, "Delete"),
				"",
			),
			button(
				{
					class: "btn btn-primary h-12 flex-1",
					disabled: field("cannotSave"),
					"on:click": send("save"),
				},
				when(field("isEdit"), "Save", "Create"),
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
		togglePicker: {
			changes: ["pickerOpen"],
			run(next, []: []) {
				next.pickerOpen = !this.pickerOpen;
			},
		},
		/** The picker's notify. */
		emojiPicked: {
			changes: ["emoji", "pickerOpen"],
			run(next, [emoji]: [string], ctx) {
				next.emoji = emoji;
				next.pickerOpen = false;
				ctx.stopNext();
			},
		},
		setTitle: {
			changes: ["title"],
			run(next, [text]: [string]) {
				next.title = text;
			},
		},
		setQuery: {
			changes: ["query"],
			run(next, [text]: [string]) {
				next.query = text;
			},
		},
		toggleMember: {
			changes: ["members"],
			constraints: { i: { keyOf: "members" } },
			run(next, [i]: [number]) {
				const m = next.members[i];
				if (m !== undefined) m.checked = !m.checked;
			},
		},
		save: {
			changes: [],
			run(next, [], ctx) {
				if (this.cannotSave) return;
				const thingIds = this.members.filter((m) => m.checked).map((m) => m.id);
				ctx.notify("saveTag", [
					this.mode,
					{ id: this.tagId, title: this.title.trim(), emoji: this.emoji, thingIds },
				]);
			},
		},
		remove: {
			changes: [],
			run(next, [], ctx) {
				ctx.notify("deleteTag", [this.tagId]);
			},
		},
	},
};

export const register = { TagEditor: "TagEditor" };
