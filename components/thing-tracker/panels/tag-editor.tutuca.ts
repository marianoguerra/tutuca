// Creates or edits a tag and the things in it
// (components/thing-tracker/panels/tag-editor.js as a pure-tutuca module). The panel's chrome
// and closing messages (panel.js) and the search of model.js are this module's own: component
// modules share only types.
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

const MUTED = "text-base-content/60";

/** What the tag and thing editors hold to pick an emoji with (emoji-picker.tutuca.ts's
 * EmojiPicker implements it); it tells them emojiPicked. */
export interface EmojiPicker {
	readonly value: string;
}

/** Accented Latin letters and what they read as without their marks: model.js's normalize
 * strips every diacritic (NFD, \p{Diacritic}), which pure-js can't; these are the common ones. */
const FOLDS: [string, string][] = [
	["à", "a"],
	["á", "a"],
	["â", "a"],
	["ã", "a"],
	["ä", "a"],
	["å", "a"],
	["ā", "a"],
	["ç", "c"],
	["č", "c"],
	["è", "e"],
	["é", "e"],
	["ê", "e"],
	["ë", "e"],
	["ē", "e"],
	["ì", "i"],
	["í", "i"],
	["î", "i"],
	["ï", "i"],
	["ñ", "n"],
	["ò", "o"],
	["ó", "o"],
	["ô", "o"],
	["õ", "o"],
	["ö", "o"],
	["ù", "u"],
	["ú", "u"],
	["û", "u"],
	["ü", "u"],
	["ý", "y"],
	["ÿ", "y"],
	["š", "s"],
	["ž", "z"],
];
/** Whitespace a term ends at, besides " " (model.js splits on /\s+/). */
const SPACES: string[] = ["\t", "\n", "\r", "\f", "\v", "\u00a0"];

/** s lowercased, without the marks of its letters, trimmed. */
function normalize(s: string): string {
	return FOLDS.reduce((acc, [from, to]) => acc.replaceAll(from, to), s.toLowerCase()).trim();
}
/** The words of a query, normalized. */
function terms(q: string): string[] {
	const spaced = SPACES.reduce((acc, sp) => acc.replaceAll(sp, " "), normalize(q));
	return spaced.split(" ").filter((w) => w !== "");
}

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

export type SavedTag = { id: string; title: string; emoji: string; thingIds: string[] };

export type TagEditor = {
	mode: "create" | "edit";
	tagId: string;
	emoji: string;
	title: string;
	pickerOpen: boolean;
	/** null only until init makes it: a field of an imported interface has no default. */
	picker: EmojiPicker | null;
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
		picker: null,
		query: "",
		members: [],
		confirming: false,
	},
	/** The picker, when it wasn't given: tutuca JS's t.component("EmojiPicker") makes one. */
	init(next, ctx) {
		if (this.picker === null) next.picker = ctx.make("EmojiPicker", {});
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
