// components/json/index.js as a pure-tutuca module: a JSON tree, read only in each value's main
// view, edited in place in its edit view. pushView("edit", ...) above a tree, as JsonEditor
// does, switches the whole tree; values without an edit view keep main.
//
// Not here (see the port report): the renders (renders.js: tui, js, md, ps, docx, llmContext
// are not HTML).
//
// JsonRoot's load is fromJson, a helper that calls itself on the parts of the JSON value
// (pure-js's structural recursion), making with the load's ctx. Its file drop takes the drop's
// files as an arg (droppedFiles(), where JS reads ctx.event) and asks the page to read the
// first JSON one; the answer loads it through load, as JS's dataDrop does.
//
// What canApply(v, "setOpen") said in JS, every value says itself: JsonValue's opens; and every
// value takes setOpenDeep (the scalars do nothing with it), so a collection applies it to all.

import { get, itemsOf, keysOf, kindOf, matches, parseJsonResult, toJson } from "tutuca/data";
import {
	button,
	div,
	droppedFiles,
	each,
	field,
	input,
	label,
	lookupBind,
	p,
	pre,
	pushView,
	render,
	renderIt,
	send,
	sourceKey,
	span,
	targetValue,
	when,
} from "tutuca/view";

/** What every value is. */
export interface JsonValue {
	/** The value as JSON (JS: toJson()). */
	readonly json: unknown;
	/** Whether it opens and closes (JS: canApply(v, "setOpen")). */
	readonly opens: boolean;
	readonly isEmpty: boolean;
	readonly isOpenWithItems: boolean;
	/** It, and every collection below it, opens or closes. */
	setOpenDeep(open: boolean): Pure;
}

// Shared looks, so an edit view reads like its main view.
const MONO = "font-mono text-sm leading-6";
const PUNCT = "opacity-50";
const TEXT_NULL = `${MONO} text-warning`;
const TEXT_BOOL = `${MONO} text-accent`;
const TEXT_NUMBER = `${MONO} text-info`;
const TEXT_STRING = `${MONO} text-success`;
const TEXT_KEY = `${MONO} text-secondary`;
// An input that looks like text: no box, sized to its content, a dashed underline on hover.
const INLINE =
	"min-w-[1ch] [field-sizing:content] bg-transparent p-0 outline-none border-0 border-b border-dashed border-transparent hover:border-base-content/30 focus:border-primary";
const QUOTED = "inline-flex items-baseline whitespace-nowrap";
const ACTION =
	"cursor-pointer rounded px-1 font-mono text-xs opacity-0 transition-opacity group-hover:opacity-60 hover:opacity-100 focus:opacity-100";
const ADD = "cursor-pointer self-start rounded px-1 font-mono text-xs opacity-50 hover:opacity-100";
const BLOCK = "ml-1 flex flex-col border-l border-base-content/15 pl-4";
const CHOICE =
	"cursor-pointer rounded border border-dashed border-base-content/20 px-1 hover:border-current";
const TOGGLE = `${MONO} ${PUNCT} cursor-pointer hover:opacity-100`;
const OPEN_ALL = "btn btn-xs btn-ghost font-mono";
const DROP_TARGET =
	"rounded-box outline-2 outline-dashed outline-offset-4 outline-transparent data-[draggingover=external]:outline-primary";
// Printed, the JSON text's page is as tall as its lines.
const PRINTED_LINE = 11;

/** What the user typed as a number: NaN when it's blank or doesn't read as one. */
function asNumber(text: string): number {
	return text.trim() === "" ? Number("x") : Number(text);
}
/** A terminal input as wide as its text, and a cell for the caret past it. */
function inputWidth(text: string): string {
	return String(Math.max(text.length + 1, 2));
}
/** "1 thing", "2 things". */
function plural(n: number, one: string): string {
	return `${n} ${n === 1 ? one : `${one}s`}`;
}
function printedHeight(text: string): number {
	return 96 + text.split("\n").length * PRINTED_LINE;
}
/** "," after every item but the last. */
function commaAfter(key: number, last: number): string {
	return key === last ? "" : ",";
}

// -- view parts ---------------------------------------------------------------

// One node each, shared by the array's and the object's rows, as in JS.
const MOVE_BUTTON = button(
	{ class: ACTION, title: "Move up", "on:click": send("moveUp", sourceKey()) },
	"↑",
);
const REMOVE_BUTTON = button(
	{ class: `${ACTION} text-error`, title: "Remove", "on:click": send("removeAt", sourceKey()) },
	"×",
);
function itemRow(editing: boolean): unknown {
	const none: unknown[] = [];
	const extras = editing ? [MOVE_BUTTON, REMOVE_BUTTON] : none;
	return div(
		{ class: "group flex items-baseline gap-1" },
		renderIt(),
		span({ class: `${MONO} ${PUNCT}` }, lookupBind("comma")),
		...extras,
	);
}
function addButton(addLabel: string): unknown[] {
	const none: unknown[] = [];
	return addLabel === "" ? none : [button({ class: ADD, "on:click": send("add") }, addLabel)];
}
// The open bracket toggles the collection; closed, it reads as open…close and how many.
function collectionView(
	open: string,
	close: string,
	itemsField: string,
	addLabel: string,
): unknown {
	return when(
		field("isEmpty"),
		div(
			{ class: "inline-flex items-baseline gap-1" },
			span({ class: `${MONO} ${PUNCT}` }, open + close),
			...addButton(addLabel),
		),
		when(
			field("open"),
			div(
				{ class: "inline-flex flex-col" },
				button(
					{
						class: `${TOGGLE} self-start json-toggle`,
						title: "Collapse",
						"on:click": send("toggle"),
					},
					open,
				),
				div(
					{ class: BLOCK },
					each(field(itemsField), itemRow(addLabel !== ""), "items"),
					...addButton(addLabel),
				),
				span({ class: `${MONO} ${PUNCT}` }, close),
			),
			span(
				{ class: "inline-flex items-baseline gap-1" },
				button(
					{ class: `${TOGGLE} json-toggle`, title: "Expand", "on:click": send("toggle") },
					`${open}…${close}`,
				),
				span({ class: "font-mono text-xs opacity-40" }, field("summary")),
			),
		),
	);
}
// Expand all and collapse all, right aligned.
function openAllButtons(): unknown[] {
	return [
		button(
			{ class: `${OPEN_ALL} ml-auto expand-all`, "on:click": send("setOpenDeep", true) },
			"expand all",
		),
		button(
			{ class: `${OPEN_ALL} collapse-all`, "on:click": send("setOpenDeep", false) },
			"collapse all",
		),
	];
}
function rootBody(): unknown {
	return div(
		{ class: "flex flex-col gap-1 json-root" },
		when(
			field("isCollection"),
			div({ class: "flex items-center gap-1 border-b border-base-300 pb-1" }, ...openAllButtons()),
			null,
		),
		div({ class: "overflow-auto" }, render(field("value"))),
	);
}
// With allowDrop on, the drop target's box: only then is there an on:drop, so a root that
// doesn't allow it leaves the drop to what's around it.
function rootView(): unknown {
	return when(
		field("allowDrop"),
		div(
			{ class: `flex flex-col gap-1 ${DROP_TARGET}`, "on:drop": send("dropFile", droppedFiles()) },
			rootBody(),
			when(field("hasDropError"), p({ class: "text-xs text-error" }, field("dropError")), null),
		),
		rootBody(),
	);
}

// -- scalars ------------------------------------------------------------------

export type JsonNull = {
	readonly json: unknown;
	readonly opens: boolean;
	readonly isEmpty: boolean;
	readonly isOpenWithItems: boolean;
};
export const JsonNull = {
	implements: ["JsonValue"],
	queries: {
		get json(): unknown {
			return null;
		},
		get opens(): boolean {
			return false;
		},
		get isEmpty(): boolean {
			return false;
		},
		get isOpenWithItems(): boolean {
			return false;
		},
	},
	on: {
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: span({ class: TEXT_NULL }, "null"),
};

export interface JsonBoolNotifies {
	jsonEdited(): void;
}
export type JsonBool = {
	value: boolean;
	readonly json: unknown;
	readonly opens: boolean;
	readonly isEmpty: boolean;
	readonly isOpenWithItems: boolean;
};
export const JsonBool = {
	implements: ["JsonValue"],
	defaults: { value: false },
	queries: {
		get json(): unknown {
			return this.value;
		},
		get opens(): boolean {
			return false;
		},
		get isEmpty(): boolean {
			return false;
		},
		get isOpenWithItems(): boolean {
			return false;
		},
	},
	on: {
		toggle: {
			changes: ["value"],
			post(prev, next, []: []) {
				return next.value === !prev.value;
			},
			run(next, [], ctx) {
				next.value = !this.value;
				ctx.notify("jsonEdited", []);
			},
		},
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: span({ class: TEXT_BOOL }, when(field("value"), "true", "false")),
	views: {
		edit: button(
			{
				class: `${TEXT_BOOL} cursor-pointer underline decoration-dashed decoration-transparent hover:decoration-current`,
				title: "Toggle",
				"aria-label": "boolean value",
				"on:click": send("toggle"),
			},
			when(field("value"), "true", "false"),
		),
	},
};

export interface JsonNumberNotifies {
	jsonEdited(): void;
}
/** text is what the user typed; value follows it whenever it reads as a number. */
export type JsonNumber = {
	value: number;
	text: string;
	readonly textClass: string;
	readonly textColor: string;
	readonly inputWidth: string;
	readonly isNegative: boolean;
	readonly magnitude: number;
	readonly json: unknown;
	readonly opens: boolean;
	readonly isEmpty: boolean;
	readonly isOpenWithItems: boolean;
};
export const JsonNumber = {
	implements: ["JsonValue"],
	// What textClass can be.
	meta: { "https://tutuca.dev/meta/classes": { classes: `${TEXT_NUMBER} ${INLINE} text-error` } },
	defaults: { value: 0, text: "0" },
	invariants: {
		valueFollowsText() {
			const n = asNumber(this.text);
			return !Number.isFinite(n) || n === this.value;
		},
	},
	queries: {
		get json(): unknown {
			return this.value;
		},
		get opens(): boolean {
			return false;
		},
		get isEmpty(): boolean {
			return false;
		},
		get isOpenWithItems(): boolean {
			return false;
		},
		get textClass(): string {
			return Number.isFinite(asNumber(this.text))
				? `${TEXT_NUMBER} ${INLINE}`
				: `${TEXT_NUMBER} ${INLINE} text-error`;
		},
		get textColor(): string {
			return Number.isFinite(asNumber(this.text)) ? "cyan" : "red";
		},
		get inputWidth(): string {
			return inputWidth(this.text);
		},
		/** -0 too (JS: Object.is(value, -0); pure-js has no Object.is). */
		get isNegative(): boolean {
			return this.value < 0 || (this.value === 0 && 1 / this.value < 0);
		},
		get magnitude(): number {
			return Math.abs(this.value);
		},
	},
	on: {
		setText: {
			changes: ["value", "text"],
			post(prev, next, [text]: [string]) {
				return next.text === text;
			},
			run(next, [text]: [string], ctx) {
				next.text = text;
				const n = asNumber(text);
				if (Number.isFinite(n)) next.value = n;
				ctx.notify("jsonEdited", []);
			},
		},
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: span({ class: TEXT_NUMBER }, field("value")),
	views: {
		edit: input({
			class: field("textClass"),
			inputmode: "decimal",
			"aria-label": "number value",
			title: field("value"),
			value: field("text"),
			"on:input": send("setText", targetValue()),
		}),
	},
};

export interface JsonStringNotifies {
	jsonEdited(): void;
}
export type JsonString = {
	value: string;
	/** As JSON writes it, escapes and all. */
	readonly quoted: string;
	readonly inputWidth: string;
	readonly json: unknown;
	readonly opens: boolean;
	readonly isEmpty: boolean;
	readonly isOpenWithItems: boolean;
};
export const JsonString = {
	implements: ["JsonValue"],
	defaults: { value: "" },
	queries: {
		get json(): unknown {
			return this.value;
		},
		get opens(): boolean {
			return false;
		},
		get isEmpty(): boolean {
			return false;
		},
		get isOpenWithItems(): boolean {
			return false;
		},
		get quoted(): string {
			return toJson(this.value, 0);
		},
		get inputWidth(): string {
			return inputWidth(this.value);
		},
	},
	on: {
		setValue: {
			changes: ["value"],
			post(prev, next, [value]: [string]) {
				return next.value === value;
			},
			run(next, [value]: [string], ctx) {
				next.value = value;
				ctx.notify("jsonEdited", []);
			},
		},
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: span({ class: TEXT_STRING }, '"', field("value"), '"'),
	views: {
		edit: span(
			{ class: `${TEXT_STRING} ${QUOTED}` },
			'"',
			input({
				class: INLINE,
				"aria-label": "string value",
				value: field("value"),
				"on:input": send("setValue", targetValue()),
			}),
			'"',
		),
	},
};

export interface JsonSelectorNotifies {
	jsonEdited(): void;
}
/** A value still to be chosen, in a new array item or object entry. */
export type JsonSelector = {
	readonly json: unknown;
	readonly opens: boolean;
	readonly isEmpty: boolean;
	readonly isOpenWithItems: boolean;
};
export const JsonSelector = {
	implements: ["JsonValue"],
	queries: {
		get json(): unknown {
			return null;
		},
		get opens(): boolean {
			return false;
		},
		get isEmpty(): boolean {
			return false;
		},
		get isOpenWithItems(): boolean {
			return false;
		},
	},
	on: {
		/** Replaces itself with an empty value of type. */
		setTo: {
			swap: true,
			changes: [],
			run(next, [type]: ["null" | "bool" | "number" | "string" | "array" | "object"], ctx) {
				ctx.notify("jsonEdited", []);
				if (type === "bool") return ctx.make("JsonBool");
				if (type === "number") return ctx.make("JsonNumber");
				if (type === "string") return ctx.make("JsonString");
				if (type === "array") return ctx.make("JsonArray");
				if (type === "object") return ctx.make("JsonObject");
				return ctx.make("JsonNull");
			},
		},
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: span({ class: `${MONO} italic opacity-40` }, "…"),
	views: {
		edit: span(
			{
				class: "inline-flex flex-wrap items-center gap-1",
				role: "group",
				"aria-label": "Pick a type",
			},
			button(
				{ class: `${TEXT_NULL} ${CHOICE}`, title: "null", "on:click": send("setTo", "null") },
				"null",
			),
			button(
				{ class: `${TEXT_BOOL} ${CHOICE}`, title: "bool", "on:click": send("setTo", "bool") },
				"false",
			),
			button(
				{ class: `${TEXT_NUMBER} ${CHOICE}`, title: "number", "on:click": send("setTo", "number") },
				"0",
			),
			button(
				{ class: `${TEXT_STRING} ${CHOICE}`, title: "string", "on:click": send("setTo", "string") },
				'""',
			),
			button(
				{ class: `${MONO} ${CHOICE}`, title: "array", "on:click": send("setTo", "array") },
				"[]",
			),
			button(
				{ class: `${MONO} ${CHOICE}`, title: "object", "on:click": send("setTo", "object") },
				"{}",
			),
		),
	},
};

// -- collections --------------------------------------------------------------

export interface JsonArrayNotifies {
	jsonEdited(): void;
}
export type JsonArray = {
	items: JsonValue[];
	open: boolean;
	readonly isEmpty: boolean;
	readonly isOpenWithItems: boolean;
	readonly summary: string;
	readonly json: unknown;
	readonly opens: boolean;
};
export const JsonArray = {
	implements: ["JsonValue"],
	defaults: { items: [], open: true },
	queries: {
		get json(): unknown {
			return this.items.map((item) => item.json);
		},
		get opens(): boolean {
			return true;
		},
		get isEmpty(): boolean {
			return this.items.length === 0;
		},
		get isOpenWithItems(): boolean {
			return this.open && this.items.length > 0;
		},
		get summary(): string {
			return plural(this.items.length, "item");
		},
	},
	/** Commas: an item is last when no other follows it. */
	loops: {
		items: {
			prepare(items: JsonValue[]): number {
				return items.length - 1;
			},
			enrich(key: number, item: JsonValue, last: number) {
				return { comma: commaAfter(key, last) };
			},
		},
	},
	on: {
		toggle: {
			changes: ["open"],
			run(next, []: []) {
				next.open = !this.open;
			},
		},
		setOpen: {
			pure: true,
			changes: ["open"],
			post(prev, next, [open]: [boolean]) {
				return next.open === open;
			},
			run(next, [open]: [boolean]) {
				next.open = open;
			},
		},
		setOpenDeep: {
			pure: true,
			changes: ["open", "items"],
			run(next, [open]: [boolean]) {
				next.open = open;
				next.items = this.items.map((item) => tutuca.apply(item, "setOpenDeep", open));
			},
		},
		add: {
			changes: ["items"],
			post(prev, next, []: []) {
				return next.items.length === prev.items.length + 1;
			},
			run(next, [], ctx) {
				next.items.push(ctx.make("JsonSelector"));
				ctx.notify("jsonEdited", []);
			},
		},
		removeAt: {
			changes: ["items"],
			constraints: { key: { keyOf: "items" } },
			post(prev, next, [key]: [number]) {
				return next.items.length === prev.items.length - 1;
			},
			run(next, [key]: [number], ctx) {
				next.items.splice(key, 1);
				ctx.notify("jsonEdited", []);
			},
		},
		moveUp: {
			changes: ["items"],
			constraints: { key: { keyOf: "items" } },
			run(next, [key]: [number], ctx) {
				const item = this.items[key];
				const before = this.items[key - 1];
				if (key > 0 && item !== undefined && before !== undefined) {
					next.items[key - 1] = item;
					next.items[key] = before;
				}
				ctx.notify("jsonEdited", []);
			},
		},
	},
	view: collectionView("[", "]", "items", ""),
	views: { edit: collectionView("[", "]", "items", "+ item") },
};

export interface JsonEntryNotifies {
	jsonEdited(): void;
}
export type JsonEntry = {
	key: string;
	value: JsonNull | JsonValue;
	readonly inputWidth: string;
	/** Whether its value has rows of its own. */
	readonly nests: boolean;
	/** And whether they show. */
	readonly valueOpens: boolean;
};
export const JsonEntry = {
	defaults: { key: "" },
	queries: {
		get inputWidth(): string {
			return inputWidth(this.key);
		},
		get nests(): boolean {
			return this.value.opens && !this.value.isEmpty;
		},
		get valueOpens(): boolean {
			return this.value.opens && !this.value.isEmpty && this.value.isOpenWithItems;
		},
	},
	on: {
		setOpenDeep: {
			pure: true,
			changes: ["value"],
			run(next, [open]: [boolean]) {
				next.value = tutuca.apply(this.value, "setOpenDeep", open);
			},
		},
		setKey: {
			changes: ["key"],
			post(prev, next, [key]: [string]) {
				return next.key === key;
			},
			run(next, [key]: [string], ctx) {
				next.key = key;
				ctx.notify("jsonEdited", []);
			},
		},
	},
	view: span(
		{ class: "inline-flex items-baseline gap-1" },
		span({ class: TEXT_KEY }, '"', field("key"), '"'),
		span({ class: `${MONO} ${PUNCT}` }, ":"),
		render(field("value")),
	),
	views: {
		edit: span(
			{ class: "inline-flex items-baseline gap-1" },
			span(
				{ class: `${TEXT_KEY} ${QUOTED}` },
				'"',
				input({
					class: INLINE,
					"aria-label": "key",
					value: field("key"),
					"on:input": send("setKey", targetValue()),
				}),
				'"',
			),
			span({ class: `${MONO} ${PUNCT}` }, ":"),
			render(field("value")),
		),
	},
};

export interface JsonObjectNotifies {
	jsonEdited(): void;
}
/** Keys and values. Later entries win, as in JSON.parse. */
export type JsonObject = {
	entries: JsonEntry[];
	open: boolean;
	readonly isEmpty: boolean;
	readonly isOpenWithItems: boolean;
	readonly summary: string;
	readonly json: unknown;
	readonly opens: boolean;
};
export const JsonObject = {
	implements: ["JsonValue"],
	defaults: { entries: [], open: true },
	queries: {
		/** Object.fromEntries: a key's first entry places it, its last gives its value. */
		get json(): unknown {
			const out: { [key: string]: unknown } = {};
			for (const entry of this.entries) out[entry.key] = entry.value.json;
			return out;
		},
		get opens(): boolean {
			return true;
		},
		get isEmpty(): boolean {
			return this.entries.length === 0;
		},
		get isOpenWithItems(): boolean {
			return this.open && this.entries.length > 0;
		},
		get summary(): string {
			return plural(this.entries.length, "key");
		},
	},
	loops: {
		items: {
			prepare(entries: JsonEntry[]): number {
				return entries.length - 1;
			},
			enrich(key: number, entry: JsonEntry, last: number) {
				return { comma: commaAfter(key, last) };
			},
		},
	},
	on: {
		toggle: {
			changes: ["open"],
			run(next, []: []) {
				next.open = !this.open;
			},
		},
		setOpen: {
			pure: true,
			changes: ["open"],
			post(prev, next, [open]: [boolean]) {
				return next.open === open;
			},
			run(next, [open]: [boolean]) {
				next.open = open;
			},
		},
		setOpenDeep: {
			pure: true,
			changes: ["open", "entries"],
			run(next, [open]: [boolean]) {
				next.open = open;
				next.entries = this.entries.map((entry) => tutuca.apply(entry, "setOpenDeep", open));
			},
		},
		add: {
			changes: ["entries"],
			post(prev, next, []: []) {
				return next.entries.length === prev.entries.length + 1;
			},
			run(next, [], ctx) {
				const key = `key${this.entries.length + 1}`;
				next.entries.push(ctx.make("JsonEntry", { key, value: ctx.make("JsonSelector") }));
				ctx.notify("jsonEdited", []);
			},
		},
		removeAt: {
			changes: ["entries"],
			constraints: { key: { keyOf: "entries" } },
			post(prev, next, [key]: [number]) {
				return next.entries.length === prev.entries.length - 1;
			},
			run(next, [key]: [number], ctx) {
				next.entries.splice(key, 1);
				ctx.notify("jsonEdited", []);
			},
		},
		moveUp: {
			changes: ["entries"],
			constraints: { key: { keyOf: "entries" } },
			run(next, [key]: [number], ctx) {
				const entry = this.entries[key];
				const before = this.entries[key - 1];
				if (key > 0 && entry !== undefined && before !== undefined) {
					next.entries[key - 1] = entry;
					next.entries[key] = before;
				}
				ctx.notify("jsonEdited", []);
			},
		},
	},
	view: collectionView("{", "}", "entries", ""),
	views: { edit: collectionView("{", "}", "entries", "+ entry") },
};

// -- the root and the editor --------------------------------------------------

/** The components for a JSON value (JS: fromJson(C, v)), made with a load's ctx. */
export function fromJson(ctx: Readonly<MakeCtx>, v: unknown): JsonNull | JsonValue {
	const kind = kindOf(v);
	if (kind === "boolean") return ctx.make("JsonBool", { value: v });
	if (kind === "number") return ctx.make("JsonNumber", { value: v, text: String(v) });
	if (kind === "string") return ctx.make("JsonString", { value: v });
	if (kind === "list")
		return ctx.make("JsonArray", { items: itemsOf(v).map((item) => fromJson(ctx, item)) });
	if (kind === "object") {
		const entries = keysOf(v).map((key) =>
			ctx.make("JsonEntry", { key, value: fromJson(ctx, get(v, key)) }),
		);
		return ctx.make("JsonObject", { entries });
	}
	return ctx.make("JsonNull");
}
/** A file to read as JSON: by its type, or its extension when the OS gives none. */
function isJsonFile(file: Readonly<FileRef>): boolean {
	return (
		matches(file.type, "^application/([\\w.+-]+\\+)?json$") ||
		matches(file.name.toLowerCase(), "\\.json$")
	);
}

export interface JsonRootAsks {
	readText(): string;
}
export interface JsonRootNotifies {
	jsonEdited(): void;
}

/** A JSON value with expand all and collapse all above it. It renders its value in the view
 * pushed from above, so an edit view above edits the value. */
export type JsonRoot = {
	value: JsonNull | JsonValue;
	/** Off by default: a drop goes to what's around it then. */
	allowDrop: boolean;
	/** The file dropped last, while it's read. */
	dropName: string;
	dropError: string;
	/** Only arrays and objects open and close. */
	readonly isCollection: boolean;
	/** The value as JSON. */
	readonly json: unknown;
	readonly text: string;
	readonly printedHeight: number;
	readonly hasDropError: boolean;
};
export const JsonRoot = {
	defaults: { allowDrop: false, dropName: "", dropError: "" },
	queries: {
		get isCollection(): boolean {
			return this.value.opens;
		},
		get json(): unknown {
			return this.value.json;
		},
		get text(): string {
			return toJson(this.value.json, 2);
		},
		get printedHeight(): number {
			return printedHeight(toJson(this.value.json, 2));
		},
		get hasDropError(): boolean {
			return this.dropError !== "";
		},
	},
	on: {
		setOpenDeep: {
			pure: true,
			changes: ["value"],
			run(next, [open]: [boolean]) {
				next.value = tutuca.apply(this.value, "setOpenDeep", open);
			},
		},
		/** Passed on, to what holds the root. */
		jsonEdited: { changes: [], run(next, []: []) {} },
		/** Any JSON replaces the value. */
		load: {
			pure: true,
			changes: ["value"],
			run(next, [json]: [unknown], ctx) {
				next.value = fromJson(ctx, json);
			},
		},
		/** A dropped JSON file is read, when allowDrop is on (JS: common/drop.js's dataDrop). */
		dropFile: {
			changes: ["dropName", "dropError"],
			run(next, [files]: [FileRef[]], ctx) {
				if (!this.allowDrop || files.length === 0) return;
				const file = files.find((f) => isJsonFile(f));
				const first = files[0];
				if (file === undefined) {
					if (first !== undefined) next.dropError = `Not a JSON file: ${first.name}`;
					return;
				}
				next.dropName = file.name;
				next.dropError = "";
				ctx.ask("readText", [file]);
			},
		},
	},
	answers: {
		readText: {
			ok(next, [text]: [string], ctx) {
				const name = this.dropName === "" ? "the file" : this.dropName;
				next.dropName = "";
				const parsed = parseJsonResult(text);
				if (parsed.err !== undefined) {
					next.dropError = `${name} is not JSON: ${parsed.err}`;
					return;
				}
				next.value = tutuca.apply(this, "load", parsed.ok).value;
				next.dropError = "";
				ctx.notify("jsonEdited", []);
			},
			error(next, [error]: [unknown], ctx) {
				const name = this.dropName === "" ? "the file" : this.dropName;
				next.dropError = `Reading ${name} failed: ${tutuca.errorMessage(error)}`;
				next.dropName = "";
			},
			unhandled(next, []: [], ctx) {
				next.dropName = "";
			},
		},
	},
	view: rootView(),
	views: { edit: rootView() },
};

/** A JSON document, shown read only or edited in place, with its JSON text. */
export type JsonEditor = {
	value: JsonNull | JsonValue;
	mode: "view" | "edit";
	showText: boolean;
	readonly text: string;
	readonly printedHeight: number;
	readonly isEdit: boolean;
	readonly isView: boolean;
	readonly json: unknown;
};
export const JsonEditor = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "JSON",
			icon: "{}",
			description: "A JSON value, viewed or edited in place, with its text.",
		},
	},
	defaults: { mode: "view", showText: false },
	queries: {
		get text(): string {
			return toJson(this.value.json, 2);
		},
		get printedHeight(): number {
			return printedHeight(toJson(this.value.json, 2));
		},
		get isEdit(): boolean {
			return this.mode === "edit";
		},
		get isView(): boolean {
			return this.mode === "view";
		},
		get json(): unknown {
			return this.value.json;
		},
	},
	on: {
		setOpenDeep: {
			pure: true,
			changes: ["value"],
			run(next, [open]: [boolean]) {
				next.value = tutuca.apply(this.value, "setOpenDeep", open);
			},
		},
		/** Its text follows by itself: nothing above needs to know. */
		jsonEdited: {
			changes: [],
			run(next, [], ctx) {
				ctx.stopNext();
			},
		},
		setMode: {
			changes: ["mode"],
			run(next, [mode]: ["view" | "edit"]) {
				next.mode = mode;
			},
		},
		setShowText: {
			changes: ["showText"],
			run(next, [showText]: [boolean]) {
				next.showText = showText;
			},
		},
	},
	view: div(
		{ class: "flex flex-col gap-3" },
		div(
			{ class: "flex flex-wrap items-center gap-2" },
			div(
				{ class: "join", role: "group", "aria-label": "Mode" },
				button(
					{
						type: "button",
						class: when(
							field("isView"),
							"btn btn-xs join-item btn-primary",
							"btn btn-xs join-item",
						),
						"aria-pressed": field("isView"),
						"on:click": send("setMode", "view"),
					},
					"View",
				),
				button(
					{
						type: "button",
						class: when(
							field("isEdit"),
							"btn btn-xs join-item btn-primary",
							"btn btn-xs join-item",
						),
						"aria-pressed": field("isEdit"),
						"on:click": send("setMode", "edit"),
					},
					"Edit",
				),
			),
			label(
				{ class: "flex items-center gap-1 text-xs" },
				input({
					type: "checkbox",
					class: "checkbox checkbox-xs",
					checked: field("showText"),
					"on:change": send("setShowText", targetValue()),
				}),
				"JSON text",
			),
			...openAllButtons(),
		),
		div({ class: "overflow-auto" }, pushView(field("mode"), render(field("value")))),
		when(
			field("showText"),
			pre({ class: "rounded bg-base-200 p-3 font-mono text-xs" }, field("text")),
			"",
		),
	),
};
