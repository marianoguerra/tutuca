// The workshop's app as a pure-tutuca module: a Shelf of components of any kind, which defines
// new ones in its own scope from a pure-tutuca module's source (the defineComponent ask), checks
// one without defining it (checkComponent), and adds an instance of any component its scope can
// make, by name. Defining a name that's there again gives it a new definition, and the instances
// on the shelf move onto it with their state.
//
// The page answers checkComponent and defineComponent (src/pure/define.js's componentAsks, as
// for the JS shelf). The JS writes their reports with src/pure/define-text.js's
// checkReportText and defineReportText; here they are define-text.tutuca.ts's, imported for
// their values. What the source box starts with (STARTER) and the first Note are the page's
// make, which stays in shelf.js.
import { get } from "tutuca/data";
import {
	div,
	each,
	field,
	form,
	h,
	h2,
	input,
	li,
	p,
	pre,
	renderIt,
	send,
	sourceKey,
	span,
	targetValue,
	textarea,
	ul,
	when,
} from "tutuca/view";
import { checkReportText, defineReportText, isOk, names, textOf } from "./define-text.tutuca.ts";

// --- the components ------------------------------------------------------------------------

/** A component written in JavaScript in the original, there from the start. */
export type Note = { text: string };
export const Note = {
	defaults: { text: "A note" },
	view: p({ class: "italic opacity-80" }, field("text")),
};

export type Shelf = {
	items: Component[];
	/** The module in the source box. */
	source: string;
	/** The name typed to add one by. */
	addName: string;
	/** What the last check, define or add said. */
	report: string;
	/** The names defined here so far, in order. */
	defined: string[];
	readonly hasItems: boolean;
	readonly hasReport: boolean;
	readonly definedText: string;
};
export interface ShelfAsks {
	/** checkComponentSource's report, answered by the page. */
	checkComponent(source: string): unknown;
	/** defineComponentSource's answer, answered by the page. */
	defineComponent(source: string): unknown;
}

export const Shelf = {
	defaults: { items: [], source: "", addName: "", report: "", defined: [] },
	queries: {
		get hasItems(): boolean {
			return this.items.length > 0;
		},
		get hasReport(): boolean {
			return this.report !== "";
		},
		get definedText(): string {
			return this.defined.length === 0 ? "none yet" : this.defined.join(", ");
		},
	},
	// h("button"), not button: the JS's buttons say their type, after their class.
	view: div(
		{ class: "flex flex-col gap-4" },
		h2({ class: "text-xs font-bold uppercase opacity-60" }, "Shelf"),
		when(
			field("hasItems"),
			ul(
				{ class: "flex flex-col gap-2" },
				each(
					field("items"),
					li(
						{ class: "flex items-center gap-3 rounded-box border border-base-300 p-3" },
						div({ class: "flex-1" }, renderIt()),
						h(
							"button",
							{
								class: "btn btn-xs btn-ghost",
								title: "Take it off the shelf",
								"on:click": send("remove", sourceKey()),
							},
							"✕",
						),
					),
				),
			),
			p({ class: "text-sm opacity-60" }, "Nothing on the shelf."),
		),
		form(
			{ class: "flex flex-col gap-2", "on:submit+prevent": send("defineSource") },
			textarea({
				class: "textarea textarea-bordered font-mono text-xs h-64 w-full",
				"aria-label": "Component source",
				spellcheck: "false",
				value: field("source"),
				"on:input": send("setSource", targetValue()),
			}),
			div(
				{ class: "flex flex-wrap items-center gap-2" },
				h(
					"button",
					{ class: "btn btn-sm", type: "button", "on:click": send("checkSource") },
					"Check",
				),
				h("button", { class: "btn btn-sm btn-primary", type: "submit" }, "Define"),
				span({ class: "text-sm opacity-70" }, "Defined here: ", field("definedText")),
			),
		),
		form(
			{ class: "flex items-center gap-2", "on:submit+prevent": send("addNamed") },
			input({
				class: "input input-sm input-bordered w-48",
				"aria-label": "Component name",
				placeholder: "Component name",
				value: field("addName"),
				"on:input": send("setAddName", targetValue()),
			}),
			h("button", { class: "btn btn-sm", type: "submit" }, "Add"),
		),
		when(
			field("hasReport"),
			pre(
				{ class: "shelf-report whitespace-pre-wrap rounded-box bg-base-200 p-3 font-mono text-xs" },
				field("report"),
			),
			"",
		),
	),
	on: {
		setSource: {
			pure: true,
			run(next, [text]: [string]) {
				next.source = text;
			},
		},
		setAddName: {
			pure: true,
			run(next, [text]: [string]) {
				next.addName = text;
			},
		},
		/** Checks source where the shelf is, defining nothing: the report says what's wrong. */
		check: {
			constraints: { source: { minLength: 1 } },
			run(next, [source]: [string], ctx) {
				next.source = source;
				next.report = "Checking…";
				ctx.ask("checkComponent", [source]);
			},
		},
		/**
		 * Defines what source says in the shelf's scope, once it checks; a name that's there
		 * already gets the new definition.
		 */
		define: {
			constraints: { source: { minLength: 1 } },
			run(next, [source]: [string], ctx) {
				next.source = source;
				next.report = "Defining…";
				ctx.ask("defineComponent", [source]);
			},
		},
		// The source box's buttons.
		checkSource: {
			run(next, [], ctx) {
				if (this.source.trim() === "") return;
				next.report = "Checking…";
				ctx.ask("checkComponent", [this.source]);
			},
		},
		defineSource: {
			run(next, [], ctx) {
				if (this.source.trim() === "") return;
				next.report = "Defining…";
				ctx.ask("defineComponent", [this.source]);
			},
		},
		/**
		 * A new name on the shelf, made with fields (its defaults for what they leave out), by a
		 * name its scope can make.
		 */
		add: {
			constraints: { name: { minLength: 1 } },
			run(next, [name, fields]: [string, unknown], ctx) {
				const made = ctx.tryMake(name, fields === null || fields === undefined ? {} : fields);
				if (made.err !== undefined) {
					const known = ctx.componentNames(true).join(", ");
					next.report = `Can't add ${name}: ${made.err.error}. The shelf can make: ${known}.`;
					return;
				}
				next.items.push(made.ok);
				next.report = `Added ${name}, now at .items[${this.items.length}].`;
			},
		},
		addNamed: {
			run(next, [], ctx) {
				const name = this.addName.trim();
				if (name === "") return;
				const made = ctx.tryMake(name, {});
				if (made.err !== undefined) {
					next.report = `Can't add ${name}: ${made.err.error}.`;
					return;
				}
				next.items.push(made.ok);
				next.report = `Added ${name}, now at .items[${this.items.length}].`;
			},
		},
		remove: {
			constraints: { i: { int: true, min: 0 } },
			run(next, [i]: [number]) {
				next.items.splice(i, 1);
			},
		},
	},
	answers: {
		checkComponent: {
			ok(next, [report]: [unknown], ctx) {
				next.report = checkReportText(report);
			},
			error(next, [error]: [unknown], ctx) {
				const message = get(error, "message");
				next.report = `It wasn't checked: ${textOf(message === undefined || message === null ? error : message)}`;
			},
			unhandled(next, [], ctx) {
				next.report = "It wasn't checked: this page can't check components.";
			},
		},
		defineComponent: {
			ok(next, [answer]: [unknown], ctx) {
				next.report = defineReportText(answer);
				if (!isOk(answer)) return;
				for (const name of names(answer, "registered")) {
					if (!next.defined.includes(name)) next.defined.push(name);
				}
			},
			error(next, [error]: [unknown], ctx) {
				const message = get(error, "message");
				next.report = `It wasn't defined: ${textOf(message === undefined || message === null ? error : message)}`;
			},
			unhandled(next, [], ctx) {
				next.report = "It wasn't defined: this page can't define components.";
			},
		},
	},
};

/** The asks the page answers (componentAsks, src/pure/define.js). */
export const hostAsks = ["checkComponent", "defineComponent"];
