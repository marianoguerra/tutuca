// The workshop's app as a pure-tutuca module: a Shelf of components of any kind, which defines
// new ones in its own scope from a pure-tutuca module's source (the defineComponent ask), checks
// one without defining it (checkComponent), and adds an instance of any component its scope can
// make, by name. Defining a name that's there again gives it a new definition, and the instances
// on the shelf move onto it with their state.
//
// The page answers checkComponent and defineComponent (src/pure/define.js's componentAsks, as
// for the JS shelf). The JS writes their reports with src/pure/define-text.js's
// checkReportText and defineReportText; a component module imports no code, so they are
// written again below, as module helpers that read the reports as unknown JSON-like values
// (tutuca/data's get, itemsOf, keysOf), and without regular expressions. What the source box
// starts with (STARTER) and the first Note are the page's make, which stays in shelf.js.
import { get, itemsOf, keysOf, range, toJson } from "tutuca/data";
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

// --- define-text.js's reports as text ------------------------------------------------------

// String(value) and a template's ${value} for what a report holds.
function textOf(value: unknown): string {
	if (typeof value === "string") return value;
	if (typeof value === "number" || typeof value === "boolean") return String(value);
	if (value === undefined) return "undefined";
	if (value === null) return "null";
	return toJson(value, 0);
}
function textAt(value: unknown, key: string): string {
	return textOf(get(value, key));
}
function num(value: unknown, key: string): number {
	const n = get(value, key);
	return typeof n === "number" ? n : 0;
}
function list(value: unknown, key: string): unknown[] {
	return itemsOf(get(value, key));
}
function names(value: unknown, key: string): string[] {
	return list(value, key).map((name) => textOf(name));
}
// The ok of a report, a check's or a define's.
function isOk(value: unknown): boolean {
	return get(value, "ok") === true;
}
// s n times (pure-js has no String.prototype.repeat).
function repeated(s: string, n: number): string {
	return range(0, n)
		.map(() => s)
		.join("");
}
function countText(n: number, what: string, plural: string): string {
	return `${n} ${what}${n === 1 ? "" : plural}`;
}
function listText(items: string[]): string {
	return items.join(", ");
}
// A path's keys, as tutuca's tree prints them: ".items[0].label", "·" for the root.
function pathText(keys: unknown): string {
	const out = itemsOf(keys)
		.map((key) => (typeof key === "string" ? `.${key}` : `[${toJson(key, 0)}]`))
		.join("");
	return out === "" ? "·" : out;
}
// The line's text up to the span, every character a space but tabs: the span lines up however
// wide tabs show.
function blanked(line: string): string {
	return line
		.split("")
		.map((c) => (c === "\t" ? "\t" : " "))
		.join("");
}

// One diagnostic: code and message, then where it is. A pure-js one shows its line of source
// with the span underlined, a tutuca one the component and view it's in.
function diagnosticText(d: unknown): string {
	const out = [`${textAt(d, "severity")}[${textAt(d, "code")}]: ${textAt(d, "message")}`];
	const line = get(d, "line");
	const component = get(d, "component");
	if (typeof line === "number") {
		const sourceLine = textAt(d, "sourceLine");
		const column = num(d, "column");
		const gutter = repeated(" ", String(line).length);
		const width =
			get(d, "endLine") === line
				? Math.max(1, num(d, "endColumn") - column)
				: Math.max(1, sourceLine.length - column + 1);
		out.push(
			`${gutter} --> line ${line}, column ${column}`,
			`${gutter} |`,
			`${line} | ${sourceLine}`,
			`${gutter} | ${blanked(sourceLine.slice(0, column - 1))}${repeated("^", width)}`,
		);
	} else if (component !== null) {
		const view = get(d, "view");
		const path = get(d, "path");
		const where =
			view === null ? `in ${textOf(component)}` : `in ${textOf(component)}, view ${textOf(view)}`;
		out.push(`  --> ${where}${path === null || path === "" ? "" : ` (at ${textOf(path)})`}`);
	}
	const exclusion = get(d, "exclusion");
	if (exclusion === "by-design") out.push("  = note: pure-js leaves this out by design");
	else if (exclusion === "omitted") {
		const profile = get(d, "profile");
		const by = profile === null ? "" : `; the ${textOf(profile)} profile admits it`;
		out.push(`  = note: pure-js doesn't have this yet${by}`);
	}
	const help = get(d, "help");
	if (help !== null) out.push(`  = help: ${textOf(help)}`);
	return out.join("\n");
}

// The errors and warnings, counted and in full, then the notes, a line each.
function diagnosticsText(all: Readonly<unknown[]>): string[] {
	const notes = all.filter((d) => get(d, "severity") === "note");
	const diagnostics = all.filter((d) => get(d, "severity") !== "note");
	const errors = diagnostics.filter((d) => get(d, "severity") === "error").length;
	const warnings = diagnostics.length - errors;
	const out: string[] = [];
	if (diagnostics.length > 0) {
		out.push(
			`${countText(errors, "error", "s")}, ${countText(warnings, "warning", "s")}:`,
			"",
			diagnostics.map((d) => diagnosticText(d)).join("\n\n"),
		);
	}
	for (const d of notes) out.push(`note: ${textAt(d, "message")}.`);
	return out;
}

// A param's type as the outline has it: a bare kind ("number") without its quotes.
function paramType(type: unknown): string {
	if (type === null) return "?";
	const t = textOf(type);
	if (t.length < 3 || !t.startsWith('"') || !t.endsWith('"')) return t;
	const inner = t.slice(1, t.length - 1);
	return inner.split("").every((c) => c >= "a" && c <= "z") ? inner : t;
}
// What each component's agent will have: its tools as calls, those that only read marked, and
// what it sees every step. Lines.
function agentsText(agents: unknown): string[] {
	return keysOf(agents).map((name) => {
		const agent = get(agents, name);
		const calls = list(agent, "tools").map((tool) => {
			const params = list(tool, "params")
				.map((param) => `${textAt(param, "name")}: ${paramType(get(param, "type"))}`)
				.join(", ");
			return `${textAt(tool, "name")}(${params})${get(tool, "kind") === "query" ? " (reads)" : ""}`;
		});
		const summary = get(agent, "summary");
		const sees = summary === null ? "its state as JSON" : textOf(summary);
		const tools = calls.length === 0 ? "no tools" : `tools ${calls.join(", ")}`;
		return `${name}'s agent will have ${tools}; it sees ${sees} every step.`;
	});
}

// How many of the examples pass, when there are any (those that fail are diagnostics).
function examplesText(examples: Readonly<unknown[]>): string[] {
	if (examples.length === 0) return [];
	const passed = examples.filter((e) => isOk(e)).length;
	const shown = examples.map(
		(e) => `${isOk(e) ? "✓" : "✗"} ${textAt(e, "component")}.${textAt(e, "name")}`,
	);
	return [`Examples: ${passed} of ${examples.length} pass (${shown.join(", ")}).`];
}

// checkComponentSource's report.
function checkReportText(report: unknown): string {
	const lines: string[] = [];
	if (isOk(report)) {
		lines.push(`It checks: defines ${listText(names(report, "components"))}.`);
		const replaces = names(report, "replaces");
		if (replaces.length > 0) {
			lines.push(
				`Defining it gives ${listText(replaces)} a new definition: the instances there are now move onto it, with their state.`,
			);
		}
		for (const name of names(report, "shadows")) {
			lines.push(`${name} here would be its own, over the ${name} above it.`);
		}
		lines.push(...agentsText(get(report, "agents")));
		lines.push(...examplesText(list(report, "examples")));
	} else {
		lines.push("It doesn't check, so it can't be defined.");
		lines.push(...examplesText(list(report, "examples")));
	}
	lines.push(...diagnosticsText(list(report, "diagnostics")));
	return lines.join("\n");
}

// The defineComponent ask's answer.
function defineReportText(answer: unknown): string {
	if (!isOk(answer)) {
		return ["Nothing was defined.", ...diagnosticsText(list(answer, "diagnostics"))].join("\n");
	}
	const shadowed = names(answer, "shadowed");
	const replaced = names(answer, "replaced");
	const fresh = names(answer, "registered").filter(
		(name) => !replaced.includes(name) && !shadowed.includes(name),
	);
	const scope = get(answer, "scope");
	const where = typeof scope === "string" && scope !== "" ? ` in scope ${scope}` : "";
	const lines: string[] = [];
	if (fresh.length > 0) lines.push(`Defined ${listText(fresh)}${where}.`);
	for (const name of shadowed) lines.push(`Defined ${name}${where}, over the ${name} above it.`);
	if (replaced.length > 0) {
		lines.push(
			`Gave ${listText(replaced)}${where} a new definition; the instances there were moved onto it.`,
		);
		for (const path of list(answer, "added"))
			lines.push(`  ${pathText(path)} added, at its default`);
		for (const r of list(answer, "reset")) {
			const before = toJson(get(r, "before"), 0);
			const after = toJson(get(r, "after"), 0);
			lines.push(`  ${pathText(get(r, "path"))} reset: ${before} → ${after}`);
		}
		for (const path of list(answer, "dropped")) lines.push(`  ${pathText(path)} dropped`);
	}
	lines.push(...agentsText(get(answer, "agents")));
	lines.push(...diagnosticsText(list(answer, "diagnostics")));
	return lines.join("\n");
}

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
