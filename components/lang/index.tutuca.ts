// The AST of a small dynamically typed language (index.js as a pure-tutuca module): numbers,
// booleans, strings, variables, arithmetic, comparisons, and/or, if expressions and calls to
// built-in functions. A program is assignments followed by a result expression. Every node has
// a view and an edit view for each notation (Lisp, Python, JavaScript and Forth), named like
// viewLisp or editForth, and Editor pushes the one its two toggles pick above the whole tree.
//
// Evaluating: every node has evaluate(env), as in index.js, a query that gives its value or the
// error that stopped it (index.js throws a LangError), the first one in the order index.js
// evaluates them; Program runs its statements in order, each adding its name to the env.
//
// Moving a node by dragging it into a hole: Hole's dropNode tells the editor the keys of the
// dragged node and of the hole (ctx.drag.path, ctx.path), and Editor's placeNode puts it there
// with placeAt, which every node takes. What index.js finds by reflection (the node at keys,
// specOf(...).name), each node says itself: nodeAt(keys), the expression at keys below it.

import { nameOf, range } from "tutuca/data";
import {
	button,
	div,
	dragKey,
	dropHalf,
	each,
	eventProperty,
	field,
	input,
	lookupBind,
	option,
	pre,
	pushView,
	render,
	renderIt,
	select,
	send,
	sourceKey,
	span,
	targetValue,
	when,
} from "tutuca/view";

// ---- values and evaluating ------------------------------------------------------------
export type Value = number | string | boolean;
/** The names a program has assigned so far, and their values. */
export type Env = { [name: string]: Value };
export type Outcome = { value: string; error?: undefined } | { value?: undefined; error: string };

/** An expression: what every node but Assign and Program is, by what it evaluates to. */
export interface Expr {
	evaluate(env: Readonly<Env>): Step;
	/** The expression at keys below it, null when there's none there. */
	nodeAt(keys: Readonly<Keys>): Hole | Expr | null;
	/** moved, an expression, in place of the one at keys below it. */
	placeAt(keys: Keys, moved: Hole | Expr): Pure;
}
/** A path's keys: field names and indices. */
export type Keys = (string | number)[];
/** Whether keys start with prefix. */
function startsWith(keys: Readonly<Keys>, prefix: Readonly<Keys>): boolean {
	return prefix.length <= keys.length && prefix.every((key, i) => keys[i] === key);
}

function typeOf(v: Value): string {
	return typeof v === "number" ? "number" : typeof v === "string" ? "string" : "boolean";
}
function truthy(v: Value): boolean {
	return v !== false && v !== 0 && v !== "";
}

/** A value as the notation writes it. */
function formatValue(v: Value, notation: string): string {
	if (typeof v === "string") return notation === "forth" ? `s" ${v}"` : (JSON.stringify(v) ?? "");
	if (typeof v === "boolean" && notation === "python") return v ? "True" : "False";
	return String(v);
}

/** A value, or the error that stopped it (error is "" for none). */
export type Step = { value: Value; error: string };
function ok(value: Value): Step {
	return { value, error: "" };
}
function fail(error: string): Step {
	return { value: false, error };
}

function arith(name: string, a: Value, b: Value): Step {
	if (name === "+" && typeof a === "string" && typeof b === "string") return ok(a + b);
	if (typeof a !== "number" || typeof b !== "number")
		return fail(`${name} needs numbers, got ${typeOf(a)} and ${typeOf(b)}`);
	if ((name === "/" || name === "%") && b === 0) return fail("division by zero");
	if (name === "+") return ok(a + b);
	if (name === "-") return ok(a - b);
	if (name === "*") return ok(a * b);
	if (name === "/") return ok(a / b);
	return ok(a % b);
}

function compare(name: string, a: Value, b: Value): Step {
	if (name === "==") return ok(a === b);
	if (name === "!=") return ok(a !== b);
	if (typeOf(a) !== typeOf(b) || typeof a === "boolean")
		return fail(`${name} needs two numbers or two strings, got ${typeOf(a)} and ${typeOf(b)}`);
	if (typeof a === "number" && typeof b === "number") {
		if (name === "<") return ok(a < b);
		if (name === "<=") return ok(a <= b);
		if (name === ">") return ok(a > b);
		return ok(a >= b);
	}
	const x = String(a);
	const y = String(b);
	if (name === "<") return ok(x < y);
	if (name === "<=") return ok(x <= y);
	if (name === ">") return ok(x > y);
	return ok(x >= y);
}

// The built-in functions and how many arguments each takes.
const BUILTIN_NAMES = ["max", "min", "abs", "len", "upper", "str", "concat"];
export type Builtin = "max" | "min" | "abs" | "len" | "upper" | "str" | "concat";
function arityOf(fn: string): number {
	return fn === "abs" || fn === "len" || fn === "upper" || fn === "str" ? 1 : 2;
}
function need(fn: string, type: string, v: Value): string {
	return typeOf(v) === type ? "" : `${fn} needs a ${type}, got ${typeOf(v)}`;
}
/** The first problem of two, "" for none. */
function either(a: string, b: string): string {
	return a !== "" ? a : b;
}
function builtin(fn: string, args: Value[]): Step {
	const a = args[0] ?? false;
	const b = args[1] ?? false;
	if (fn === "str") return ok(typeof a === "string" ? a : formatValue(a, "js"));
	if (fn === "max" || fn === "min") {
		const problem = either(need(fn, "number", a), need(fn, "number", b));
		if (problem !== "") return fail(problem);
		const x = Number(a);
		const y = Number(b);
		return ok(fn === "max" ? Math.max(x, y) : Math.min(x, y));
	}
	if (fn === "abs") {
		const problem = need(fn, "number", a);
		return problem === "" ? ok(Math.abs(Number(a))) : fail(problem);
	}
	const problem = either(need(fn, "string", a), fn === "concat" ? need(fn, "string", b) : "");
	if (problem !== "") return fail(problem);
	const s = String(a);
	if (fn === "len") return ok(s.length);
	if (fn === "upper") return ok(s.toUpperCase());
	return ok(s + String(b));
}

// ---- looks ------------------------------------------------------------------------------
// The notations, with the suffix of their view names.
export type Notation = "lisp" | "python" | "js" | "forth";
function suffixOf(notation: string): string {
	return notation === "lisp"
		? "Lisp"
		: notation === "python"
			? "Python"
			: notation === "js"
				? "Js"
				: "Forth";
}

// Shared looks, so an edit view reads like its view.
const TEXT_NUMBER = "text-info";
const TEXT_BOOL = "text-accent";
const TEXT_STRING = "text-success";
const TEXT_NAME = "text-secondary";
const TEXT_OP = "text-warning";
const TEXT_KEYWORD = "text-primary font-semibold";
const TEXT_PUNCT = "opacity-50";
const TEXT_HOLE = "opacity-40 italic";
// A control that looks like text: no box, sized to its content, a dashed underline.
const INLINE =
	"min-w-[1ch] [field-sizing:content] bg-transparent p-0 font-mono outline-none border-0 border-b border-dashed border-base-content/30 hover:border-base-content/60 focus:border-primary";
const PICK = `${INLINE} cursor-pointer appearance-none`;
const ACTION =
	"cursor-pointer rounded px-0.5 align-super font-mono text-[0.6rem] opacity-30 hover:opacity-100 hover:text-error focus:opacity-100";
const GRIP =
	"cursor-grab rounded px-0.5 align-super font-mono text-[0.6rem] opacity-30 hover:opacity-100 hover:text-primary data-[dragging]:opacity-100 data-[dragging]:text-primary";
const ROW_ACTION =
	"cursor-pointer rounded px-1 font-mono text-xs opacity-0 group-hover:opacity-60 hover:opacity-100 focus:opacity-100";
const INSERT = `${ROW_ACTION} hover:text-primary`;
const REMOVE = `${ROW_ACTION} hover:text-error`;
const ADD = "cursor-pointer rounded px-1 font-mono text-xs opacity-50 hover:opacity-100";
const NUM_TEXT = `${TEXT_NUMBER} ${INLINE}`;
const NUM_TEXT_BAD = `${TEXT_NUMBER} ${INLINE} text-error`;
const NONE: unknown[] = [];

function punct(text: unknown): unknown {
	return span({ class: TEXT_PUNCT }, text);
}
function keyword(text: string): unknown {
	return span({ class: TEXT_KEYWORD }, text);
}
/** A node and, when editing, a handle to drag it into a hole and a button to clear it back to one. */
function node(edit: boolean, children: unknown[]): unknown {
	const tools = edit
		? [
				span(
					{
						class: GRIP,
						draggable: "true",
						"data-dragtype": "node",
						title: "Drag into a hole to move it there (Ctrl: copy it)",
					},
					"⠿",
				),
				button({ class: ACTION, title: "Clear", "on:click": send("clear") }, "✕"),
			]
		: NONE;
	return span({ class: "inline" }, ...children, ...tools);
}

// ---- Hole -------------------------------------------------------------------------------
// The kinds a hole can become: their label in its picker, their color and how each notation
// writes one.
type Kind = {
	kind: string;
	label: string;
	color: string;
	lisp: string;
	python: string;
	js: string;
	forth: string;
};
const KINDS: Kind[] = [
	{
		kind: "Num",
		label: "number",
		color: TEXT_NUMBER,
		lisp: "42",
		python: "42",
		js: "42",
		forth: "42",
	},
	{
		kind: "Bool",
		label: "boolean",
		color: TEXT_BOOL,
		lisp: "true",
		python: "True",
		js: "true",
		forth: "true",
	},
	{
		kind: "Str",
		label: "string",
		color: TEXT_STRING,
		lisp: '"hi"',
		python: '"hi"',
		js: '"hi"',
		forth: 's" hi"',
	},
	{ kind: "Var", label: "variable", color: TEXT_NAME, lisp: "x", python: "x", js: "x", forth: "x" },
	{
		kind: "Arith",
		label: "arithmetic",
		color: TEXT_OP,
		lisp: "(+ a b)",
		python: "a + b",
		js: "a + b",
		forth: "a b +",
	},
	{
		kind: "Compare",
		label: "comparison",
		color: TEXT_OP,
		lisp: "(< a b)",
		python: "a < b",
		js: "a < b",
		forth: "a b <",
	},
	{
		kind: "Logic",
		label: "and / or",
		color: TEXT_OP,
		lisp: "(and a b)",
		python: "a and b",
		js: "a && b",
		forth: "a b and",
	},
	{
		kind: "If",
		label: "if",
		color: TEXT_KEYWORD,
		lisp: "(if c a b)",
		python: "a if c else b",
		js: "c ? a : b",
		forth: "c IF a ELSE b THEN",
	},
	{
		kind: "Call",
		label: "call",
		color: TEXT_NAME,
		lisp: "(f a)",
		python: "f(a)",
		js: "f(a)",
		forth: "a f",
	},
];
function writtenIn(k: Readonly<Kind>, notation: string): string {
	return notation === "lisp"
		? k.lisp
		: notation === "python"
			? k.python
			: notation === "js"
				? k.js
				: k.forth;
}
const HOLE =
	"cursor-pointer rounded border border-dashed border-base-content/40 px-1.5 leading-5 text-base-content/60 hover:border-primary hover:text-primary";
const HOLE_OPEN =
	"cursor-pointer rounded border border-primary bg-primary px-1.5 leading-5 text-primary-content";
const MENU =
	"absolute left-0 top-full z-20 mt-1 grid w-max grid-cols-3 gap-1 whitespace-normal rounded-box border border-base-content/10 bg-base-100 p-2 font-sans shadow-lg";
const CHOICE =
	"flex cursor-pointer flex-col items-start gap-0.5 rounded-field px-2 py-1 text-left hover:bg-base-200 focus:bg-base-200 focus:outline-none";

function holeView(notation: string, edit: boolean): unknown {
	if (!edit) return span({ class: TEXT_HOLE }, "?");
	return span(
		{
			class:
				"relative inline-block rounded data-[draggingover=node]:bg-primary/20 data-[draggingover=node]:ring-2 data-[draggingover=node]:ring-primary",
			"on:drop": send("dropNode", eventProperty("ctrlKey"), eventProperty("metaKey")),
		},
		button(
			{
				class: when(field("open"), HOLE_OPEN, HOLE),
				title: "Pick a node",
				"aria-label": "Pick a node",
				"aria-expanded": when(field("open"), "true", "false"),
				"on:click": send("toggle"),
			},
			"?",
		),
		when(
			field("open"),
			div(
				{ class: MENU, role: "menu", "aria-label": "Node kinds" },
				...KINDS.map((k) =>
					button(
						{
							class: CHOICE,
							role: "menuitem",
							"data-kind": k.kind,
							"on:click": send("fill", k.kind),
						},
						span({ class: "text-xs text-base-content/60" }, k.label),
						span({ class: `font-mono text-sm ${k.color}` }, writtenIn(k, notation)),
					),
				),
			),
			"",
		),
	);
}

export type Hole = {
	open: boolean;
	evaluate(env: Readonly<Env>): Step;
	nodeAt(keys: Readonly<Keys>): Hole | Expr | null;
};
export interface HoleNotifies {
	/** To the editor: the node at from was dropped on the hole at to, copied when copy. */
	placeNode(from: Keys, to: Keys, copy: boolean): void;
}
export const Hole = {
	implements: ["Expr"],
	defaults: { open: false },
	queries: {
		nodeAt(keys: Readonly<Keys>): Hole | Expr | null {
			return null;
		},
		evaluate(env: Readonly<Env>): Step {
			return fail("the program has an empty hole");
		},
	},
	views: {
		main: holeView("lisp", false),
		viewLisp: holeView("lisp", false),
		editLisp: holeView("lisp", true),
		viewPython: holeView("python", false),
		editPython: holeView("python", true),
		viewJs: holeView("js", false),
		editJs: holeView("js", true),
		viewForth: holeView("forth", false),
		editForth: holeView("forth", true),
	},
	on: {
		// A hole's placeNode on its way up to the editor: the nodes it passes leave it alone.
		placeNode: { changes: [], run(next, [from, to, copy]: [Keys, Keys, boolean]) {} },
		// What the editor applies to move a node: it goes at keys below this one.
		placeAt: {
			pure: true,
			changes: [],
			pre(prev, [keys, moved]: [Keys, Hole | Expr]) {
				return keys.length > 0 && prev.nodeAt(keys) !== null;
			},
			run(next, [keys, moved]: [Keys, Hole | Expr]) {
				// Nothing below it is an expression: pre never holds.
			},
		},
		// A node dropped here: the editor, which holds both places, moves it, or copies it on
		// Ctrl. Other drags are ignored.
		dropNode: {
			changes: [],
			run(next, [ctrl, meta]: [unknown, unknown], ctx) {
				const drag = ctx.drag;
				if (drag === null || drag.type !== "node") return;
				ctx.notify("placeNode", [[...drag.path], [...ctx.path], ctrl === true || meta === true]);
			},
		},
		toggle: {
			post(prev, next, []: []) {
				return next.open === !prev.open;
			},
			run(next, []: []) {
				next.open = !this.open;
			},
		},
		// Replaces itself with a new node of kind, its expressions holes.
		fill: {
			swap: true,
			run(
				next,
				[kind]: ["Num" | "Bool" | "Str" | "Var" | "Arith" | "Compare" | "Logic" | "If" | "Call"],
				ctx,
			) {
				if (kind === "Num") return ctx.make("Num", {});
				if (kind === "Bool") return ctx.make("Bool", {});
				if (kind === "Str") return ctx.make("Str", {});
				if (kind === "Var") return ctx.make("Var", {});
				if (kind === "Arith") return ctx.make("Arith", {});
				if (kind === "Compare") return ctx.make("Compare", {});
				if (kind === "Logic") return ctx.make("Logic", {});
				if (kind === "If") return ctx.make("If", {});
				return ctx.make("Call", { fn: "max", args: [ctx.make("Hole", {}), ctx.make("Hole", {})] });
			},
		},
	},
};

// ---- literals and variables ---------------------------------------------------------------
/** What the user typed as a number: NaN when it's blank or doesn't read as one. */
function asNumber(text: string): number {
	return text.trim() === "" ? Number("NaN") : Number(text);
}

function numView(edit: boolean): unknown {
	return edit
		? node(edit, [
				input({
					class: field("textClass"),
					inputmode: "decimal",
					"aria-label": "number",
					value: field("text"),
					"on:input": send("setText", targetValue()),
				}),
			])
		: span({ class: TEXT_NUMBER }, field("value"));
}

// text is what the user typed; value follows it whenever it reads as a number.
export type Num = {
	value: number;
	text: string;
	readonly textClass: string;
	evaluate(env: Readonly<Env>): Step;
	nodeAt(keys: Readonly<Keys>): Hole | Expr | null;
};
export const Num = {
	implements: ["Expr"],
	// What textClass can be.
	meta: { "https://tutuca.dev/meta/classes": { classes: NUM_TEXT_BAD } },
	defaults: { value: 0, text: "0" },
	invariants: {
		valueFollowsText(): boolean {
			const n = asNumber(this.text);
			return !Number.isFinite(n) || n === this.value;
		},
	},
	queries: {
		nodeAt(keys: Readonly<Keys>): Hole | Expr | null {
			return null;
		},
		get textClass(): string {
			return Number.isFinite(asNumber(this.text)) ? NUM_TEXT : NUM_TEXT_BAD;
		},
		evaluate(env: Readonly<Env>): Step {
			return ok(this.value);
		},
	},
	views: {
		main: numView(false),
		viewLisp: numView(false),
		editLisp: numView(true),
		viewPython: numView(false),
		editPython: numView(true),
		viewJs: numView(false),
		editJs: numView(true),
		viewForth: numView(false),
		editForth: numView(true),
	},
	on: {
		// A hole's placeNode on its way up to the editor: the nodes it passes leave it alone.
		placeNode: { changes: [], run(next, [from, to, copy]: [Keys, Keys, boolean]) {} },
		// What the editor applies to move a node: it goes at keys below this one.
		placeAt: {
			pure: true,
			changes: [],
			pre(prev, [keys, moved]: [Keys, Hole | Expr]) {
				return keys.length > 0 && prev.nodeAt(keys) !== null;
			},
			run(next, [keys, moved]: [Keys, Hole | Expr]) {
				// Nothing below it is an expression: pre never holds.
			},
		},
		setText: {
			post(prev, next, [text]: [string]) {
				return next.text === text;
			},
			run(next, [text]: [string]) {
				next.text = text;
				const n = asNumber(text);
				if (Number.isFinite(n)) next.value = n;
			},
		},
		clear: {
			swap: true,
			run(next, []: [], ctx) {
				return ctx.make("Hole", {});
			},
		},
	},
};

function boolView(notation: string, edit: boolean): unknown {
	const text =
		notation === "python"
			? when(field("value"), "True", "False")
			: when(field("value"), "true", "false");
	return edit
		? node(edit, [
				button(
					{
						class: `${TEXT_BOOL} cursor-pointer border-b border-dashed border-base-content/30 hover:border-current`,
						title: "Toggle",
						"aria-label": "boolean",
						"on:click": send("toggle"),
					},
					text,
				),
			])
		: span({ class: TEXT_BOOL }, text);
}

export type Bool = {
	value: boolean;
	evaluate(env: Readonly<Env>): Step;
	nodeAt(keys: Readonly<Keys>): Hole | Expr | null;
};
export const Bool = {
	implements: ["Expr"],
	defaults: { value: false },
	queries: {
		nodeAt(keys: Readonly<Keys>): Hole | Expr | null {
			return null;
		},
		evaluate(env: Readonly<Env>): Step {
			return ok(this.value);
		},
	},
	views: {
		main: boolView("lisp", false),
		viewLisp: boolView("lisp", false),
		editLisp: boolView("lisp", true),
		viewPython: boolView("python", false),
		editPython: boolView("python", true),
		viewJs: boolView("js", false),
		editJs: boolView("js", true),
		viewForth: boolView("forth", false),
		editForth: boolView("forth", true),
	},
	on: {
		// A hole's placeNode on its way up to the editor: the nodes it passes leave it alone.
		placeNode: { changes: [], run(next, [from, to, copy]: [Keys, Keys, boolean]) {} },
		// What the editor applies to move a node: it goes at keys below this one.
		placeAt: {
			pure: true,
			changes: [],
			pre(prev, [keys, moved]: [Keys, Hole | Expr]) {
				return keys.length > 0 && prev.nodeAt(keys) !== null;
			},
			run(next, [keys, moved]: [Keys, Hole | Expr]) {
				// Nothing below it is an expression: pre never holds.
			},
		},
		toggle: {
			post(prev, next, []: []) {
				return next.value === !prev.value;
			},
			run(next, []: []) {
				next.value = !this.value;
			},
		},
		clear: {
			swap: true,
			run(next, []: [], ctx) {
				return ctx.make("Hole", {});
			},
		},
	},
};

function strView(notation: string, edit: boolean): unknown {
	const open = notation === "forth" ? 's" ' : '"';
	if (!edit) {
		return notation === "forth"
			? span({ class: TEXT_STRING }, open, field("value"), '"')
			: span({ class: TEXT_STRING }, field("quoted"));
	}
	return node(edit, [
		span(
			{ class: TEXT_STRING },
			open,
			input({
				class: INLINE,
				"aria-label": "string",
				value: field("value"),
				"on:input": send("setValue", targetValue()),
			}),
			'"',
		),
	]);
}

export type Str = {
	value: string;
	readonly quoted: string;
	evaluate(env: Readonly<Env>): Step;
	nodeAt(keys: Readonly<Keys>): Hole | Expr | null;
};
export const Str = {
	implements: ["Expr"],
	defaults: { value: "" },
	queries: {
		nodeAt(keys: Readonly<Keys>): Hole | Expr | null {
			return null;
		},
		// JSON's escapes are close enough to Lisp's, Python's and JavaScript's.
		get quoted(): string {
			return JSON.stringify(this.value) ?? "";
		},
		evaluate(env: Readonly<Env>): Step {
			return ok(this.value);
		},
	},
	views: {
		main: strView("lisp", false),
		viewLisp: strView("lisp", false),
		editLisp: strView("lisp", true),
		viewPython: strView("python", false),
		editPython: strView("python", true),
		viewJs: strView("js", false),
		editJs: strView("js", true),
		viewForth: strView("forth", false),
		editForth: strView("forth", true),
	},
	on: {
		// A hole's placeNode on its way up to the editor: the nodes it passes leave it alone.
		placeNode: { changes: [], run(next, [from, to, copy]: [Keys, Keys, boolean]) {} },
		// What the editor applies to move a node: it goes at keys below this one.
		placeAt: {
			pure: true,
			changes: [],
			pre(prev, [keys, moved]: [Keys, Hole | Expr]) {
				return keys.length > 0 && prev.nodeAt(keys) !== null;
			},
			run(next, [keys, moved]: [Keys, Hole | Expr]) {
				// Nothing below it is an expression: pre never holds.
			},
		},
		setValue: {
			post(prev, next, [value]: [string]) {
				return next.value === value;
			},
			run(next, [value]: [string]) {
				next.value = value;
			},
		},
		clear: {
			swap: true,
			run(next, []: [], ctx) {
				return ctx.make("Hole", {});
			},
		},
	},
};

function nameInput(label: string): unknown {
	return input({
		class: `${TEXT_NAME} ${INLINE}`,
		"aria-label": label,
		value: field("name"),
		"on:input": send("setName", targetValue()),
	});
}

function varView(edit: boolean): unknown {
	return edit ? node(edit, [nameInput("variable")]) : span({ class: TEXT_NAME }, field("name"));
}

export type Var = {
	name: string;
	evaluate(env: Readonly<Env>): Step;
	nodeAt(keys: Readonly<Keys>): Hole | Expr | null;
};
export const Var = {
	implements: ["Expr"],
	defaults: { name: "x" },
	queries: {
		nodeAt(keys: Readonly<Keys>): Hole | Expr | null {
			return null;
		},
		evaluate(env: Readonly<Env>): Step {
			const v = env[this.name];
			return v === undefined ? fail(`${this.name} is not defined`) : ok(v);
		},
	},
	views: {
		main: varView(false),
		viewLisp: varView(false),
		editLisp: varView(true),
		viewPython: varView(false),
		editPython: varView(true),
		viewJs: varView(false),
		editJs: varView(true),
		viewForth: varView(false),
		editForth: varView(true),
	},
	on: {
		// A hole's placeNode on its way up to the editor: the nodes it passes leave it alone.
		placeNode: { changes: [], run(next, [from, to, copy]: [Keys, Keys, boolean]) {} },
		// What the editor applies to move a node: it goes at keys below this one.
		placeAt: {
			pure: true,
			changes: [],
			pre(prev, [keys, moved]: [Keys, Hole | Expr]) {
				return keys.length > 0 && prev.nodeAt(keys) !== null;
			},
			run(next, [keys, moved]: [Keys, Hole | Expr]) {
				// Nothing below it is an expression: pre never holds.
			},
		},
		setName: {
			post(prev, next, [name]: [string]) {
				return next.name === name;
			},
			run(next, [name]: [string]) {
				next.name = name;
			},
		},
		clear: {
			swap: true,
			run(next, []: [], ctx) {
				return ctx.make("Hole", {});
			},
		},
	},
};

// ---- binary nodes -----------------------------------------------------------------------
// The operators of a kind of binary node, as each notation spells them.
type Spelled = { op: string; lisp: string; python: string; js: string; forth: string };
const ARITH_OPS: Spelled[] = [
	{ op: "+", lisp: "+", python: "+", js: "+", forth: "+" },
	{ op: "-", lisp: "-", python: "-", js: "-", forth: "-" },
	{ op: "*", lisp: "*", python: "*", js: "*", forth: "*" },
	{ op: "/", lisp: "/", python: "/", js: "/", forth: "/" },
	{ op: "%", lisp: "mod", python: "%", js: "%", forth: "mod" },
];
const COMPARE_OPS: Spelled[] = [
	{ op: "<", lisp: "<", python: "<", js: "<", forth: "<" },
	{ op: "<=", lisp: "<=", python: "<=", js: "<=", forth: "<=" },
	{ op: ">", lisp: ">", python: ">", js: ">", forth: ">" },
	{ op: ">=", lisp: ">=", python: ">=", js: ">=", forth: ">=" },
	{ op: "==", lisp: "=", python: "==", js: "===", forth: "=" },
	{ op: "!=", lisp: "not=", python: "!=", js: "!==", forth: "<>" },
];
const LOGIC_OPS: Spelled[] = [
	{ op: "and", lisp: "and", python: "and", js: "&&", forth: "and" },
	{ op: "or", lisp: "or", python: "or", js: "||", forth: "or" },
];
function spelledIn(ops: readonly Spelled[], name: string, notation: string): string {
	const s = ops.find((o) => o.op === name);
	if (s === undefined) return name;
	return notation === "lisp"
		? s.lisp
		: notation === "python"
			? s.python
			: notation === "js"
				? s.js
				: s.forth;
}

// Infix notations wrap the node in parentheses, so precedence never needs the parent.
function binaryView(ops: readonly Spelled[], notation: string, edit: boolean): unknown {
	const shown = edit
		? select(
				{
					class: `${PICK} ${TEXT_OP}`,
					"aria-label": "operator",
					value: field("op"),
					"on:change": send("setOp", targetValue()),
				},
				...ops.map((o) => option({ value: o.op }, spelledIn(ops, o.op, notation))),
			)
		: span({ class: TEXT_OP }, field(`${notation}Op`));
	const left = render(field("left"));
	const right = render(field("right"));
	if (notation === "lisp")
		return node(edit, [punct("("), shown, " ", left, " ", right, punct(")")]);
	if (notation === "forth") return node(edit, [left, " ", right, " ", shown]);
	return node(edit, [punct("("), left, " ", shown, " ", right, punct(")")]);
}

export type Arith = {
	op: "+" | "-" | "*" | "/" | "%";
	left: Hole | Expr;
	right: Hole | Expr;
	readonly lispOp: string;
	readonly pythonOp: string;
	readonly jsOp: string;
	readonly forthOp: string;
	evaluate(env: Readonly<Env>): Step;
	nodeAt(keys: Readonly<Keys>): Hole | Expr | null;
};
export const Arith = {
	implements: ["Expr"],
	defaults: { op: "+" },
	queries: {
		nodeAt(keys: Readonly<Keys>): Hole | Expr | null {
			const k = keys[0];
			const child = k === "left" ? this.left : k === "right" ? this.right : null;
			if (child === null) return null;
			return keys.length === 1 ? child : child.nodeAt(keys.slice(1));
		},
		get lispOp(): string {
			return spelledIn(ARITH_OPS, this.op, "lisp");
		},
		get pythonOp(): string {
			return spelledIn(ARITH_OPS, this.op, "python");
		},
		get jsOp(): string {
			return spelledIn(ARITH_OPS, this.op, "js");
		},
		get forthOp(): string {
			return spelledIn(ARITH_OPS, this.op, "forth");
		},
		evaluate(env: Readonly<Env>): Step {
			const a = this.left.evaluate(env);
			if (a.error !== "") return a;
			const b = this.right.evaluate(env);
			return b.error !== "" ? b : arith(this.op, a.value, b.value);
		},
	},
	views: {
		main: binaryView(ARITH_OPS, "lisp", false),
		viewLisp: binaryView(ARITH_OPS, "lisp", false),
		editLisp: binaryView(ARITH_OPS, "lisp", true),
		viewPython: binaryView(ARITH_OPS, "python", false),
		editPython: binaryView(ARITH_OPS, "python", true),
		viewJs: binaryView(ARITH_OPS, "js", false),
		editJs: binaryView(ARITH_OPS, "js", true),
		viewForth: binaryView(ARITH_OPS, "forth", false),
		editForth: binaryView(ARITH_OPS, "forth", true),
	},
	on: {
		// A hole's placeNode on its way up to the editor: the nodes it passes leave it alone.
		placeNode: { changes: [], run(next, [from, to, copy]: [Keys, Keys, boolean]) {} },
		// What the editor applies to move a node: it goes at keys below this one.
		placeAt: {
			pure: true,
			changes: [],
			pre(prev, [keys, moved]: [Keys, Hole | Expr]) {
				return keys.length > 0 && prev.nodeAt(keys) !== null;
			},
			run(next, [keys, moved]: [Keys, Hole | Expr]) {
				if (keys[0] === "left")
					next.left =
						keys.length === 1 ? moved : tutuca.apply(this.left, "placeAt", keys.slice(1), moved);
				else if (keys[0] === "right")
					next.right =
						keys.length === 1 ? moved : tutuca.apply(this.right, "placeAt", keys.slice(1), moved);
			},
		},
		setOp: {
			post(prev, next, [o]: ["+" | "-" | "*" | "/" | "%"]) {
				return next.op === o;
			},
			run(next, [o]: ["+" | "-" | "*" | "/" | "%"]) {
				next.op = o;
			},
		},
		clear: {
			swap: true,
			run(next, []: [], ctx) {
				return ctx.make("Hole", {});
			},
		},
	},
};

export type Compare = {
	op: "<" | "<=" | ">" | ">=" | "==" | "!=";
	left: Hole | Expr;
	right: Hole | Expr;
	readonly lispOp: string;
	readonly pythonOp: string;
	readonly jsOp: string;
	readonly forthOp: string;
	evaluate(env: Readonly<Env>): Step;
	nodeAt(keys: Readonly<Keys>): Hole | Expr | null;
};
export const Compare = {
	implements: ["Expr"],
	defaults: { op: "<" },
	queries: {
		nodeAt(keys: Readonly<Keys>): Hole | Expr | null {
			const k = keys[0];
			const child = k === "left" ? this.left : k === "right" ? this.right : null;
			if (child === null) return null;
			return keys.length === 1 ? child : child.nodeAt(keys.slice(1));
		},
		get lispOp(): string {
			return spelledIn(COMPARE_OPS, this.op, "lisp");
		},
		get pythonOp(): string {
			return spelledIn(COMPARE_OPS, this.op, "python");
		},
		get jsOp(): string {
			return spelledIn(COMPARE_OPS, this.op, "js");
		},
		get forthOp(): string {
			return spelledIn(COMPARE_OPS, this.op, "forth");
		},
		evaluate(env: Readonly<Env>): Step {
			const a = this.left.evaluate(env);
			if (a.error !== "") return a;
			const b = this.right.evaluate(env);
			return b.error !== "" ? b : compare(this.op, a.value, b.value);
		},
	},
	views: {
		main: binaryView(COMPARE_OPS, "lisp", false),
		viewLisp: binaryView(COMPARE_OPS, "lisp", false),
		editLisp: binaryView(COMPARE_OPS, "lisp", true),
		viewPython: binaryView(COMPARE_OPS, "python", false),
		editPython: binaryView(COMPARE_OPS, "python", true),
		viewJs: binaryView(COMPARE_OPS, "js", false),
		editJs: binaryView(COMPARE_OPS, "js", true),
		viewForth: binaryView(COMPARE_OPS, "forth", false),
		editForth: binaryView(COMPARE_OPS, "forth", true),
	},
	on: {
		// A hole's placeNode on its way up to the editor: the nodes it passes leave it alone.
		placeNode: { changes: [], run(next, [from, to, copy]: [Keys, Keys, boolean]) {} },
		// What the editor applies to move a node: it goes at keys below this one.
		placeAt: {
			pure: true,
			changes: [],
			pre(prev, [keys, moved]: [Keys, Hole | Expr]) {
				return keys.length > 0 && prev.nodeAt(keys) !== null;
			},
			run(next, [keys, moved]: [Keys, Hole | Expr]) {
				if (keys[0] === "left")
					next.left =
						keys.length === 1 ? moved : tutuca.apply(this.left, "placeAt", keys.slice(1), moved);
				else if (keys[0] === "right")
					next.right =
						keys.length === 1 ? moved : tutuca.apply(this.right, "placeAt", keys.slice(1), moved);
			},
		},
		setOp: {
			post(prev, next, [o]: ["<" | "<=" | ">" | ">=" | "==" | "!="]) {
				return next.op === o;
			},
			run(next, [o]: ["<" | "<=" | ">" | ">=" | "==" | "!="]) {
				next.op = o;
			},
		},
		clear: {
			swap: true,
			run(next, []: [], ctx) {
				return ctx.make("Hole", {});
			},
		},
	},
};

// and and or short-circuit and give back one of their operands, as in Python.
export type Logic = {
	op: "and" | "or";
	left: Hole | Expr;
	right: Hole | Expr;
	readonly lispOp: string;
	readonly pythonOp: string;
	readonly jsOp: string;
	readonly forthOp: string;
	evaluate(env: Readonly<Env>): Step;
	nodeAt(keys: Readonly<Keys>): Hole | Expr | null;
};
export const Logic = {
	implements: ["Expr"],
	defaults: { op: "and" },
	queries: {
		nodeAt(keys: Readonly<Keys>): Hole | Expr | null {
			const k = keys[0];
			const child = k === "left" ? this.left : k === "right" ? this.right : null;
			if (child === null) return null;
			return keys.length === 1 ? child : child.nodeAt(keys.slice(1));
		},
		get lispOp(): string {
			return spelledIn(LOGIC_OPS, this.op, "lisp");
		},
		get pythonOp(): string {
			return spelledIn(LOGIC_OPS, this.op, "python");
		},
		get jsOp(): string {
			return spelledIn(LOGIC_OPS, this.op, "js");
		},
		get forthOp(): string {
			return spelledIn(LOGIC_OPS, this.op, "forth");
		},
		// and and or short-circuit and give back one of their operands, as in Python.
		evaluate(env: Readonly<Env>): Step {
			const a = this.left.evaluate(env);
			if (a.error !== "") return a;
			if (this.op === "and") return truthy(a.value) ? this.right.evaluate(env) : a;
			return truthy(a.value) ? a : this.right.evaluate(env);
		},
	},
	views: {
		main: binaryView(LOGIC_OPS, "lisp", false),
		viewLisp: binaryView(LOGIC_OPS, "lisp", false),
		editLisp: binaryView(LOGIC_OPS, "lisp", true),
		viewPython: binaryView(LOGIC_OPS, "python", false),
		editPython: binaryView(LOGIC_OPS, "python", true),
		viewJs: binaryView(LOGIC_OPS, "js", false),
		editJs: binaryView(LOGIC_OPS, "js", true),
		viewForth: binaryView(LOGIC_OPS, "forth", false),
		editForth: binaryView(LOGIC_OPS, "forth", true),
	},
	on: {
		// A hole's placeNode on its way up to the editor: the nodes it passes leave it alone.
		placeNode: { changes: [], run(next, [from, to, copy]: [Keys, Keys, boolean]) {} },
		// What the editor applies to move a node: it goes at keys below this one.
		placeAt: {
			pure: true,
			changes: [],
			pre(prev, [keys, moved]: [Keys, Hole | Expr]) {
				return keys.length > 0 && prev.nodeAt(keys) !== null;
			},
			run(next, [keys, moved]: [Keys, Hole | Expr]) {
				if (keys[0] === "left")
					next.left =
						keys.length === 1 ? moved : tutuca.apply(this.left, "placeAt", keys.slice(1), moved);
				else if (keys[0] === "right")
					next.right =
						keys.length === 1 ? moved : tutuca.apply(this.right, "placeAt", keys.slice(1), moved);
			},
		},
		setOp: {
			post(prev, next, [o]: ["and" | "or"]) {
				return next.op === o;
			},
			run(next, [o]: ["and" | "or"]) {
				next.op = o;
			},
		},
		clear: {
			swap: true,
			run(next, []: [], ctx) {
				return ctx.make("Hole", {});
			},
		},
	},
};

// ---- if and calls -----------------------------------------------------------------------
function ifView(notation: string, edit: boolean): unknown {
	const cond = render(field("cond"));
	const yes = render(field("ifTrue"));
	const no = render(field("ifFalse"));
	if (notation === "lisp")
		return node(edit, [punct("("), keyword("if"), " ", cond, " ", yes, " ", no, punct(")")]);
	if (notation === "python")
		return node(edit, [
			punct("("),
			yes,
			" ",
			keyword("if"),
			" ",
			cond,
			" ",
			keyword("else"),
			" ",
			no,
			punct(")"),
		]);
	if (notation === "js")
		return node(edit, [
			punct("("),
			cond,
			" ",
			keyword("?"),
			" ",
			yes,
			" ",
			keyword(":"),
			" ",
			no,
			punct(")"),
		]);
	return node(edit, [
		cond,
		" ",
		keyword("IF"),
		" ",
		yes,
		" ",
		keyword("ELSE"),
		" ",
		no,
		" ",
		keyword("THEN"),
	]);
}

export type If = {
	cond: Hole | Expr;
	ifTrue: Hole | Expr;
	ifFalse: Hole | Expr;
	evaluate(env: Readonly<Env>): Step;
	nodeAt(keys: Readonly<Keys>): Hole | Expr | null;
};
export const If = {
	implements: ["Expr"],
	queries: {
		nodeAt(keys: Readonly<Keys>): Hole | Expr | null {
			const k = keys[0];
			const child =
				k === "cond"
					? this.cond
					: k === "ifTrue"
						? this.ifTrue
						: k === "ifFalse"
							? this.ifFalse
							: null;
			if (child === null) return null;
			return keys.length === 1 ? child : child.nodeAt(keys.slice(1));
		},
		evaluate(env: Readonly<Env>): Step {
			const cond = this.cond.evaluate(env);
			if (cond.error !== "") return cond;
			return truthy(cond.value) ? this.ifTrue.evaluate(env) : this.ifFalse.evaluate(env);
		},
	},
	views: {
		main: ifView("lisp", false),
		viewLisp: ifView("lisp", false),
		editLisp: ifView("lisp", true),
		viewPython: ifView("python", false),
		editPython: ifView("python", true),
		viewJs: ifView("js", false),
		editJs: ifView("js", true),
		viewForth: ifView("forth", false),
		editForth: ifView("forth", true),
	},
	on: {
		// A hole's placeNode on its way up to the editor: the nodes it passes leave it alone.
		placeNode: { changes: [], run(next, [from, to, copy]: [Keys, Keys, boolean]) {} },
		// What the editor applies to move a node: it goes at keys below this one.
		placeAt: {
			pure: true,
			changes: [],
			pre(prev, [keys, moved]: [Keys, Hole | Expr]) {
				return keys.length > 0 && prev.nodeAt(keys) !== null;
			},
			run(next, [keys, moved]: [Keys, Hole | Expr]) {
				if (keys[0] === "cond")
					next.cond =
						keys.length === 1 ? moved : tutuca.apply(this.cond, "placeAt", keys.slice(1), moved);
				else if (keys[0] === "ifTrue")
					next.ifTrue =
						keys.length === 1 ? moved : tutuca.apply(this.ifTrue, "placeAt", keys.slice(1), moved);
				else if (keys[0] === "ifFalse")
					next.ifFalse =
						keys.length === 1 ? moved : tutuca.apply(this.ifFalse, "placeAt", keys.slice(1), moved);
			},
		},
		clear: {
			swap: true,
			run(next, []: [], ctx) {
				return ctx.make("Hole", {});
			},
		},
	},
};

function callView(notation: string, edit: boolean): unknown {
	const fn = edit
		? select(
				{
					class: `${PICK} ${TEXT_NAME}`,
					"aria-label": "function",
					value: field("fn"),
					"on:change": send("setFn", targetValue()),
				},
				...BUILTIN_NAMES.map((name) => option({ value: name }, name)),
			)
		: span({ class: TEXT_NAME }, field("fn"));
	if (notation === "lisp")
		return node(edit, [punct("("), fn, each(field("args"), span(" ", renderIt())), punct(")")]);
	if (notation === "forth") return node(edit, [each(field("args"), span(renderIt(), " ")), fn]);
	return node(edit, [
		fn,
		punct("("),
		each(field("args"), span(renderIt(), punct(lookupBind("comma"))), "args"),
		punct(")"),
	]);
}

export type Call = {
	fn: Builtin;
	args: (Hole | Expr)[];
	evaluate(env: Readonly<Env>): Step;
	nodeAt(keys: Readonly<Keys>): Hole | Expr | null;
};
export const Call = {
	implements: ["Expr"],
	defaults: { fn: "max", args: [] },
	queries: {
		nodeAt(keys: Readonly<Keys>): Hole | Expr | null {
			const i = keys[1];
			const arg = keys[0] === "args" && typeof i === "number" ? this.args[i] : undefined;
			if (arg === undefined) return null;
			return keys.length === 2 ? arg : arg.nodeAt(keys.slice(2));
		},
		evaluate(env: Readonly<Env>): Step {
			const fn: string = this.fn;
			const arity = arityOf(fn);
			if (this.args.length !== arity)
				return fail(`${fn} takes ${arity} arguments, got ${this.args.length}`);
			const values: Value[] = [];
			for (const arg of this.args) {
				const r = arg.evaluate(env);
				if (r.error !== "") return r;
				values.push(r.value);
			}
			return builtin(fn, values);
		},
	},
	// Loop state for commas: an argument is last when no other follows it.
	loops: {
		args: {
			prepare(items: (Hole | Expr)[]): number {
				return items.length - 1;
			},
			enrich(key: number, value: Hole | Expr, last: number) {
				return { comma: key === last ? "" : ", " };
			},
		},
	},
	views: {
		main: callView("lisp", false),
		viewLisp: callView("lisp", false),
		editLisp: callView("lisp", true),
		viewPython: callView("python", false),
		editPython: callView("python", true),
		viewJs: callView("js", false),
		editJs: callView("js", true),
		viewForth: callView("forth", false),
		editForth: callView("forth", true),
	},
	on: {
		// A hole's placeNode on its way up to the editor: the nodes it passes leave it alone.
		placeNode: { changes: [], run(next, [from, to, copy]: [Keys, Keys, boolean]) {} },
		// What the editor applies to move a node: it goes at keys below this one.
		placeAt: {
			pure: true,
			changes: [],
			pre(prev, [keys, moved]: [Keys, Hole | Expr]) {
				return keys.length > 0 && prev.nodeAt(keys) !== null;
			},
			run(next, [keys, moved]: [Keys, Hole | Expr]) {
				const i = keys[1];
				const arg = typeof i === "number" ? this.args[i] : undefined;
				if (keys[0] !== "args" || typeof i !== "number" || arg === undefined) return;
				next.args[i] =
					keys.length === 2 ? moved : tutuca.apply(arg, "placeAt", keys.slice(2), moved);
			},
		},
		// Keeps the arguments that fit the new function and fills the rest with holes.
		setFn: {
			post(prev, next, [fn]: [Builtin]) {
				return next.fn === fn && next.args.length === arityOf(fn);
			},
			run(next, [fn]: [Builtin], ctx) {
				const arity = arityOf(fn);
				next.fn = fn;
				next.args.splice(arity, next.args.length);
				for (const _ of range(next.args.length, arity)) next.args.push(ctx.make("Hole", {}));
			},
		},
		clear: {
			swap: true,
			run(next, []: [], ctx) {
				return ctx.make("Hole", {});
			},
		},
	},
};

// ---- statements and the program ---------------------------------------------------------
function assignView(notation: string, edit: boolean): unknown {
	const name = edit ? nameInput("name") : span({ class: TEXT_NAME }, field("name"));
	const value = render(field("value"));
	if (notation === "lisp")
		return span(punct("("), keyword("define"), " ", name, " ", value, punct(")"));
	if (notation === "python") return span(name, " ", punct("="), " ", value);
	if (notation === "js")
		return span(keyword("let"), " ", name, " ", punct("="), " ", value, punct(";"));
	return span(value, " ", keyword("VALUE"), " ", name);
}

export type Assign = {
	name: string;
	value: Hole | Expr;
	execute(env: Readonly<Env>): Step;
	nodeAt(keys: Readonly<Keys>): Hole | Expr | null;
};
export const Assign = {
	defaults: { name: "x" },
	queries: {
		nodeAt(keys: Readonly<Keys>): Hole | Expr | null {
			const k = keys[0];
			const child = k === "value" ? this.value : null;
			if (child === null) return null;
			return keys.length === 1 ? child : child.nodeAt(keys.slice(1));
		},
		/** The value its name gets (index.js sets it in env). */
		execute(env: Readonly<Env>): Step {
			return this.value.evaluate(env);
		},
	},
	views: {
		main: assignView("lisp", false),
		viewLisp: assignView("lisp", false),
		editLisp: assignView("lisp", true),
		viewPython: assignView("python", false),
		editPython: assignView("python", true),
		viewJs: assignView("js", false),
		editJs: assignView("js", true),
		viewForth: assignView("forth", false),
		editForth: assignView("forth", true),
	},
	on: {
		// A hole's placeNode on its way up to the editor: the nodes it passes leave it alone.
		placeNode: { changes: [], run(next, [from, to, copy]: [Keys, Keys, boolean]) {} },
		// What the editor applies to move a node: it goes at keys below this one.
		placeAt: {
			pure: true,
			changes: [],
			pre(prev, [keys, moved]: [Keys, Hole | Expr]) {
				return keys.length > 0 && prev.nodeAt(keys) !== null;
			},
			run(next, [keys, moved]: [Keys, Hole | Expr]) {
				if (keys[0] === "value")
					next.value =
						keys.length === 1 ? moved : tutuca.apply(this.value, "placeAt", keys.slice(1), moved);
			},
		},
		setName: {
			post(prev, next, [name]: [string]) {
				return next.name === name;
			},
			run(next, [name]: [string]) {
				next.name = name;
			},
		},
	},
};

/** A name no statement uses yet: v1, v2 and so on, from one past how many there are. */
function freshName(statements: readonly Assign[]): string {
	const used = statements.map((s) => s.name);
	const n = range(statements.length + 1, 2 * statements.length + 2).find(
		(i) => !used.includes(`v${i}`),
	);
	return `v${n ?? statements.length + 1}`;
}

function programView(notation: string, edit: boolean): unknown {
	const row = edit
		? div(
				{
					class:
						"group rounded data-[draggingover=statement]:bg-primary/10 data-[draggingover=statement]:ring-1 data-[draggingover=statement]:ring-primary",
					"on:drop": send("moveStatement", dragKey(), sourceKey(), dropHalf()),
				},
				span(
					{
						class: `${ROW_ACTION} cursor-grab`,
						draggable: "true",
						"data-dragtype": "statement",
						title: "Drag to move this statement",
					},
					"⠿",
				),
				" ",
				renderIt(),
				" ",
				button(
					{
						class: INSERT,
						title: "Add a statement after (Ctrl+click: before)",
						"on:click": send(
							"insertAt",
							sourceKey(),
							eventProperty("ctrlKey"),
							eventProperty("metaKey"),
						),
					},
					"+",
				),
				button(
					{ class: REMOVE, title: "Remove statement", "on:click": send("removeAt", sourceKey()) },
					"✕",
				),
			)
		: div(renderIt());
	const result =
		notation === "forth" ? [render(field("result")), " ", keyword(".")] : [render(field("result"))];
	const add = edit ? [div(button({ class: ADD, "on:click": send("add") }, "+ statement"))] : NONE;
	return div(each(field("statements"), row), ...add, div({ class: "mt-2" }, ...result));
}

export type Program = {
	statements: Assign[];
	result: Hole | Expr;
	readonly executed: Step;
	nodeAt(keys: Readonly<Keys>): Hole | Expr | null;
};
export const Program = {
	defaults: { statements: [] },
	queries: {
		nodeAt(keys: Readonly<Keys>): Hole | Expr | null {
			if (keys[0] === "result")
				return keys.length === 1 ? this.result : this.result.nodeAt(keys.slice(1));
			const i = keys[1];
			const statement =
				keys[0] === "statements" && typeof i === "number" ? this.statements[i] : undefined;
			return statement === undefined || keys.length === 2 ? null : statement.nodeAt(keys.slice(2));
		},
		// The value of the result once every statement ran, in order (index.js: execute()).
		get executed(): Step {
			const env: Env = {};
			for (const statement of this.statements) {
				const r = statement.execute(env);
				if (r.error !== "") return r;
				env[statement.name] = r.value;
			}
			return this.result.evaluate(env);
		},
	},
	views: {
		main: programView("lisp", false),
		viewLisp: programView("lisp", false),
		editLisp: programView("lisp", true),
		viewPython: programView("python", false),
		editPython: programView("python", true),
		viewJs: programView("js", false),
		editJs: programView("js", true),
		viewForth: programView("forth", false),
		editForth: programView("forth", true),
	},
	on: {
		// A hole's placeNode on its way up to the editor: the nodes it passes leave it alone.
		placeNode: { changes: [], run(next, [from, to, copy]: [Keys, Keys, boolean]) {} },
		// What the editor applies to move a node: it goes at keys below this one.
		placeAt: {
			pure: true,
			changes: [],
			pre(prev, [keys, moved]: [Keys, Hole | Expr]) {
				return keys.length > 0 && prev.nodeAt(keys) !== null;
			},
			run(next, [keys, moved]: [Keys, Hole | Expr]) {
				if (keys[0] === "result") {
					next.result =
						keys.length === 1 ? moved : tutuca.apply(this.result, "placeAt", keys.slice(1), moved);
					return;
				}
				const i = keys[1];
				const statement = typeof i === "number" ? this.statements[i] : undefined;
				if (keys[0] === "statements" && typeof i === "number" && statement !== undefined)
					next.statements[i] = tutuca.apply(statement, "placeAt", keys.slice(2), moved);
			},
		},
		add: {
			post(prev, next, []: []) {
				return next.statements.length === prev.statements.length + 1;
			},
			run(next, []: [], ctx) {
				next.statements.push(ctx.make("Assign", { name: freshName(this.statements) }));
			},
		},
		// Adds a statement after the one at key, or before it on Ctrl+click.
		insertAt: {
			constraints: { key: { keyOf: "statements" } },
			post(prev, next, [key, ctrl, meta]: [number, unknown, unknown]) {
				return next.statements.length === prev.statements.length + 1;
			},
			run(next, [key, ctrl, meta]: [number, unknown, unknown], ctx) {
				const before = ctrl === true || meta === true;
				next.statements.splice(
					before ? key : key + 1,
					0,
					ctx.make("Assign", { name: freshName(this.statements) }),
				);
			},
		},
		// A statement dragged onto the one at onto: it goes above it, or below when dropped on
		// its lower half. Drags of anything else, or from another program, are ignored.
		moveStatement: {
			constraints: { from: { keyOf: "statements" }, onto: { keyOf: "statements" } },
			post(prev, next, [from, onto, half]: [number | null, number, "before" | "after"]) {
				return next.statements.length === prev.statements.length;
			},
			run(next, [from, onto, half]: [number | null, number, "before" | "after"], ctx) {
				if (from === null || from === onto) return;
				// Only this program's own statements: the drag started in it.
				const drag = ctx.drag;
				if (drag === null || drag.type !== "statement") return;
				if (drag.path.length !== ctx.path.length || !startsWith(drag.path, ctx.path)) return;
				const at = half === "after" ? onto + 1 : onto;
				const to = from < at ? at - 1 : at;
				const moved = next.statements.splice(from, 1);
				next.statements.splice(to, 0, ...moved);
			},
		},
		removeAt: {
			constraints: { key: { keyOf: "statements" } },
			post(prev, next, [key]: [number]) {
				return next.statements.length === prev.statements.length - 1;
			},
			run(next, [key]: [number]) {
				next.statements.splice(key, 1);
			},
		},
	},
};

// ---- the editor -------------------------------------------------------------------------
function modeButton(value: string, text: string, on: string): unknown {
	return button(
		{
			type: "button",
			class: when(field(on), "btn btn-xs join-item btn-primary", "btn btn-xs join-item"),
			"aria-pressed": field(on),
			"on:click": send("setMode", value),
			"data-mode": value,
		},
		text,
	);
}
function notationButton(value: string, text: string, on: string): unknown {
	return button(
		{
			type: "button",
			class: when(field(on), "btn btn-xs join-item btn-primary", "btn btn-xs join-item"),
			"aria-pressed": field(on),
			"on:click": send("setNotation", value),
			"data-notation": value,
		},
		text,
	);
}

// The root: picks a mode and a notation and pushes both, as one view name, over the program.
// Both are local, so each session views or edits the shared program in its own way.
export type Editor = {
	mode: "view" | "edit";
	notation: Notation;
	program: Program;
	readonly viewName: string;
	readonly outcome: Outcome;
	readonly output: string;
	readonly isError: boolean;
	readonly isEdit: boolean;
	readonly isView: boolean;
	readonly isLisp: boolean;
	readonly isPython: boolean;
	readonly isJs: boolean;
	readonly isForth: boolean;
	nodeAt(keys: Readonly<Keys>): Hole | Expr | null;
};
export const Editor = {
	defaults: { mode: "view", notation: "lisp" },
	sync: { mode: "local", notation: "local" },
	queries: {
		// The expression at keys below it (the keys start with "program").
		nodeAt(keys: Readonly<Keys>): Hole | Expr | null {
			return keys[0] === "program" ? this.program.nodeAt(keys.slice(1)) : null;
		},
		get viewName(): string {
			return `${this.mode}${suffixOf(this.notation)}`;
		},
		// The program's value, or the error that stopped it.
		get outcome(): Outcome {
			const r = this.program.executed;
			return r.error === "" ? { value: formatValue(r.value, this.notation) } : { error: r.error };
		},
		get output(): string {
			const o = this.outcome;
			return o.value !== undefined ? o.value : `Error: ${o.error ?? ""}`;
		},
		get isError(): boolean {
			return this.outcome.error !== undefined;
		},
		get isEdit(): boolean {
			return this.mode === "edit";
		},
		get isView(): boolean {
			return this.mode === "view";
		},
		get isLisp(): boolean {
			return this.notation === "lisp";
		},
		get isPython(): boolean {
			return this.notation === "python";
		},
		get isJs(): boolean {
			return this.notation === "js";
		},
		get isForth(): boolean {
			return this.notation === "forth";
		},
	},
	view: div(
		{ class: "flex flex-col gap-3" },
		div(
			{ class: "flex flex-wrap items-center gap-2" },
			div(
				{ class: "join", role: "group", "aria-label": "Mode" },
				modeButton("view", "View", "isView"),
				modeButton("edit", "Edit", "isEdit"),
			),
			div(
				{ class: "join", role: "group", "aria-label": "Notation" },
				notationButton("lisp", "Lisp", "isLisp"),
				notationButton("python", "Python", "isPython"),
				notationButton("js", "JavaScript", "isJs"),
				notationButton("forth", "Forth", "isForth"),
			),
		),
		pre(
			{
				class:
					"whitespace-pre-wrap break-words rounded bg-base-200 p-4 font-mono text-sm leading-7",
			},
			pushView(field("viewName"), render(field("program"))),
		),
		div(
			{
				class: when(field("isError"), "font-mono text-sm text-error", "font-mono text-sm"),
				"aria-label": "Result",
			},
			"⇒ ",
			field("output"),
		),
	),
	on: {
		// From a hole: the node at from, keys from the root, was dropped on the hole at to. It
		// moves there, leaving a hole behind, or is copied. A node can't go into a hole inside
		// itself, and only expressions from this editor's program move.
		placeNode: {
			changes: ["program"],
			run(next, [from, to, copy]: [Keys, Keys, boolean], ctx) {
				ctx.stopNext();
				const base = ctx.path;
				if (!startsWith(from, base) || !startsWith(to, base)) return;
				const source = from.slice(base.length);
				const target = to.slice(base.length);
				if (startsWith(target, source)) return;
				const moved = this.nodeAt(source);
				const hole = this.nodeAt(target);
				if (moved === null || hole === null) return;
				if (nameOf(moved) === "Hole" || nameOf(hole) !== "Hole") return;
				const placed = tutuca.apply(this.program, "placeAt", target.slice(1), moved);
				next.program = copy
					? placed
					: tutuca.apply(placed, "placeAt", source.slice(1), ctx.make("Hole"));
			},
		},
		setMode: {
			run(next, [mode]: ["view" | "edit"]) {
				next.mode = mode;
			},
		},
		setNotation: {
			run(next, [notation]: [Notation]) {
				next.notation = notation;
			},
		},
	},
};
