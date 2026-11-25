// src/pure/define-text.js as a pure-tutuca module of helpers: the checkComponent and
// defineComponent asks' reports (src/pure/define.js) written as text, read as unknown JSON-like
// values (tutuca/data's get, itemsOf, keysOf) and without regular expressions. The workshop's
// Shelf (shelf.tutuca.ts) imports checkReportText, defineReportText, textOf, isOk and names.
import { get, itemsOf, keysOf, range, toJson } from "tutuca/data";

// String(value) and a template's ${value} for what a report holds.
export function textOf(value: unknown): string {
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
export function names(value: unknown, key: string): string[] {
	return list(value, key).map((name) => textOf(name));
}
// The ok of a report, a check's or a define's.
export function isOk(value: unknown): boolean {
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
export function checkReportText(report: unknown): string {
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
export function defineReportText(answer: unknown): string {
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
