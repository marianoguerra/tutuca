// components/data-views/index.js as a pure-tutuca module: JsonView shows JSON (or any text) as a
// tree or as raw text, with a copy button (it asks copyText, which the host answers); DataTable
// previews rows of objects with a pager. json.js's and table.js's helpers are module helpers
// here (the tree walk with a stack, as pure-js has no recursion; the date test without a regex).
//
// Not here (see the port report): List (its notifies are named by its name field, move_<name>,
// and a drop reads the target's box), defineAttrElement (a custom element), the pager as
// helpers other components spread in (a module can't share code with another module).

import { get, itemsOf, keysOf, kindOf, parseJson, range, toJson } from "tutuca/data";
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

const PAGE_SIZES = [5, 10, 25, 50, 100];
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
type Pending = { value: unknown; pointer: string; key: string; depth: number };
/** value as one row per node, depth first; the root's key is rootKey; at most MAX_ROWS rows.
 * JS walks it recursively; here a stack holds what's still to visit. */
function nodes(value: unknown, rootKey: string): TreeNode[] {
	const out: TreeNode[] = [];
	const stack: Pending[] = [{ value, pointer: "", key: rootKey, depth: 0 }];
	for (const _ of range(0, MAX_ROWS)) {
		const at = stack.pop();
		if (at === undefined) break;
		const v = at.value;
		const type = typeOf(v);
		const n = type === "array" ? itemsOf(v).length : type === "object" ? keysOf(v).length : 0;
		const shown =
			type === "array" ? `[${n} items]` : type === "object" ? `{${n} keys}` : toJson(v, 0);
		out.push({
			pointer: at.pointer,
			depth: at.depth,
			key: at.key,
			text: clip(shown, CLIP_AT),
			type,
			value: v,
		});
		const below: Pending[] = [];
		if (type === "array") {
			itemsOf(v).forEach((x, i) => {
				below.push({ value: x, pointer: `${at.pointer}/${i}`, key: `${i}`, depth: at.depth + 1 });
			});
		} else if (type === "object") {
			for (const k of keysOf(v)) {
				below.push({
					value: get(v, k),
					pointer: `${at.pointer}/${escapeToken(k)}`,
					key: k,
					depth: at.depth + 1,
				});
			}
		}
		for (const x of below.reverse()) stack.push(x);
	}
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

const DIGITS = "0123456789";
function digitsAt(s: string, from: number, n: number): boolean {
	const part = s.slice(from, from + n);
	return part.length === n && part.split("").every((c) => DIGITS.includes(c));
}
/** /^\d{4}-\d{2}(-\d{2})?([T ][\d:.]+Z?)?$/, without a regex. */
function isDateText(s: string): boolean {
	if (!digitsAt(s, 0, 4) || s.slice(4, 5) !== "-" || !digitsAt(s, 5, 2)) return false;
	let i = 7;
	if (s.slice(i, i + 1) === "-") {
		if (!digitsAt(s, i + 1, 2)) return false;
		i = i + 3;
	}
	if (i === s.length) return true;
	const sep = s.slice(i, i + 1);
	if (sep !== "T" && sep !== " ") return false;
	const rest = s.slice(i + 1);
	const time = rest.endsWith("Z") ? rest.slice(0, rest.length - 1) : rest;
	return (
		time.length > 0 && time.split("").every((c) => DIGITS.includes(c) || c === ":" || c === ".")
	);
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
/** A scalar as String writes it; a list's items joined by "," (one level: see the report). */
function cellText(v: unknown): string {
	if (v === null || v === undefined) return "";
	if (typeof v === "string") return v;
	if (typeof v === "number" || typeof v === "boolean") return String(v);
	if (kindOf(v) === "list") {
		return itemsOf(v)
			.map((x) => {
				if (x === null || x === undefined) return "";
				if (typeof x === "string") return x;
				if (typeof x === "number" || typeof x === "boolean") return String(x);
				return kindOf(x) === "list" ? toJson(x, 0) : "[object Object]";
			})
			.join(",");
	}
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

// -- the pager ----------------------------------------------------------------------

// The pager bar: first, previous, the rows shown, next, last, and ⚙ for the page size. It shows
// only when there are more rows than fit in a page.
const PAGER = when(
	field("hasPager"),
	div(
		{ class: "flex flex-wrap items-center gap-1 text-xs" },
		div(
			{ class: "join" },
			button(
				{
					class: "btn btn-xs join-item",
					title: "First page",
					disabled: field("noPrev"),
					"on:click": send("page_first"),
				},
				"«",
			),
			button(
				{
					class: "btn btn-xs join-item",
					title: "Previous page",
					disabled: field("noPrev"),
					"on:click": send("page_prev"),
				},
				"‹",
			),
			button(
				{
					class: "btn btn-xs join-item",
					title: "Next page",
					disabled: field("noNext"),
					"on:click": send("page_next"),
				},
				"›",
			),
			button(
				{
					class: "btn btn-xs join-item",
					title: "Last page",
					disabled: field("noNext"),
					"on:click": send("page_last"),
				},
				"»",
			),
		),
		span({ class: "px-2 opacity-70" }, field("pagerLabel")),
		span({ class: "flex-1" }),
		when(
			field("pagerOpen"),
			select(
				{
					class: "select select-xs select-bordered w-32",
					"aria-label": "Rows per page",
					value: field("pageSizeText"),
					"on:change": send("set_page_size", targetValue()),
				},
				each(field("pageSizes"), option({ value: field("value") }, field("label"))),
			),
			"",
		),
		button(
			{
				class: "btn btn-ghost btn-xs btn-circle",
				title: "Rows per page",
				"on:click": send("toggle_pager"),
			},
			"⚙",
		),
	),
	"",
);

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
		/** JS keeps JSON.parse's message as the error; parseJson only says it isn't JSON. */
		get parsed(): { value: unknown; error: string } {
			const value = parseJson(this.text);
			return { value, error: value === undefined ? "Not JSON" : "" };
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
			return Math.max(1, Math.ceil(this.pagerTotal / this.pageSize));
		},
		get pageNow(): number {
			return Math.min(this.page, this.pageCount - 1);
		},
		get pagedRows(): unknown[] {
			const start = this.pageNow * this.pageSize;
			return this.rows.slice(start, start + this.pageSize);
		},
		get pagerLabel(): string {
			const total = this.pagerTotal;
			if (total === 0) return "nothing";
			const start = this.pageNow * this.pageSize;
			return `${start + 1}–${Math.min(start + this.pageSize, total)} of ${total}`;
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
			return PAGE_SIZES.map((v) => ({ value: String(v), label: `${v} per page` }));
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
				const size = Number(text);
				if (!Number.isInteger(size) || size < 1) return;
				const first = this.pageNow * this.pageSize;
				next.pageSize = size;
				next.page = Math.floor(first / size);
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
