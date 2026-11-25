// The tour's path tree (tree.js as a pure-tutuca module): a row per step of the tree, as the
// text outline shows it, lit where the page points. rowsOf (tree.js, the page's) makes the
// rows' fields from a running app's path tree.
import { div, each, field, renderEach, send, span, when } from "tutuca/view";

// What a place counts, in the order a row shows them (tree.js's KINDS), and what each one is.
const KINDS = ["event", "walk", "passed", "handled", "other"];

export type Counts = {
	event: number;
	walk: number;
	passed: number;
	handled: number;
	other: number;
};
export type Mark = { name: string; icon: string };
export type Part = { text: string; tone: string };
export type Badge = { icon: string; title: string };

/** How many of kind counts has. */
function countOf(counts: Readonly<Counts>, kind: string): number {
	if (kind === "event") return counts.event;
	if (kind === "walk") return counts.walk;
	if (kind === "passed") return counts.passed;
	if (kind === "handled") return counts.handled;
	return counts.other;
}

/** What a count of kind is. */
function kindText(kind: string): string {
	if (kind === "event") return "events here";
	if (kind === "walk") return "events walked through";
	if (kind === "passed") return "notifications passed through";
	if (kind === "handled") return "handled here";
	return "not delivered or failed";
}

/** The kinds a row shows a number for: other only when there's any. */
function shownKinds(counts: Readonly<Counts>): string[] {
	return KINDS.filter((kind) => kind !== "other" || counts.other > 0);
}

export interface TourStepNotifies {
	/** To whoever holds the tree: show the place at key in the inspector. */
	pick(key: string): void;
}

export type TourStep = {
	key: string;
	guide: string;
	mark: "active" | "inactive" | "last";
	parts: Part[];
	comp: string;
	light: "" | "walk" | "target" | "hop";
	note: string;
	copied: boolean;
	hover: boolean;
	counts: Counts;
	agents: Mark[];
	bases: Mark[];
	selected: boolean;
	readonly markText: string;
	readonly rowClass: string;
	readonly agentMarks: Badge[];
	readonly baseMarks: Badge[];
	readonly hasCounts: boolean;
	readonly countParts: Part[];
	readonly countsTitle: string;
	readonly hasComp: boolean;
	readonly hasNote: boolean;
};
export const TourStep = {
	defaults: {
		key: "",
		guide: "",
		mark: "active",
		parts: [],
		comp: "",
		light: "",
		note: "",
		copied: false,
		hover: false,
		counts: { event: 0, walk: 0, passed: 0, handled: 0, other: 0 },
		agents: [],
		bases: [],
		selected: false,
	},
	queries: {
		get markText(): string {
			return this.mark === "active" ? "●" : this.mark === "inactive" ? "○" : "◆";
		},
		get rowClass(): string {
			const names = ["pt-row", `pt-${this.mark}`];
			if (this.light !== "") names.push(`pt-light-${this.light}`);
			if (this.copied) names.push("pt-copied");
			if (this.hover) names.push("pt-hover");
			if (this.selected) names.push("pt-selected");
			return names.join(" ");
		},
		get agentMarks(): Badge[] {
			return this.agents.map((m) => ({ icon: m.icon, title: `${m.name} is here` }));
		},
		get baseMarks(): Badge[] {
			return this.bases.map((m) => ({ icon: m.icon, title: `${m.name} started here` }));
		},
		get hasCounts(): boolean {
			return KINDS.some((kind) => countOf(this.counts, kind) > 0);
		},
		// Each number in its kind's colour, a zero dimmed, with a / between them.
		get countParts(): Part[] {
			return shownKinds(this.counts).flatMap((kind, i) => {
				const n = countOf(this.counts, kind);
				const part = {
					text: String(n),
					tone: `pt-count pt-count-${kind}${n === 0 ? " pt-zero" : ""}`,
				};
				return i === 0 ? [part] : [{ text: "/", tone: "pt-count-sep" }, part];
			});
		},
		get countsTitle(): string {
			return shownKinds(this.counts)
				.map((kind) => `${countOf(this.counts, kind)} ${kindText(kind)}`)
				.join(" / ");
		},
		get hasComp(): boolean {
			return this.comp !== "";
		},
		get hasNote(): boolean {
			return this.note !== "";
		},
	},
	view: div(
		{ class: field("rowClass"), "data-step": field("key"), "on:click": send("pick") },
		span({ class: "pt-guide" }, field("guide")),
		span({ class: "pt-mark" }, field("markText")),
		span({ class: "pt-text" }, each(field("parts"), span({ class: field("tone") }, field("text")))),
		when(field("hasComp"), span({ class: "pt-comp" }, field("comp")), ""),
		when(field("hasNote"), span({ class: "pt-note" }, field("note")), ""),
		when(
			field("selected"),
			span({ class: "pt-inspected", title: "The inspector shows this place" }, "🔍"),
			"",
		),
		each(
			field("baseMarks"),
			span({ class: "pt-base", title: field("title") }, "⚓", field("icon")),
		),
		each(field("agentMarks"), span({ class: "pt-agent", title: field("title") }, field("icon"))),
		when(
			field("hasCounts"),
			span(
				{ class: "pt-counts", title: field("countsTitle") },
				each(field("countParts"), span({ class: field("tone") }, field("text"))),
			),
			"",
		),
	),
	on: {
		// A click on the row: whoever holds the tree shows the place in its inspector.
		pick: {
			run(next, [], ctx) {
				if (this.key !== "") ctx.notify("pick", [this.key]);
			},
		},
	},
};

export type TourTree = { rows: TourStep[] };
export const TourTree = {
	defaults: { rows: [] },
	view: div({ class: "pt-tree" }, renderEach(field("rows"))),
	on: {
		// Lights the rows at keys as kind, with note.
		light: {
			run(next, [keys, kind, note = ""]: [string[], "" | "walk" | "target" | "hop", string?]) {
				for (const row of next.rows) {
					if (row.key === "" || !keys.includes(row.key)) continue;
					row.light = kind;
					row.note = note;
				}
			},
		},
		copied: {
			run(next, [keys]: [string[]]) {
				for (const row of next.rows) row.copied = row.key !== "" && keys.includes(row.key);
			},
		},
		hover: {
			run(next, [key]: [string]) {
				for (const row of next.rows) row.hover = key !== "" && row.key === key;
			},
		},
		clear: {
			run(next, []: []) {
				for (const row of next.rows) {
					row.light = "";
					row.note = "";
					row.copied = false;
				}
			},
		},
	},
};
