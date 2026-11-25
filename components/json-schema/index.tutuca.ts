// components/json-schema/index.js as a pure-tutuca module: a JSON Schema viewer, one component
// per kind of schema. Every node has two readings: main, the schema read as a data dictionary,
// and format, the schema read as the keywords it is written with. SchemaRoot pushes one of them
// onto the view stack; nodes without a format view keep main. enum and const hold JSON
// components (components/json/index.tutuca.ts).
//
// SchemaRoot's load is read.js's fromSchema, a helper that calls itself on the parts of the
// schema (pure-js's structural recursion), making with the load's ctx; enum and const values
// are made by a JsonRoot's load (components/json/index.tutuca.ts), whose value they take. Its
// file drop takes the drop's files as an arg (droppedFiles(), where JS reads ctx.event) and asks
// the page to read the first JSON one; the answer loads it through load, as JS's dataDrop does.
//
// What JS finds by reflection (specOf(v).fields has open, KIDS by spec name, canApply), each
// node says itself: every node implements SchemaNode, so it takes setOpen and setOpenDeep (a
// node without an open state does nothing with them) and says allOpen, its open states and
// those below it, depth first (JS: allOpen(node)).
//
// A node field is SchemaAnyNode, the union of the node components, as JS says
// t.component(SCHEMA_NAMES): any node,
// a SchemaObject when none is given. A JSON value field is JsonNull | JsonValue, where JS says
// t.component(VALUE_NAMES): any value, a JsonNull when none is given.

import { get, itemsOf, keysOf, kindOf, matches, parseJsonResult } from "tutuca/data";
import {
	button,
	div,
	droppedFiles,
	each,
	eventProperty,
	field,
	header,
	lookupBind,
	p,
	pushView,
	render,
	renderEach,
	renderIt,
	section,
	send,
	span,
	when,
} from "tutuca/view";
import type { JsonNull, JsonRoot, JsonValue } from "../json/index.tutuca.ts";

/** Any node (JS: t.component(SCHEMA_NAMES)), a SchemaObject when none is given. */
export type SchemaAnyNode =
	| SchemaObject
	| SchemaArray
	| SchemaString
	| SchemaNumber
	| SchemaInteger
	| SchemaBoolean
	| SchemaNull
	| SchemaUnion
	| SchemaEnum
	| SchemaConst
	| SchemaRef
	| SchemaAllOf
	| SchemaAnyOf
	| SchemaOneOf
	| SchemaNot
	| SchemaAny
	| SchemaNever;

/** What every schema node is. */
export interface SchemaNode {
	/** The node as a JSON Schema (JS: toSchema()). */
	readonly toSchema: unknown;
	/** Its open state, if it has one, and every one below it, depth first. */
	readonly allOpen: boolean[];
	setOpen(open: boolean): Pure;
	setOpenDeep(open: boolean): Pure;
}

// How many items a pager shows by default.
const DEFAULT_PER_PAGE = 50;
const LINE = "flex items-baseline min-w-0 py-px";
const BODY = "ml-2 pl-3 border-l border-base-300";
const BADGE = "badge badge-xs px-1 badge-soft";
const KIND = "text-info kind";
const MUTED = "opacity-60";
const NOTHING = "opacity-50 italic py-px";
const DISCLOSURE = "btn btn-xs btn-ghost h-5 min-h-0 gap-0 pl-1 pr-0 font-mono disclosure";
const PAGER_BTN = "btn btn-xs btn-ghost h-5 min-h-0 px-1";
const HINT = "click: this node / ctrl: its siblings / ctrl+alt: everything below";
// A keyword the schema writes as a number, kept as its text: "" when the schema has none.
const NUMERIC = "^(-?\\d+(\\.\\d+)?([eE][-+]?\\d+)?)?$";
const DROP_TARGET =
	"rounded-box outline-2 outline-dashed outline-offset-4 outline-transparent data-[draggingover=external]:outline-primary";
const OPEN_ALL = "btn btn-xs btn-ghost";

// -- helpers ------------------------------------------------------------------------

type Out = { [key: string]: unknown };
/** first, then the node's title and description, when it has them. */
function withNotes(title: string, description: string, first: Out): Out {
	const out: Out = {};
	for (const key of Object.keys(first)) out[key] = first[key];
	if (title !== "") out["title"] = title;
	if (description !== "") out["description"] = description;
	return out;
}
/** Adds a number keyword to out, when its text isn't "". */
function addNumber(out: Out, key: string, text: string): void {
	if (text !== "") out[key] = Number(text);
}
/** What a click with the keys held does: "deep" (ctrl+alt), "siblings" (ctrl) or "one". */
function clickOf(ctrlKey: unknown, metaKey: unknown, altKey: unknown): string {
	const ctrl = ctrlKey === true || metaKey === true;
	return ctrl && altKey === true ? "deep" : ctrl ? "siblings" : "one";
}

export const checks = {
	/** A number keyword's text: a finite number's, or empty. */
	finiteText(text: string): boolean {
		return text === "" || Number.isFinite(Number(text));
	},
	/** What a schema load takes: a JSON Schema is an object or a boolean. */
	schema(value: unknown): boolean {
		return isSchema(value);
	},
};

// -- reading a schema (read.js) ---------------------------------------------------

function isObject(j: unknown): boolean {
	return kindOf(j) === "object";
}
export function isSchema(j: unknown): boolean {
	return kindOf(j) === "boolean" || isObject(j);
}
function has(j: unknown, key: string): boolean {
	return isObject(j) && keysOf(j).includes(key);
}
/** A keyword as text: a number or a string, else "". */
function scalar(j: unknown, key: string): string {
	const v = get(j, key);
	return typeof v === "string" ? v : typeof v === "number" ? String(v) : "";
}
/** Which kind of schema j is, in the order a validator reads it (read.js's readKind). */
function readKind(j: unknown): string {
	if (j === false) return "never";
	if (!isObject(j) || keysOf(j).length === 0) return "any";
	if (typeof get(j, "$ref") === "string") return "ref";
	for (const k of ["allOf", "anyOf", "oneOf"]) if (kindOf(get(j, k)) === "list") return k;
	if (has(j, "not")) return "not";
	if (kindOf(get(j, "enum")) === "list") return "enum";
	if (has(j, "const")) return "const";
	const type = get(j, "type");
	if (typeof type === "string") return type;
	if (kindOf(type) === "list") return "union";
	if (has(j, "properties") || has(j, "required")) return "object";
	if (has(j, "items")) return "array";
	return "any";
}
/** The pager for total items, or null when they fit in one page. */
function pagerFor(ctx: Readonly<MakeCtx>, total: number, perPage: number): SchemaPager | null {
	return total <= perPage
		? null
		: ctx.make("SchemaPager", { total, perPage: Math.max(1, perPage) });
}
/** The components for a JSON value: a JsonRoot's load makes them (json's fromJson). */
function jsonValueOf(ctx: Readonly<MakeCtx>, v: unknown): JsonNull | JsonValue {
	return tutuca.apply(ctx.make("JsonRoot"), "load", v).value;
}
/** The node for schema j (read.js's fromSchema); open is how every node starts. */
function fromSchema(
	ctx: Readonly<MakeCtx>,
	j: unknown,
	open: boolean,
	perPage: number,
): SchemaAnyNode {
	const kind = readKind(j);
	const title = scalar(j, "title");
	const description = scalar(j, "description");
	if (kind === "object") {
		const required = itemsOf(get(j, "required"));
		const props = get(j, "properties");
		const none: string[] = [];
		const names = isObject(props) ? keysOf(props) : none;
		const properties = names.map((name) =>
			ctx.make("SchemaProperty", {
				name,
				required: required.includes(name),
				schema: fromSchema(ctx, get(props, name), open, perPage),
			}),
		);
		const extra = get(j, "additionalProperties");
		return ctx.make("SchemaObject", {
			title,
			description,
			properties,
			additional: has(j, "additionalProperties") ? fromSchema(ctx, extra, open, perPage) : null,
			open,
			pager: pagerFor(ctx, properties.length, perPage),
		});
	}
	if (kind === "array") {
		const items = get(j, "items");
		return ctx.make("SchemaArray", {
			title,
			description,
			items: has(j, "items") ? fromSchema(ctx, items, open, perPage) : null,
			minItems: scalar(j, "minItems"),
			maxItems: scalar(j, "maxItems"),
			open,
		});
	}
	if (kind === "string")
		return ctx.make("SchemaString", {
			title,
			description,
			format: scalar(j, "format"),
			pattern: scalar(j, "pattern"),
			minLength: scalar(j, "minLength"),
			maxLength: scalar(j, "maxLength"),
		});
	if (kind === "number" || kind === "integer") {
		const fields = {
			title,
			description,
			minimum: scalar(j, "minimum"),
			maximum: scalar(j, "maximum"),
			multipleOf: scalar(j, "multipleOf"),
		};
		return kind === "number" ? ctx.make("SchemaNumber", fields) : ctx.make("SchemaInteger", fields);
	}
	if (kind === "boolean") return ctx.make("SchemaBoolean", { title, description });
	if (kind === "null") return ctx.make("SchemaNull", { title, description });
	if (kind === "union") {
		const types: string[] = [];
		for (const x of itemsOf(get(j, "type"))) if (typeof x === "string") types.push(x);
		return ctx.make("SchemaUnion", { title, description, types });
	}
	if (kind === "enum") {
		const values = itemsOf(get(j, "enum")).map((x) => jsonValueOf(ctx, x));
		return ctx.make("SchemaEnum", {
			title,
			description,
			values,
			open,
			pager: pagerFor(ctx, values.length, perPage),
		});
	}
	if (kind === "const")
		return ctx.make("SchemaConst", {
			title,
			description,
			value: jsonValueOf(ctx, get(j, "const")),
		});
	if (kind === "ref") return ctx.make("SchemaRef", { target: get(j, "$ref") });
	if (kind === "not") {
		const not = get(j, "not");
		return ctx.make("SchemaNot", {
			title,
			description,
			schema: fromSchema(ctx, not, open, perPage),
		});
	}
	if (kind === "never") return ctx.make("SchemaNever");
	if (kind === "allOf" || kind === "anyOf" || kind === "oneOf") {
		const branches = itemsOf(get(j, kind)).map((x) => fromSchema(ctx, x, open, perPage));
		const fields = {
			title,
			description,
			branches,
			open,
			pager: pagerFor(ctx, branches.length, perPage),
		};
		if (kind === "allOf") return ctx.make("SchemaAllOf", fields);
		if (kind === "anyOf") return ctx.make("SchemaAnyOf", fields);
		return ctx.make("SchemaOneOf", fields);
	}
	return ctx.make("SchemaAny");
}
/** A file to read as JSON: by its type, or its extension when the OS gives none. */
function isJsonFile(file: Readonly<FileRef>): boolean {
	return (
		matches(file.type, "^application/([\\w.+-]+\\+)?json$") ||
		matches(file.name.toLowerCase(), "\\.json$")
	);
}

// -- view parts -----------------------------------------------------------------

const TRI = span({ class: `${MUTED} mr-1` }, when(field("open"), "▾", "▸"));
function disclosure(caption: unknown, captionClass: string): unknown {
	return button(
		{
			class: DISCLOSURE,
			title: HINT,
			"on:click": send(
				"toggle",
				eventProperty("ctrlKey"),
				eventProperty("metaKey"),
				eventProperty("altKey"),
			),
		},
		TRI,
		span({ class: captionClass }, caption),
	);
}
// A keyword and its value, in the format view; nothing when the value is "".
function row(label: string, name: string): unknown {
	return when(
		field(name),
		div(
			{ class: "flex items-baseline gap-1 min-w-0 py-px row" },
			span({ class: "text-secondary label" }, label),
			span({ class: MUTED }, ":"),
			span(
				{
					class:
						"overflow-hidden text-ellipsis whitespace-pre inline-block align-bottom max-w-2xl text-success value",
					title: field(name),
				},
				field(name),
			),
		),
		null,
	);
}
const NOTE_TITLE = row("title", "title");
const NOTE_DESCRIPTION = row("description", "description");
function badge(cls: string, text: string, show: string): unknown {
	return when(
		field(show),
		span({ class: `${BADGE} ${cls}`, title: field(text) }, field(text)),
		null,
	);
}
const SEMANTIC_NOTE = when(
	field("description"),
	span(
		{
			class: "ml-1 opacity-50 truncate inline-block align-bottom max-w-xl note",
			title: field("description"),
		},
		field("description"),
	),
	null,
);
// A leaf in the format view: its kind, then its keywords below it.
function leafFormat(cls: string, kind: string, rows: unknown[]): unknown {
	return div(
		{ class: cls },
		div({ class: KIND }, kind),
		div({ class: BODY }, NOTE_TITLE, NOTE_DESCRIPTION, ...rows),
	);
}
const PAGER_SLOT = when(field("pager"), render(field("pager")), null);
const TYPE_NAMES = each(
	field("types"),
	span({ class: `${BADGE} text-info type-name` }, lookupBind("value")),
);

function combinatorMain(cls: string, label: string): unknown {
	return span(
		{ class: cls },
		span({ class: LINE }, disclosure(label, "text-info caption")),
		when(
			field("open"),
			span({ class: `block ${BODY}` }, PAGER_SLOT, renderEach(field("branches"), "page")),
			null,
		),
	);
}
function combinatorFormat(cls: string): unknown {
	return div(
		{ class: cls },
		div({ class: LINE }, disclosure(field("caption"), `${MUTED} caption`)),
		when(
			field("open"),
			div(
				{ class: `${BODY} body` },
				NOTE_TITLE,
				NOTE_DESCRIPTION,
				PAGER_SLOT,
				renderEach(field("branches"), "page"),
			),
			null,
		),
	);
}
function numericMain(kind: string): unknown {
	return span(
		{ class: `inline-flex items-center gap-1 schema-${kind}` },
		span({ class: KIND }, kind),
		badge("c-min", "minLabel", "minimum"),
		badge("c-max", "maxLabel", "maximum"),
		badge("c-step", "stepLabel", "multipleOf"),
	);
}
function numericFormat(kind: string): unknown {
	return leafFormat(`schema-${kind}`, kind, [
		row("minimum", "minimum"),
		row("maximum", "maximum"),
		row("multipleOf", "multipleOf"),
	]);
}
function rootBody(): unknown {
	return section(
		{ class: "font-mono text-xs leading-5 bg-base-100 text-base-content p-3 rounded schema-root" },
		when(
			field("bare"),
			null,
			header(
				{ class: "flex gap-1 items-center pb-2 mb-2 border-b border-base-300" },
				span(
					{ class: "join mr-2", role: "group", "aria-label": "Reading" },
					button(
						{
							type: "button",
							class: when(
								field("isMain"),
								"btn btn-xs btn-ghost join-item view-compact btn-active",
								"btn btn-xs btn-ghost join-item view-compact",
							),
							"aria-pressed": field("isMain"),
							"on:click": send("setView", "main"),
						},
						"compact",
					),
					button(
						{
							type: "button",
							class: when(
								field("isFormat"),
								"btn btn-xs btn-ghost join-item view-format btn-active",
								"btn btn-xs btn-ghost join-item view-format",
							),
							"aria-pressed": field("isFormat"),
							"on:click": send("setView", "format"),
						},
						"format",
					),
				),
				button(
					{ class: `${OPEN_ALL} ml-auto expand-all`, "on:click": send("setOpenDeep", true) },
					"expand all",
				),
				button(
					{ class: `${OPEN_ALL} collapse-all`, "on:click": send("setOpenDeep", false) },
					"collapse all",
				),
			),
		),
		pushView(field("view"), div({ class: "schema-tree" }, render(field("node")))),
	);
}

// -- the pager ----------------------------------------------------------------

/** One page of a node's items. total is a field: a node's items never change once built. */
export type SchemaPager = {
	total: number;
	perPage: number;
	page: number;
	settings: boolean;
	readonly lastPage: number;
	/** Labels count from one. */
	readonly first: number;
	readonly last: number;
	readonly isMany: boolean;
	readonly atFirst: boolean;
	readonly atLast: boolean;
	shows(key: number): boolean;
};
export const SchemaPager = {
	defaults: { total: 0, perPage: DEFAULT_PER_PAGE, page: 0, settings: false },
	constraints: {
		total: { int: true, min: 0 },
		perPage: { int: true, min: 1 },
		page: { int: true, min: 0 },
	},
	invariants: {
		pageInRange() {
			return this.page <= this.lastPage;
		},
	},
	queries: {
		shows(key: number): boolean {
			return key >= this.page * this.perPage && key < (this.page + 1) * this.perPage;
		},
		get lastPage(): number {
			return Math.max(0, Math.ceil(this.total / this.perPage) - 1);
		},
		get first(): number {
			return this.page * this.perPage + 1;
		},
		get last(): number {
			return Math.min(this.total, (this.page + 1) * this.perPage);
		},
		get isMany(): boolean {
			return this.total > this.perPage;
		},
		get atFirst(): boolean {
			return this.page <= 0;
		},
		get atLast(): boolean {
			return this.page >= this.lastPage;
		},
	},
	on: {
		first: {
			changes: ["page"],
			post(prev, next, []: []) {
				return next.page === 0;
			},
			run(next, []: []) {
				next.page = 0;
			},
		},
		prev: {
			changes: ["page"],
			run(next, []: []) {
				next.page = Math.max(0, this.page - 1);
			},
		},
		next: {
			changes: ["page"],
			run(next, []: []) {
				next.page = Math.min(this.lastPage, this.page + 1);
			},
		},
		last: {
			changes: ["page"],
			post(prev, next, []: []) {
				return next.atLast;
			},
			run(next, []: []) {
				next.page = this.lastPage;
			},
		},
		/** Keeps the first item of the page in view. */
		setPerPage: {
			changes: ["perPage", "page"],
			constraints: { n: { int: true, min: 1 } },
			post(prev, next, [n]: [number]) {
				return next.perPage === n;
			},
			run(next, [n]: [number]) {
				const first = this.page * this.perPage;
				next.perPage = n;
				next.page = Math.floor(first / n);
			},
		},
		showAll: {
			changes: ["perPage", "page"],
			post(prev, next, []: []) {
				return !next.isMany;
			},
			run(next, []: []) {
				next.perPage = Math.max(1, this.total);
				next.page = 0;
			},
		},
		toggleSettings: {
			changes: ["settings"],
			run(next, []: []) {
				next.settings = !this.settings;
			},
		},
	},
	view: when(
		field("isMany"),
		div(
			{ class: "flex items-baseline gap-1 min-w-0 py-px opacity-70 pager" },
			span(
				{ class: "join shrink-0" },
				button(
					{
						class: `${PAGER_BTN} join-item first`,
						title: "First page",
						disabled: field("atFirst"),
						"on:click": send("first"),
					},
					"«",
				),
				button(
					{
						class: `${PAGER_BTN} join-item prev`,
						title: "Previous page",
						disabled: field("atFirst"),
						"on:click": send("prev"),
					},
					"‹",
				),
				button(
					{
						class: `${PAGER_BTN} join-item next`,
						title: "Next page",
						disabled: field("atLast"),
						"on:click": send("next"),
					},
					"›",
				),
				button(
					{
						class: `${PAGER_BTN} join-item last`,
						title: "Last page",
						disabled: field("atLast"),
						"on:click": send("last"),
					},
					"»",
				),
			),
			span({ class: "shrink-0 range" }, field("first"), "–", field("last"), " of ", field("total")),
			button(
				{
					class: `${PAGER_BTN} settings-toggle`,
					title: "Items per page",
					"on:click": send("toggleSettings"),
				},
				"⚙",
			),
			when(
				field("settings"),
				span(
					{ class: "join per-page" },
					button(
						{ class: `${PAGER_BTN} join-item size`, "on:click": send("setPerPage", 10) },
						"10",
					),
					button(
						{ class: `${PAGER_BTN} join-item size`, "on:click": send("setPerPage", 25) },
						"25",
					),
					button(
						{ class: `${PAGER_BTN} join-item size`, "on:click": send("setPerPage", 50) },
						"50",
					),
					button(
						{ class: `${PAGER_BTN} join-item size`, "on:click": send("setPerPage", 100) },
						"100",
					),
					button({ class: `${PAGER_BTN} join-item all`, "on:click": send("showAll") }, "all"),
				),
				null,
			),
		),
		null,
	),
};

// -- the root ---------------------------------------------------------------------

/** The entry point of a schema tree: a toolbar and one node. */
export interface SchemaRootAsks {
	readText(): string;
}
export type SchemaRoot = {
	node: SchemaAnyNode;
	view: "main" | "format";
	/** No toolbar: what holds it has its own. */
	bare: boolean;
	allowDrop: boolean;
	dropName: string;
	dropError: string;
	readonly isFormat: boolean;
	readonly isMain: boolean;
	/** The tree as a JSON Schema. */
	readonly schema: unknown;
	readonly hasDropError: boolean;
};
export const SchemaRoot = {
	defaults: { view: "main", bare: false, allowDrop: false, dropName: "", dropError: "" },
	queries: {
		get isFormat(): boolean {
			return this.view === "format";
		},
		get isMain(): boolean {
			return this.view === "main";
		},
		get schema(): unknown {
			return this.node.toSchema;
		},
		get hasDropError(): boolean {
			return this.dropError !== "";
		},
	},
	on: {
		setView: {
			changes: ["view"],
			post(prev, next, [view]: ["main" | "format"]) {
				return next.view === view;
			},
			run(next, [view]: ["main" | "format"]) {
				next.view = view;
			},
		},
		setOpenDeep: {
			pure: true,
			changes: ["node"],
			post(prev, next, [open]: [boolean]) {
				return next.node.allOpen.every((o) => o === open);
			},
			run(next, [open]: [boolean]) {
				next.node = tutuca.apply(this.node, "setOpenDeep", open);
			},
		},
		openSiblings: {
			changes: ["node"],
			run(next, [open]: [boolean], ctx) {
				next.node = tutuca.apply(this.node, "setOpen", open);
				ctx.stopNext();
			},
		},
		/** A schema replaces the tree, read the way it is. */
		load: {
			pure: true,
			changes: ["node"],
			constraints: { json: { check: "schema" } },
			run(next, [json]: [unknown], ctx) {
				next.node = fromSchema(ctx, json, true, DEFAULT_PER_PAGE);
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
				// What JS's loadData says of a load refused by its arg's check (contractErrorText).
				if (!isSchema(parsed.ok)) {
					next.dropError = `${name} isn't a JSON Schema: an object or a boolean`;
					return;
				}
				const loaded = tutuca.applyNamed(this, "load", [parsed.ok]);
				if (loaded.ok === undefined) {
					next.dropError = loaded.err ?? "";
					return;
				}
				next.node = loaded.ok.node;
				next.dropError = "";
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
	// With allowDrop on, the drop target's box: only then is there an on:drop, so a root that
	// doesn't allow it leaves the drop to what's around it.
	view: when(
		field("allowDrop"),
		div(
			{ class: `flex flex-col gap-1 ${DROP_TARGET}`, "on:drop": send("dropFile", droppedFiles()) },
			rootBody(),
			when(field("hasDropError"), p({ class: "text-xs text-error" }, field("dropError")), null),
		),
		rootBody(),
	),
};

// -- objects ------------------------------------------------------------------------

export interface SchemaObjectNotifies {
	openSiblings(open: boolean): void;
}
/** type: object. */
export type SchemaObject = {
	title: string;
	description: string;
	properties: SchemaProperty[];
	/** What additionalProperties allows, if it says. */
	additional: SchemaAnyNode | null;
	open: boolean;
	pager: SchemaPager | null;
	readonly caption: string;
	readonly toSchema: unknown;
	readonly allOpen: boolean[];
};
export const SchemaObject = {
	implements: ["SchemaNode"],
	defaults: {
		title: "",
		description: "",
		properties: [],
		additional: null,
		open: true,
		pager: null,
	},
	queries: {
		get caption(): string {
			return `object (${this.properties.length})`;
		},
		/** A repeated name is one key in JSON: the last property with it wins, required too. */
		get toSchema(): unknown {
			const out = withNotes(this.title, this.description, { type: "object" });
			const properties: Out = {};
			const required: { [key: string]: boolean } = {};
			for (const prop of this.properties) {
				properties[prop.name] = prop.schema.toSchema;
				required[prop.name] = prop.required;
			}
			out["properties"] = properties;
			// In the order of properties' keys, so the schema reads back as itself.
			const names = Object.keys(properties).filter((name) => required[name] === true);
			if (names.length > 0) out["required"] = names;
			if (this.additional !== null) out["additionalProperties"] = this.additional.toSchema;
			return out;
		},
		get allOpen(): boolean[] {
			const below = this.properties.flatMap((prop) => prop.allOpen);
			return this.additional === null
				? [this.open, ...below]
				: [this.open, ...below, ...this.additional.allOpen];
		},
	},
	loops: {
		page: {
			filter(key: number, item: SchemaProperty) {
				return this.pager === null || this.pager.shows(key);
			},
		},
	},
	on: {
		toggle: {
			changes: ["open", "properties", "additional"],
			run(next, [ctrlKey, metaKey, altKey]: [unknown, unknown, unknown], ctx) {
				const open = !this.open;
				const click = clickOf(ctrlKey, metaKey, altKey);
				if (click === "deep") {
					next.open = open;
					next.properties = this.properties.map((prop) => tutuca.apply(prop, "setOpenDeep", open));
					if (this.additional !== null)
						next.additional = tutuca.apply(this.additional, "setOpenDeep", open);
				} else if (click === "siblings") ctx.notify("openSiblings", [open]);
				else next.open = open;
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
			changes: ["open", "properties", "additional"],
			run(next, [open]: [boolean]) {
				next.open = open;
				next.properties = this.properties.map((prop) => tutuca.apply(prop, "setOpenDeep", open));
				if (this.additional !== null)
					next.additional = tutuca.apply(this.additional, "setOpenDeep", open);
			},
		},
		/** Raised by a ctrl click below: its nodes open or close. */
		openSiblings: {
			changes: ["properties", "additional"],
			run(next, [open]: [boolean], ctx) {
				next.properties = this.properties.map((prop) => tutuca.apply(prop, "setOpen", open));
				if (this.additional !== null)
					next.additional = tutuca.apply(this.additional, "setOpen", open);
				ctx.stopNext();
			},
		},
	},
	view: span(
		{ class: "schema-object" },
		span({ class: LINE }, disclosure(field("caption"), `${MUTED} caption`), SEMANTIC_NOTE),
		when(
			field("open"),
			span(
				{ class: `block ${BODY} body` },
				PAGER_SLOT,
				renderEach(field("properties"), "page"),
				when(
					field("additional"),
					span(
						{ class: "flex items-baseline gap-1 min-w-0 py-px additional" },
						span({ class: "opacity-50" }, "…and"),
						render(field("additional")),
					),
					null,
				),
			),
			null,
		),
	),
	views: {
		format: div(
			{ class: "schema-object" },
			div({ class: LINE }, disclosure(field("caption"), `${MUTED} caption`)),
			when(
				field("open"),
				div(
					{ class: `${BODY} body` },
					NOTE_TITLE,
					NOTE_DESCRIPTION,
					PAGER_SLOT,
					renderEach(field("properties"), "page"),
					when(
						field("additional"),
						div(
							{ class: "mt-2 additional" },
							div({ class: "text-secondary" }, "additionalProperties"),
							div({ class: BODY }, render(field("additional"))),
						),
						null,
					),
				),
				null,
			),
		),
	},
};

/** One named property of an object. It owns no open state: messages go to its schema. */
export type SchemaProperty = {
	name: string;
	required: boolean;
	schema: SchemaAnyNode;
	readonly mark: string;
	readonly allOpen: boolean[];
};
export const SchemaProperty = {
	defaults: { name: "", required: false },
	queries: {
		get mark(): string {
			return this.required ? "required" : "optional";
		},
		get allOpen(): boolean[] {
			return this.schema.allOpen;
		},
	},
	on: {
		setOpen: {
			pure: true,
			changes: ["schema"],
			run(next, [open]: [boolean]) {
				next.schema = tutuca.apply(this.schema, "setOpen", open);
			},
		},
		setOpenDeep: {
			pure: true,
			changes: ["schema"],
			run(next, [open]: [boolean]) {
				next.schema = tutuca.apply(this.schema, "setOpenDeep", open);
			},
		},
		/** Not answered here: it bubbles on to the object. */
		openSiblings: { changes: [], run(next, [open]: [boolean]) {} },
	},
	view: span(
		{ class: "block schema-property" },
		span(
			{ class: "flex items-baseline gap-1 min-w-0 py-px" },
			span(
				{
					class: "truncate inline-block align-bottom max-w-xs text-secondary name",
					title: field("name"),
				},
				field("name"),
			),
			when(field("required"), span({ class: "text-error mark", title: "required" }, "*"), null),
			span({ class: MUTED }, ":"),
			render(field("schema")),
		),
	),
	views: {
		format: div(
			{ class: "schema-property" },
			div(
				{ class: "flex items-baseline gap-1 min-w-0 py-px" },
				span(
					{
						class: "truncate inline-block align-bottom max-w-xs text-secondary name",
						title: field("name"),
					},
					field("name"),
				),
				span({ class: MUTED }, ":"),
				span({ class: `${BADGE} mark` }, field("mark")),
			),
			div({ class: BODY }, render(field("schema"))),
		),
	},
};

// -- arrays -------------------------------------------------------------------------

export interface SchemaArrayNotifies {
	openSiblings(open: boolean): void;
}
/** type: array. */
export type SchemaArray = {
	title: string;
	description: string;
	/** What every element must be, if it says. */
	items: SchemaAnyNode | null;
	minItems: string;
	maxItems: string;
	open: boolean;
	readonly minLabel: string;
	readonly maxLabel: string;
	readonly toSchema: unknown;
	readonly allOpen: boolean[];
};
export const SchemaArray = {
	implements: ["SchemaNode"],
	defaults: { title: "", description: "", items: null, minItems: "", maxItems: "", open: true },
	constraints: {
		minItems: { pattern: NUMERIC, check: "finiteText" },
		maxItems: { pattern: NUMERIC, check: "finiteText" },
	},
	queries: {
		get minLabel(): string {
			return `≥ ${this.minItems}`;
		},
		get maxLabel(): string {
			return `≤ ${this.maxItems}`;
		},
		get toSchema(): unknown {
			const out = withNotes(this.title, this.description, { type: "array" });
			if (this.items !== null) out["items"] = this.items.toSchema;
			addNumber(out, "minItems", this.minItems);
			addNumber(out, "maxItems", this.maxItems);
			return out;
		},
		get allOpen(): boolean[] {
			return this.items === null ? [this.open] : [this.open, ...this.items.allOpen];
		},
	},
	on: {
		toggle: {
			changes: ["open", "items"],
			run(next, [ctrlKey, metaKey, altKey]: [unknown, unknown, unknown], ctx) {
				const open = !this.open;
				const click = clickOf(ctrlKey, metaKey, altKey);
				if (click === "deep") {
					next.open = open;
					if (this.items !== null) next.items = tutuca.apply(this.items, "setOpenDeep", open);
				} else if (click === "siblings") ctx.notify("openSiblings", [open]);
				else next.open = open;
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
				if (this.items !== null) next.items = tutuca.apply(this.items, "setOpenDeep", open);
			},
		},
		openSiblings: {
			changes: ["items"],
			run(next, [open]: [boolean], ctx) {
				if (this.items !== null) next.items = tutuca.apply(this.items, "setOpen", open);
				ctx.stopNext();
			},
		},
	},
	view: span(
		{ class: "schema-array" },
		span(
			{ class: "flex items-baseline gap-1 min-w-0 py-px" },
			disclosure("array of", "text-info caption"),
			badge("c-min", "minLabel", "minItems"),
			badge("c-max", "maxLabel", "maxItems"),
		),
		when(
			field("open"),
			span(
				{ class: `block ${BODY}` },
				when(field("items"), render(field("items")), span({ class: NOTHING }, "anything")),
			),
			null,
		),
	),
	views: {
		format: div(
			{ class: "schema-array" },
			div({ class: LINE }, disclosure("array", `${MUTED} caption`)),
			when(
				field("open"),
				div(
					{ class: `${BODY} body` },
					NOTE_TITLE,
					NOTE_DESCRIPTION,
					row("minItems", "minItems"),
					row("maxItems", "maxItems"),
					when(
						field("items"),
						div(
							{ class: "mt-2 items" },
							div({ class: "text-secondary" }, "items"),
							div({ class: BODY }, render(field("items"))),
						),
						null,
					),
				),
				null,
			),
		),
	},
};

// -- scalars --------------------------------------------------------------------------

export type SchemaString = {
	title: string;
	description: string;
	format: string;
	pattern: string;
	minLength: string;
	maxLength: string;
	readonly minLabel: string;
	readonly maxLabel: string;
	readonly toSchema: unknown;
	readonly allOpen: boolean[];
};
export const SchemaString = {
	implements: ["SchemaNode"],
	defaults: { title: "", description: "", format: "", pattern: "", minLength: "", maxLength: "" },
	constraints: {
		minLength: { pattern: NUMERIC, check: "finiteText" },
		maxLength: { pattern: NUMERIC, check: "finiteText" },
	},
	queries: {
		get minLabel(): string {
			return `≥ ${this.minLength}`;
		},
		get maxLabel(): string {
			return `≤ ${this.maxLength}`;
		},
		get toSchema(): unknown {
			const out = withNotes(this.title, this.description, { type: "string" });
			if (this.format !== "") out["format"] = this.format;
			if (this.pattern !== "") out["pattern"] = this.pattern;
			addNumber(out, "minLength", this.minLength);
			addNumber(out, "maxLength", this.maxLength);
			return out;
		},
		get allOpen(): boolean[] {
			const none: boolean[] = [];
			return none;
		},
	},
	on: {
		setOpen: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: span(
		{ class: "inline-flex items-center gap-1 schema-string" },
		span({ class: KIND }, "string"),
		badge("c-format", "format", "format"),
		badge("c-pattern", "pattern", "pattern"),
		badge("c-min", "minLabel", "minLength"),
		badge("c-max", "maxLabel", "maxLength"),
	),
	views: {
		format: leafFormat("schema-string", "string", [
			row("format", "format"),
			row("pattern", "pattern"),
			row("minLength", "minLength"),
			row("maxLength", "maxLength"),
		]),
	},
};

// number and integer are different types, so different components with the same shape.
export type SchemaNumber = {
	title: string;
	description: string;
	minimum: string;
	maximum: string;
	multipleOf: string;
	readonly minLabel: string;
	readonly maxLabel: string;
	readonly stepLabel: string;
	readonly toSchema: unknown;
	readonly allOpen: boolean[];
};
export const SchemaNumber = {
	implements: ["SchemaNode"],
	defaults: { title: "", description: "", minimum: "", maximum: "", multipleOf: "" },
	constraints: {
		minimum: { pattern: NUMERIC, check: "finiteText" },
		maximum: { pattern: NUMERIC, check: "finiteText" },
		multipleOf: { pattern: NUMERIC, check: "finiteText" },
	},
	queries: {
		get minLabel(): string {
			return `≥ ${this.minimum}`;
		},
		get maxLabel(): string {
			return `≤ ${this.maximum}`;
		},
		get stepLabel(): string {
			return `× ${this.multipleOf}`;
		},
		get toSchema(): unknown {
			const out = withNotes(this.title, this.description, { type: "number" });
			addNumber(out, "minimum", this.minimum);
			addNumber(out, "maximum", this.maximum);
			addNumber(out, "multipleOf", this.multipleOf);
			return out;
		},
		get allOpen(): boolean[] {
			const none: boolean[] = [];
			return none;
		},
	},
	on: {
		setOpen: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: numericMain("number"),
	views: { format: numericFormat("number") },
};

export type SchemaInteger = {
	title: string;
	description: string;
	minimum: string;
	maximum: string;
	multipleOf: string;
	readonly minLabel: string;
	readonly maxLabel: string;
	readonly stepLabel: string;
	readonly toSchema: unknown;
	readonly allOpen: boolean[];
};
export const SchemaInteger = {
	implements: ["SchemaNode"],
	defaults: { title: "", description: "", minimum: "", maximum: "", multipleOf: "" },
	constraints: {
		minimum: { pattern: NUMERIC, check: "finiteText" },
		maximum: { pattern: NUMERIC, check: "finiteText" },
		multipleOf: { pattern: NUMERIC, check: "finiteText" },
	},
	queries: {
		get minLabel(): string {
			return `≥ ${this.minimum}`;
		},
		get maxLabel(): string {
			return `≤ ${this.maximum}`;
		},
		get stepLabel(): string {
			return `× ${this.multipleOf}`;
		},
		get toSchema(): unknown {
			const out = withNotes(this.title, this.description, { type: "integer" });
			addNumber(out, "minimum", this.minimum);
			addNumber(out, "maximum", this.maximum);
			addNumber(out, "multipleOf", this.multipleOf);
			return out;
		},
		get allOpen(): boolean[] {
			const none: boolean[] = [];
			return none;
		},
	},
	on: {
		setOpen: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: numericMain("integer"),
	views: { format: numericFormat("integer") },
};

// A type with nothing to it but its name.
export type SchemaBoolean = {
	title: string;
	description: string;
	readonly toSchema: unknown;
	readonly allOpen: boolean[];
};
export const SchemaBoolean = {
	implements: ["SchemaNode"],
	defaults: { title: "", description: "" },
	queries: {
		get toSchema(): unknown {
			return withNotes(this.title, this.description, { type: "boolean" });
		},
		get allOpen(): boolean[] {
			const none: boolean[] = [];
			return none;
		},
	},
	on: {
		setOpen: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: span({ class: "text-info schema-boolean" }, "boolean"),
	views: { format: leafFormat("schema-boolean", "boolean", []) },
};

export type SchemaNull = {
	title: string;
	description: string;
	readonly toSchema: unknown;
	readonly allOpen: boolean[];
};
export const SchemaNull = {
	implements: ["SchemaNode"],
	defaults: { title: "", description: "" },
	queries: {
		get toSchema(): unknown {
			return withNotes(this.title, this.description, { type: "null" });
		},
		get allOpen(): boolean[] {
			const none: boolean[] = [];
			return none;
		},
	},
	on: {
		setOpen: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: span({ class: "text-info schema-null" }, "null"),
	views: { format: leafFormat("schema-null", "null", []) },
};

/** type: ["string", "null"]: several types, any of which will do. */
export type SchemaUnion = {
	title: string;
	description: string;
	types: string[];
	readonly toSchema: unknown;
	readonly allOpen: boolean[];
};
export const SchemaUnion = {
	implements: ["SchemaNode"],
	defaults: { title: "", description: "", types: [] },
	queries: {
		get toSchema(): unknown {
			return withNotes(this.title, this.description, { type: [...this.types] });
		},
		get allOpen(): boolean[] {
			const none: boolean[] = [];
			return none;
		},
	},
	on: {
		setOpen: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: span({ class: "inline-flex items-center flex-wrap gap-1 schema-union" }, TYPE_NAMES),
	views: {
		format: div(
			{ class: "schema-union" },
			div(
				{ class: "flex items-baseline gap-1 min-w-0 py-px" },
				span({ class: MUTED }, "one of"),
				TYPE_NAMES,
			),
			div({ class: BODY }, NOTE_TITLE, NOTE_DESCRIPTION),
		),
	},
};

// -- values -------------------------------------------------------------------------

export interface SchemaEnumNotifies {
	openSiblings(open: boolean): void;
}
/** enum: [...]: a closed set of values, shown as JSON. */
export type SchemaEnum = {
	title: string;
	description: string;
	values: JsonValue[];
	open: boolean;
	pager: SchemaPager | null;
	readonly caption: string;
	readonly toSchema: unknown;
	readonly allOpen: boolean[];
};
export const SchemaEnum = {
	implements: ["SchemaNode"],
	defaults: { title: "", description: "", values: [], open: true, pager: null },
	queries: {
		get caption(): string {
			return `enum (${this.values.length})`;
		},
		get toSchema(): unknown {
			return withNotes(this.title, this.description, { enum: this.values.map((v) => v.json) });
		},
		get allOpen(): boolean[] {
			return [this.open];
		},
	},
	loops: {
		page: {
			filter(key: number, item: JsonValue) {
				return this.pager === null || this.pager.shows(key);
			},
		},
	},
	on: {
		toggle: {
			changes: ["open"],
			run(next, [ctrlKey, metaKey, altKey]: [unknown, unknown, unknown], ctx) {
				const open = !this.open;
				const click = clickOf(ctrlKey, metaKey, altKey);
				if (click === "siblings") ctx.notify("openSiblings", [open]);
				else next.open = open;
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
			changes: ["open"],
			run(next, [open]: [boolean]) {
				next.open = open;
			},
		},
	},
	view: span(
		{ class: "schema-enum" },
		span({ class: LINE }, disclosure("one of", "text-info caption")),
		when(
			field("open"),
			span(
				{ class: `flex flex-col ${BODY}` },
				PAGER_SLOT,
				each(field("values"), span({ class: "py-px" }, renderIt()), "page"),
			),
			null,
		),
	),
	views: {
		format: div(
			{ class: "schema-enum" },
			div({ class: LINE }, disclosure(field("caption"), `${MUTED} caption`)),
			when(
				field("open"),
				div(
					{ class: `flex flex-col ${BODY} body` },
					NOTE_TITLE,
					NOTE_DESCRIPTION,
					PAGER_SLOT,
					each(field("values"), span({ class: "py-px" }, renderIt()), "page"),
				),
				null,
			),
		),
	},
};

/** const: x, exactly one value. */
export type SchemaConst = {
	title: string;
	description: string;
	value: JsonNull | JsonValue;
	readonly toSchema: unknown;
	readonly allOpen: boolean[];
};
export const SchemaConst = {
	implements: ["SchemaNode"],
	defaults: { title: "", description: "" },
	queries: {
		get toSchema(): unknown {
			return withNotes(this.title, this.description, { const: this.value.json });
		},
		get allOpen(): boolean[] {
			const none: boolean[] = [];
			return none;
		},
	},
	on: {
		setOpen: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: span(
		{ class: "flex items-baseline gap-1 min-w-0 schema-const" },
		span({ class: MUTED }, "="),
		render(field("value")),
	),
	views: {
		format: div(
			{ class: "schema-const" },
			div(
				{ class: "flex items-baseline gap-1 min-w-0 py-px" },
				span({ class: MUTED }, "const"),
				render(field("value")),
			),
			div({ class: BODY }, NOTE_TITLE, NOTE_DESCRIPTION),
		),
	},
};

/** $ref: a pointer to a schema declared elsewhere. */
export type SchemaRef = { target: string; readonly toSchema: unknown; readonly allOpen: boolean[] };
export const SchemaRef = {
	implements: ["SchemaNode"],
	defaults: { target: "" },
	queries: {
		get toSchema(): unknown {
			return { $ref: this.target };
		},
		get allOpen(): boolean[] {
			const none: boolean[] = [];
			return none;
		},
	},
	on: {
		setOpen: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: div(
		{ class: "flex items-baseline gap-1 min-w-0 py-px schema-ref" },
		span({ class: MUTED }, "$ref"),
		span(
			{
				class: "truncate inline-block align-bottom max-w-2xl text-warning ref",
				title: field("target"),
			},
			field("target"),
		),
	),
};

// -- combinators ----------------------------------------------------------------------

export interface SchemaAllOfNotifies {
	openSiblings(open: boolean): void;
}
/** allOf: every branch holds. */
export type SchemaAllOf = {
	title: string;
	description: string;
	branches: SchemaAnyNode[];
	open: boolean;
	pager: SchemaPager | null;
	readonly caption: string;
	readonly toSchema: unknown;
	readonly allOpen: boolean[];
};
export const SchemaAllOf = {
	implements: ["SchemaNode"],
	defaults: { title: "", description: "", branches: [], open: true, pager: null },
	queries: {
		get caption(): string {
			return `allOf (${this.branches.length})`;
		},
		get toSchema(): unknown {
			return withNotes(this.title, this.description, {
				allOf: this.branches.map((b) => b.toSchema),
			});
		},
		get allOpen(): boolean[] {
			return [this.open, ...this.branches.flatMap((b) => b.allOpen)];
		},
	},
	loops: {
		page: {
			filter(key: number, item: SchemaAnyNode) {
				return this.pager === null || this.pager.shows(key);
			},
		},
	},
	on: {
		toggle: {
			changes: ["open", "branches"],
			run(next, [ctrlKey, metaKey, altKey]: [unknown, unknown, unknown], ctx) {
				const open = !this.open;
				const click = clickOf(ctrlKey, metaKey, altKey);
				if (click === "deep") {
					next.open = open;
					next.branches = this.branches.map((b) => tutuca.apply(b, "setOpenDeep", open));
				} else if (click === "siblings") ctx.notify("openSiblings", [open]);
				else next.open = open;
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
			changes: ["open", "branches"],
			run(next, [open]: [boolean]) {
				next.open = open;
				next.branches = this.branches.map((b) => tutuca.apply(b, "setOpenDeep", open));
			},
		},
		openSiblings: {
			changes: ["branches"],
			run(next, [open]: [boolean], ctx) {
				next.branches = this.branches.map((b) => tutuca.apply(b, "setOpen", open));
				ctx.stopNext();
			},
		},
	},
	view: combinatorMain("schema-allof", "all of"),
	views: { format: combinatorFormat("schema-allof") },
};

export interface SchemaAnyOfNotifies {
	openSiblings(open: boolean): void;
}
/** anyOf: some branch holds. */
export type SchemaAnyOf = {
	title: string;
	description: string;
	branches: SchemaAnyNode[];
	open: boolean;
	pager: SchemaPager | null;
	readonly caption: string;
	readonly toSchema: unknown;
	readonly allOpen: boolean[];
};
export const SchemaAnyOf = {
	implements: ["SchemaNode"],
	defaults: { title: "", description: "", branches: [], open: true, pager: null },
	queries: {
		get caption(): string {
			return `anyOf (${this.branches.length})`;
		},
		get toSchema(): unknown {
			return withNotes(this.title, this.description, {
				anyOf: this.branches.map((b) => b.toSchema),
			});
		},
		get allOpen(): boolean[] {
			return [this.open, ...this.branches.flatMap((b) => b.allOpen)];
		},
	},
	loops: {
		page: {
			filter(key: number, item: SchemaAnyNode) {
				return this.pager === null || this.pager.shows(key);
			},
		},
	},
	on: {
		toggle: {
			changes: ["open", "branches"],
			run(next, [ctrlKey, metaKey, altKey]: [unknown, unknown, unknown], ctx) {
				const open = !this.open;
				const click = clickOf(ctrlKey, metaKey, altKey);
				if (click === "deep") {
					next.open = open;
					next.branches = this.branches.map((b) => tutuca.apply(b, "setOpenDeep", open));
				} else if (click === "siblings") ctx.notify("openSiblings", [open]);
				else next.open = open;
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
			changes: ["open", "branches"],
			run(next, [open]: [boolean]) {
				next.open = open;
				next.branches = this.branches.map((b) => tutuca.apply(b, "setOpenDeep", open));
			},
		},
		openSiblings: {
			changes: ["branches"],
			run(next, [open]: [boolean], ctx) {
				next.branches = this.branches.map((b) => tutuca.apply(b, "setOpen", open));
				ctx.stopNext();
			},
		},
	},
	view: combinatorMain("schema-anyof", "any of"),
	views: { format: combinatorFormat("schema-anyof") },
};

export interface SchemaOneOfNotifies {
	openSiblings(open: boolean): void;
}
/** oneOf: exactly one branch holds. */
export type SchemaOneOf = {
	title: string;
	description: string;
	branches: SchemaAnyNode[];
	open: boolean;
	pager: SchemaPager | null;
	readonly caption: string;
	readonly toSchema: unknown;
	readonly allOpen: boolean[];
};
export const SchemaOneOf = {
	implements: ["SchemaNode"],
	defaults: { title: "", description: "", branches: [], open: true, pager: null },
	queries: {
		get caption(): string {
			return `oneOf (${this.branches.length})`;
		},
		get toSchema(): unknown {
			return withNotes(this.title, this.description, {
				oneOf: this.branches.map((b) => b.toSchema),
			});
		},
		get allOpen(): boolean[] {
			return [this.open, ...this.branches.flatMap((b) => b.allOpen)];
		},
	},
	loops: {
		page: {
			filter(key: number, item: SchemaAnyNode) {
				return this.pager === null || this.pager.shows(key);
			},
		},
	},
	on: {
		toggle: {
			changes: ["open", "branches"],
			run(next, [ctrlKey, metaKey, altKey]: [unknown, unknown, unknown], ctx) {
				const open = !this.open;
				const click = clickOf(ctrlKey, metaKey, altKey);
				if (click === "deep") {
					next.open = open;
					next.branches = this.branches.map((b) => tutuca.apply(b, "setOpenDeep", open));
				} else if (click === "siblings") ctx.notify("openSiblings", [open]);
				else next.open = open;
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
			changes: ["open", "branches"],
			run(next, [open]: [boolean]) {
				next.open = open;
				next.branches = this.branches.map((b) => tutuca.apply(b, "setOpenDeep", open));
			},
		},
		openSiblings: {
			changes: ["branches"],
			run(next, [open]: [boolean], ctx) {
				next.branches = this.branches.map((b) => tutuca.apply(b, "setOpen", open));
				ctx.stopNext();
			},
		},
	},
	view: combinatorMain("schema-oneof", "exactly one of"),
	views: { format: combinatorFormat("schema-oneof") },
};

/** not: the one branch must not hold. */
export type SchemaNot = {
	title: string;
	description: string;
	schema: SchemaAnyNode;
	readonly toSchema: unknown;
	readonly allOpen: boolean[];
};
export const SchemaNot = {
	implements: ["SchemaNode"],
	defaults: { title: "", description: "" },
	queries: {
		get toSchema(): unknown {
			return withNotes(this.title, this.description, { not: this.schema.toSchema });
		},
		get allOpen(): boolean[] {
			return this.schema.allOpen;
		},
	},
	on: {
		/** JS's SchemaNot has no setOpen: a container's openSiblings passes it by. */
		setOpen: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
		setOpenDeep: {
			pure: true,
			changes: ["schema"],
			run(next, [open]: [boolean]) {
				next.schema = tutuca.apply(this.schema, "setOpenDeep", open);
			},
		},
		openSiblings: {
			changes: ["schema"],
			run(next, [open]: [boolean], ctx) {
				next.schema = tutuca.apply(this.schema, "setOpen", open);
				ctx.stopNext();
			},
		},
	},
	view: span(
		{ class: "flex items-baseline gap-1 min-w-0 schema-not" },
		span({ class: MUTED }, "not"),
		render(field("schema")),
	),
	views: {
		format: div(
			{ class: "schema-not" },
			div({ class: MUTED }, "not"),
			div({ class: BODY }, NOTE_TITLE, NOTE_DESCRIPTION, render(field("schema"))),
		),
	},
};

/** true, or {}: anything is valid. */
export type SchemaAny = { readonly toSchema: unknown; readonly allOpen: boolean[] };
export const SchemaAny = {
	implements: ["SchemaNode"],
	queries: {
		get toSchema(): unknown {
			const out: Out = {};
			return out;
		},
		get allOpen(): boolean[] {
			const none: boolean[] = [];
			return none;
		},
	},
	on: {
		setOpen: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: div({ class: `${NOTHING} schema-any` }, "anything"),
};

/** false: nothing is valid. */
export type SchemaNever = { readonly toSchema: unknown; readonly allOpen: boolean[] };
export const SchemaNever = {
	implements: ["SchemaNode"],
	queries: {
		get toSchema(): unknown {
			return false;
		},
		get allOpen(): boolean[] {
			const none: boolean[] = [];
			return none;
		},
	},
	on: {
		setOpen: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
		setOpenDeep: { pure: true, changes: [], run(next, [open]: [boolean]) {} },
	},
	view: div({ class: `${NOTHING} schema-never` }, "nothing"),
};
