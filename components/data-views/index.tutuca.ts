// components/data-views/index.js as a pure-tutuca module: JsonView shows JSON (or any text) as a
// tree or as raw text, with a copy button (it asks copyText, which the host answers); DataTable
// previews rows of objects with a pager. json.js's and table.js's helpers are module helpers
// here; the pager's are pager.tutuca.ts's, imported for their values.
//
// Not here (see the port report): List (its notifies are named by its name field, move_<name>,
// and pure-tutuca's notify names are literal) and defineAttrElement (a custom element).

import { get, itemsOf, keysOf, kindOf, matches, parseJsonResult, toJson } from "tutuca/data";
import {
	button,
	div,
	each,
	eventProperty,
	field,
	option,
	p,
	pre,
	select,
	send,
	sourceKey,
	span,
	table,
	targetValue,
	tbody,
	td,
	textarea,
	th,
	thead,
	tr,
	when,
} from "tutuca/view";
import {
	PAGER,
	pageCountOf,
	pageKeeping,
	pageNowOf,
	pagerLabelOf,
	pageSizeOf,
	pageSizeOptions,
} from "./pager.tutuca.ts";

// The most rows a tree shows.
const MAX_ROWS = 1500;
const CLIP_AT = 80;

// -- json.js ----------------------------------------------------------------------

/** What a JSON value is, by JSON's names. */
function typeOf(v: unknown): string {
	const kind = kindOf(v);
	return kind === "list" ? "array" : kind;
}
function clip(s: string, n: number): string {
	return s.length > n ? `${s.slice(0, n)}…` : s;
}
/** A key as a pointer's reference token: ~ written ~0 and / written ~1. */
function escapeToken(key: string): string {
	return key.replaceAll("~", "~0").replaceAll("/", "~1");
}
type TreeNode = {
	pointer: string;
	depth: number;
	key: string;
	text: string;
	type: string;
	value: unknown;
};
/** value as one row per node, depth first, into out; at most MAX_ROWS rows. */
function walk(v: unknown, pointer: string, key: string, depth: number, out: TreeNode[]): void {
	if (out.length >= MAX_ROWS) return;
	const type = typeOf(v);
	const n = type === "array" ? itemsOf(v).length : type === "object" ? keysOf(v).length : 0;
	const shown =
		type === "array" ? `[${n} items]` : type === "object" ? `{${n} keys}` : toJson(v, 0);
	out.push({ pointer, depth, key, text: clip(shown, CLIP_AT), type, value: v });
	if (type === "array") {
		let i = 0;
		for (const x of itemsOf(v)) {
			walk(x, `${pointer}/${i}`, `${i}`, depth + 1, out);
			i = i + 1;
		}
	} else if (type === "object") {
		for (const k of keysOf(v)) walk(get(v, k), `${pointer}/${escapeToken(k)}`, k, depth + 1, out);
	}
}
/** value as one row per node, depth first; the root's key is rootKey. */
function nodes(value: unknown, rootKey: string): TreeNode[] {
	const out: TreeNode[] = [];
	walk(value, "", rootKey, 0, out);
	return out;
}
/** The style of a tree row at depth. */
function indent(depth: number, step: number): string {
	return `padding-left: ${depth * step}rem`;
}
function typeClass(type: string): string {
	if (type === "string") return "text-success";
	if (type === "number") return "text-info";
	if (type === "boolean") return "text-warning";
	if (type === "null" || type === "array" || type === "object") return "opacity-60";
	return "";
}
/** The parent's pointer. */
function parentOf(pointer: string): string {
	return pointer.slice(0, pointer.lastIndexOf("/"));
}

// -- table.js ---------------------------------------------------------------------

function isDateText(s: string): boolean {
	return matches(s, "^\\d{4}-\\d{2}(-\\d{2})?([T ][\\d:.]+Z?)?$");
}
/** A value's column type: integer, number, date (ISO-looking text), string, boolean, object. */
function cellType(v: unknown): string | null {
	if (v === null || v === undefined) return null;
	if (typeof v === "number") return Number.isInteger(v) ? "integer" : "number";
	if (typeof v === "string") return isDateText(v) ? "date" : "string";
	return typeof v === "boolean" ? "boolean" : "object";
}
type Column = { name: string; type: string };
/** [{ name, type }] in the order columns first appear; "mixed" or "empty" when no one type fits. */
function columnsOf(rows: readonly unknown[]): Column[] {
	const seen: { name: string; types: string[] }[] = [];
	for (const row of rows) {
		for (const k of keysOf(row)) {
			let col = seen.find((c) => c.name === k);
			if (col === undefined) {
				col = { name: k, types: [] };
				seen.push(col);
			}
			const type = cellType(get(row, k));
			if (type !== null && !col.types.includes(type)) col.types.push(type);
		}
	}
	return seen.map((c) => {
		const ts = c.types;
		if (ts.length === 2 && ts.includes("integer") && ts.includes("number"))
			return { name: c.name, type: "number" };
		const only = ts[0];
		return {
			name: c.name,
			type: ts.length === 0 || only === undefined ? "empty" : ts.length === 1 ? only : "mixed",
		};
	});
}
/** v as String writes it: a list's items, each the same way, joined by ",". */
function cellText(v: unknown): string {
	if (v === null || v === undefined) return "";
	if (typeof v === "string") return v;
	if (typeof v === "number" || typeof v === "boolean") return String(v);
	if (kindOf(v) === "list")
		return itemsOf(v)
			.map((x) => cellText(x))
			.join(",");
	return "[object Object]";
}
/** Rows as preview rows for a view: [{ cells: [{ text }] }], the first n. */
function previewRows(
	rows: readonly unknown[],
	columns: readonly Column[],
	n: number,
): { cells: { text: string }[] }[] {
	return rows
		.slice(0, n)
		.map((r) => ({ cells: columns.map((c) => ({ text: cellText(get(r, c.name)) })) }));
}

// -- JsonView -----------------------------------------------------------------------

export interface JsonViewNotifies {
	/** An edit of the raw text, with [id, text], when on is "json_edited" (see the report). */
	json_edited(id: string, text: string): void;
}
export interface JsonViewAsks {
	copyText(text: string): unknown;
}
type TreeRow = {
	pointer: string;
	key: string;
	text: string;
	style: string;
	toggle: string;
	cls: string;
};

/** JSON text (or any text: when it isn't JSON, only the raw view is offered) as a tree or raw,
 * with a copy button. Editable ones edit the raw text and notify on with [id, text]. */
export type JsonView = {
	id: string;
	label: string;
	text: string;
	mode: "tree" | "raw";
	editable: boolean;
	/** false: plain text (no tree, no JSON errors), still with Copy. */
	json: boolean;
	on: string;
	rows: number;
	/** The pointers of the folded nodes. */
	collapsed: string[];
	copied: boolean;
	readonly parsed: { value: unknown; error: string };
	readonly isJson: boolean;
	readonly error: string;
	readonly hasError: boolean;
	readonly showTree: boolean;
	readonly showRawEditor: boolean;
	readonly showRawText: boolean;
	readonly hasLabel: boolean;
	readonly showRaw: boolean;
	readonly copyLabel: string;
	readonly treeRows: TreeRow[];
};
export const JsonView = {
	// The cls of its tree's nodes.
	meta: {
		"https://tutuca.dev/meta/classes": {
			classes: "text-success text-info text-warning opacity-60 opacity-60 opacity-60",
		},
	},
	defaults: {
		id: "",
		label: "",
		text: "",
		mode: "tree",
		editable: false,
		json: true,
		on: "json_edited",
		rows: 10,
		collapsed: [],
		copied: false,
	},
	constraints: { rows: { int: true, min: 1 } },
	queries: {
		get parsed(): { value: unknown; error: string } {
			const r = parseJsonResult(this.text);
			return r.err !== undefined ? { value: undefined, error: r.err } : { value: r.ok, error: "" };
		},
		get isJson(): boolean {
			return this.json && this.parsed.error === "";
		},
		get error(): string {
			return this.json && this.editable && this.text.trim() !== "" ? this.parsed.error : "";
		},
		get hasError(): boolean {
			return this.error !== "";
		},
		get showTree(): boolean {
			return this.mode === "tree" && this.isJson;
		},
		get showRawEditor(): boolean {
			return !this.showTree && this.editable;
		},
		get showRawText(): boolean {
			return !this.showTree && !this.editable;
		},
		get hasLabel(): boolean {
			return this.label !== "";
		},
		get showRaw(): boolean {
			return !this.showTree;
		},
		get copyLabel(): string {
			return this.copied ? "Copied" : "Copy";
		},
		/** The tree's rows, without what folded nodes hide. */
		get treeRows(): TreeRow[] {
			const none: TreeRow[] = [];
			if (!this.isJson) return none;
			const folded = this.collapsed;
			return nodes(this.parsed.value, "$")
				.filter((n) => !folded.some((f) => n.pointer !== f && n.pointer.startsWith(`${f}/`)))
				.map((n) => {
					const container = n.type === "array" || n.type === "object";
					const isFolded = folded.includes(n.pointer);
					return {
						pointer: n.pointer,
						key: n.key,
						text: n.text,
						style: indent(n.depth, 1),
						toggle: container ? (isFolded ? "▸" : "▾") : " ",
						cls: typeClass(n.type),
					};
				});
		},
	},
	on: {
		/** What its holder may change: the text it shows, and its label. */
		set_text: {
			pure: true,
			changes: ["text"],
			run(next, [value]: [string]) {
				next.text = value;
			},
		},
		set_label: {
			pure: true,
			changes: ["label"],
			run(next, [value]: [string]) {
				next.label = value;
			},
		},
		show: {
			pure: true,
			changes: ["mode"],
			run(next, [value]: ["tree" | "raw"]) {
				next.mode = value;
			},
		},
		/** A click on a tree row folds or unfolds it; with Ctrl (Cmd on a Mac) its siblings that
		 * have children do the same. The keys come as args (JS reads ctx.event). */
		fold: {
			changes: ["collapsed"],
			constraints: { i: { int: true, min: 0 } },
			run(next, [i, ctrlKey, metaKey]: [number, unknown, unknown]) {
				const row = this.treeRows[i];
				if (row === undefined || row.toggle === " ") return;
				const folding = !this.collapsed.includes(row.pointer);
				const all = ctrlKey === true || metaKey === true;
				const parent = parentOf(row.pointer);
				let targets = all
					? nodes(this.parsed.value, "$")
							.filter((n) => (n.type === "array" || n.type === "object") && n.pointer !== "")
							.filter((n) => parentOf(n.pointer) === parent)
							.map((n) => n.pointer)
					: [row.pointer];
				if (row.pointer === "") targets = [""];
				const kept = this.collapsed.filter((c) => !targets.includes(c));
				next.collapsed = folding ? [...kept, ...targets] : kept;
			},
		},
		edit: {
			changes: ["text"],
			run(next, [text]: [string], ctx) {
				next.text = text;
				if (this.on === "json_edited") ctx.notify("json_edited", [this.id, text]);
			},
		},
		copy: {
			changes: [],
			run(next, [], ctx) {
				ctx.ask("copyText", [this.text]);
			},
		},
	},
	answers: {
		copyText: {
			ok(next, [result]: [unknown], ctx) {
				next.copied = true;
			},
			error(next, [error]: [unknown], ctx) {
				next.copied = false;
			},
			unhandled(next, [], ctx) {},
		},
	},
	view: div(
		{ class: "flex min-w-0 flex-col gap-1" },
		div(
			{ class: "flex items-center gap-2" },
			when(
				field("hasLabel"),
				span({ class: "text-xs font-semibold uppercase opacity-60" }, field("label")),
				"",
			),
			span({ class: "flex-1" }),
			when(
				field("isJson"),
				div(
					{ class: "join", role: "group", "aria-label": "Show" },
					button(
						{
							type: "button",
							class: when(
								field("showTree"),
								"btn btn-xs join-item btn-active",
								"btn btn-xs join-item",
							),
							"aria-pressed": field("showTree"),
							"on:click": send("show", "tree"),
						},
						"Tree",
					),
					button(
						{
							type: "button",
							class: when(
								field("showRaw"),
								"btn btn-xs join-item btn-active",
								"btn btn-xs join-item",
							),
							"aria-pressed": field("showRaw"),
							"on:click": send("show", "raw"),
						},
						"Raw",
					),
				),
				"",
			),
			button(
				{ class: "btn btn-xs btn-ghost", title: "Copy to the clipboard", "on:click": send("copy") },
				field("copyLabel"),
			),
		),
		when(
			field("showTree"),
			div(
				{ class: "max-h-96 overflow-auto rounded bg-base-200 p-2 font-mono text-xs" },
				each(
					field("treeRows"),
					div(
						{
							class: "flex cursor-default gap-1 whitespace-nowrap hover:bg-base-300",
							style: field("style"),
							"on:click": send(
								"fold",
								sourceKey(),
								eventProperty("ctrlKey"),
								eventProperty("metaKey"),
							),
						},
						span({ class: "w-3 opacity-60" }, field("toggle")),
						span({ class: "font-semibold" }, field("key")),
						span({ class: "opacity-60" }, ":"),
						span({ class: field("cls") }, field("text")),
					),
				),
			),
			"",
		),
		when(
			field("showRawEditor"),
			textarea({
				class: "textarea textarea-bordered max-h-96 w-full font-mono text-xs",
				rows: field("rows"),
				spellcheck: "false",
				"aria-label": field("label"),
				value: field("text"),
				"on:input": send("edit", targetValue()),
			}),
			"",
		),
		when(
			field("showRawText"),
			pre(
				{
					class:
						"max-h-96 overflow-auto whitespace-pre-wrap break-all rounded bg-base-200 p-2 font-mono text-xs",
				},
				field("text"),
			),
			"",
		),
		when(field("hasError"), p({ class: "text-xs text-error" }, field("error")), ""),
	),
};

// -- DataTable ----------------------------------------------------------------------

/** A table's first rows, with each column's name and type. */
export type DataTable = {
	id: string;
	kind: "table" | "csv";
	rows: unknown[];
	delimiter: string;
	/** Changed since it was opened, so encode writes it back. */
	edited: boolean;
	page: number;
	pageSize: number;
	pagerOpen: boolean;
	readonly pagerTotal: number;
	readonly pageCount: number;
	readonly pageNow: number;
	readonly pagedRows: unknown[];
	readonly pagerLabel: string;
	readonly noPrev: boolean;
	readonly noNext: boolean;
	readonly hasPager: boolean;
	readonly pageSizes: { value: string; label: string }[];
	readonly pageSizeText: string;
	readonly columns: Column[];
	readonly label: string;
	readonly previewRows: { cells: { text: string }[] }[];
};
export const DataTable = {
	defaults: {
		id: "",
		kind: "table",
		rows: [],
		delimiter: ",",
		edited: false,
		page: 0,
		pageSize: 10,
		pagerOpen: false,
	},
	constraints: { page: { int: true, min: 0 }, pageSize: { int: true, min: 1 } },
	queries: {
		get pagerTotal(): number {
			return this.rows.length;
		},
		get pageCount(): number {
			return pageCountOf(this.pagerTotal, this.pageSize);
		},
		get pageNow(): number {
			return pageNowOf(this.page, this.pageCount);
		},
		get pagedRows(): unknown[] {
			const start = this.pageNow * this.pageSize;
			return this.rows.slice(start, start + this.pageSize);
		},
		get pagerLabel(): string {
			return pagerLabelOf(this.pageNow, this.pageSize, this.pagerTotal);
		},
		get noPrev(): boolean {
			return this.pageNow === 0;
		},
		get noNext(): boolean {
			return this.pageNow >= this.pageCount - 1;
		},
		get hasPager(): boolean {
			return this.pagerTotal > this.pageSize;
		},
		get pageSizes(): { value: string; label: string }[] {
			return pageSizeOptions();
		},
		get pageSizeText(): string {
			return String(this.pageSize);
		},
		get columns(): Column[] {
			return columnsOf(this.rows);
		},
		get label(): string {
			return `${this.kind} · ${this.rows.length} rows`;
		},
		get previewRows(): { cells: { text: string }[] }[] {
			return previewRows(this.pagedRows, this.columns, this.pageSize);
		},
	},
	on: {
		page_first: {
			changes: ["page"],
			run(next, []: []) {
				next.page = 0;
			},
		},
		page_prev: {
			changes: ["page"],
			run(next, []: []) {
				next.page = Math.max(0, this.pageNow - 1);
			},
		},
		page_next: {
			changes: ["page"],
			run(next, []: []) {
				next.page = Math.min(this.pageCount - 1, this.pageNow + 1);
			},
		},
		page_last: {
			changes: ["page"],
			run(next, []: []) {
				next.page = this.pageCount - 1;
			},
		},
		toggle_pager: {
			changes: ["pagerOpen"],
			run(next, []: []) {
				next.pagerOpen = !this.pagerOpen;
			},
		},
		/** Keeps the first row on the page shown. */
		set_page_size: {
			changes: ["pageSize", "page"],
			run(next, [text]: [string]) {
				const size = pageSizeOf(text);
				if (size === null) return;
				next.pageSize = size;
				next.page = pageKeeping(this.pageNow, this.pageSize, size);
			},
		},
		/** New rows from its holder: an edit, so encode writes them back. */
		set_rows: {
			pure: true,
			changes: ["rows", "edited"],
			run(next, [rows]: [unknown[]]) {
				next.rows = rows;
				next.edited = true;
			},
		},
	},
	view: div(
		{ class: "flex flex-col gap-1 rounded-box border border-base-300 p-2" },
		div(
			{ class: "flex items-center gap-2" },
			span({ class: "font-mono font-semibold" }, field("id")),
			span({ class: "badge badge-ghost badge-sm" }, field("label")),
		),
		PAGER,
		div(
			{ class: "max-h-96 overflow-auto" },
			table(
				{ class: "table table-xs table-pin-rows" },
				thead(
					tr(
						each(
							field("columns"),
							th(span(field("name")), " ", span({ class: "opacity-50" }, field("type"))),
						),
					),
				),
				tbody(each(field("previewRows"), tr(each(field("cells"), td(field("text")))))),
			),
		),
	),
};

export const hostAsks = ["copyText"];
