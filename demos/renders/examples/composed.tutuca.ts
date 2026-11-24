// The Renders demo's cart (demos/renders/examples/composed.js) as a pure-tutuca module: the
// landing page's cart with renders for every target, nested: the cart's tui, js, md, ps, docx,
// llmContext and llmTools render each line's where it puts them, and a line's tools are the
// cart's, called on that line.
//
// As in counter.tutuca.ts: each target's tags are spelled h(name, attrs, ...children) (tutuca/view
// has no target tag builders, so what they check as they build is checked as the target
// renders); llm's positional arguments are written as the attrs they stand for; When is when().
// The page enables the targets before it loads this module.
//
// One message more than the JS: llm's toolArg("quantity") has no spelling, so the set-quantity
// tool sends the whole tool input (eventProperty("input")) to setQuantityInput, which reads its
// quantity; setQuantity itself is as the JS's.
import { get } from "tutuca/data";
import {
	button,
	div,
	eventProperty,
	field,
	h,
	renderEach,
	send,
	span,
	strong,
	when,
} from "tutuca/view";

// The invoice's columns: where the item starts, and where the quantity, price and subtotal end.
const ITEM = 0;
const QTY = 250;
const PRICE = 330;
const SUBTOTAL = 420;

// C.Name({ field: value, ... }): the code that makes a component in a state, with a scope's
// components, as a story's make does.
function make(name: string, properties: unknown[]): unknown {
	return h(
		"CallExpression",
		{},
		h(
			"callee",
			{},
			h(
				"MemberExpression",
				{},
				h("object", {}, h("Identifier", { name: "C" })),
				h("property", {}, h("Identifier", { name })),
			),
		),
		h("arguments", {}, h("ObjectExpression", {}, h("properties", {}, ...properties))),
	);
}
function prop(name: string, node: unknown): unknown {
	return h(
		"Property",
		{ kind: "init" },
		h("key", {}, h("Identifier", { name })),
		h("value", {}, node),
	);
}
// A field that's a string, a boolean or a number that can't be negative.
function literal(name: string): unknown {
	return prop(name, h("Literal", { value: field(name) }));
}
// A name as part of a tool's name, which can only have letters, digits, _ and -: the JS's
// .toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""), without regular expressions.
function slug(name: string): string {
	let out = "";
	let gap = false;
	for (const c of name.toLowerCase().split("")) {
		if ((c >= "a" && c <= "z") || (c >= "0" && c <= "9")) {
			if (gap && out !== "") out += "_";
			out += c;
			gap = false;
		} else gap = true;
	}
	return out;
}
// A right-aligned docx table cell.
function rightCell(children: unknown[]): unknown {
	return h("TableCell", {}, h("Paragraph", { align: "right" }, ...children));
}

export type Line = {
	name: string;
	price: number;
	quantity: number;
	readonly subtotal: string;
	readonly priceText: string;
	readonly quantityTool: string;
	readonly removeTool: string;
};
export interface LineNotifies {
	/** A line can't remove itself: it tells its parent, which owns the list. */
	removeLine(): void;
}

export const Line = {
	defaults: { name: "", price: 0, quantity: 1 },
	constraints: { price: { min: 0 }, quantity: { int: true, min: 0 } },
	queries: {
		get subtotal(): string {
			return (this.price * this.quantity).toFixed(2);
		},
		get priceText(): string {
			return this.price.toFixed(2);
		},
		// Each line's tools have its own names: a cart offers them all.
		get quantityTool(): string {
			return `set_${slug(this.name)}_quantity`;
		},
		get removeTool(): string {
			return `remove_${slug(this.name)}`;
		},
	},
	view: div(
		{ class: "flex items-center gap-3 rounded-box bg-base-200 p-2" },
		span({ class: "flex-1" }, field("name")),
		div(
			{ class: "join" },
			button({ class: "btn btn-sm join-item", "on:click": send("step", -1) }, "−"),
			span({ class: "btn btn-sm join-item pointer-events-none tabular-nums" }, field("quantity")),
			button({ class: "btn btn-sm join-item", "on:click": send("step", 1) }, "+"),
		),
		span({ class: "w-16 text-right tabular-nums" }, "$", field("subtotal")),
		button({ class: "btn btn-sm btn-ghost", "on:click": send("remove") }, "✕"),
	),
	renders: {
		// A row of the cart's box: Tab focuses − + and ✕, Enter or space presses them.
		tui: h(
			"box",
			{ flexDirection: "row", gap: "1" },
			h("text", { flexGrow: "1" }, field("name")),
			h("box", { focusable: "true", "on:click": send("step", -1) }, "[−]"),
			h("text", { bold: "true", color: "cyan" }, field("quantity")),
			h("box", { focusable: "true", "on:click": send("step", 1) }, "[+]"),
			h(
				"box",
				{ width: "8", flexDirection: "row", justifyContent: "flex-end" },
				h("text", {}, "$", field("subtotal")),
			),
			h("box", { focusable: "true", color: "red", "on:click": send("remove") }, "✕"),
		),
		// C.Line({ name: "Mug", price: 9.75, quantity: 1 }), in the cart's array.
		js: make("Line", [literal("name"), literal("price"), literal("quantity")]),
		// A row of the cart's table.
		md: h(
			"TableRow",
			{},
			h("TableCell", {}, field("name")),
			h("TableCell", {}, field("quantity")),
			h("TableCell", {}, "$", field("priceText")),
			h("TableCell", {}, "$", field("subtotal")),
		),
		// A row of the cart's invoice, at the y the cart's Group steps it to.
		ps: h(
			"Group",
			{},
			h("Text", { x: ITEM, y: 0 }, field("name")),
			h("Text", { x: QTY, y: 0, align: "right" }, field("quantity")),
			h("Text", { x: PRICE, y: 0, align: "right" }, "$", field("priceText")),
			h("Text", { x: SUBTOTAL, y: 0, align: "right" }, "$", field("subtotal")),
		),
		// A row of the cart's Word table.
		docx: h(
			"TableRow",
			{},
			h("TableCell", {}, field("name")),
			rightCell([field("quantity")]),
			rightCell(["$", field("priceText")]),
			rightCell(["$", field("subtotal")]),
		),
		// An item of the cart's list.
		llmContext: h(
			"Item",
			{},
			h("Strong", {}, field("name")),
			": ",
			field("quantity"),
			" × $",
			field("priceText"),
			" = $",
			field("subtotal"),
		),
		// A tool's name can be computed: one per line, and a call goes to this line, as a click
		// on its buttons does. remove notifies the cart, which takes it out.
		llmTools: h(
			"Tools",
			{},
			h(
				"Tool",
				{
					name: field("quantityTool"),
					"on:call": send("setQuantityInput", eventProperty("input")),
				},
				"Set the quantity of ",
				field("name"),
				" in the cart.",
				h("Int", { name: "quantity", min: 0 }, "How many; 0 keeps the line."),
			),
			h(
				"Tool",
				{ name: field("removeTool"), "on:call": send("remove") },
				"Take ",
				field("name"),
				" out of the cart.",
			),
		),
	},
	on: {
		step: {
			constraints: { by: { int: true } },
			run(next, [by]: [number]) {
				next.quantity = Math.max(0, this.quantity + by);
			},
		},
		setQuantity: {
			constraints: { quantity: { int: true, min: 0 } },
			run(next, [quantity]: [number]) {
				next.quantity = quantity;
			},
		},
		/** The set-quantity tool's call: its input, { quantity } (checked against its Int param). */
		setQuantityInput: {
			run(next, [input]: [unknown]) {
				const quantity = get(input, "quantity");
				if (typeof quantity === "number") next.quantity = quantity;
			},
		},
		remove: {
			run(next, [], ctx) {
				ctx.notify("removeLine", []);
			},
		},
	},
};

export type Cart = {
	lines: Line[];
	readonly total: string;
	readonly count: number;
	readonly isEmpty: boolean;
	readonly pageHeight: number;
	readonly totalY: number;
};

const HEADER = { x: 0, y: 0, size: 9, fill: "#666666" };
const GREY = { fill: "#eeeeee" };

export const Cart = {
	defaults: { lines: [] },
	queries: {
		get total(): string {
			return this.lines.reduce((sum, line) => sum + line.price * line.quantity, 0).toFixed(2);
		},
		get count(): number {
			return this.lines.reduce((sum, line) => sum + line.quantity, 0);
		},
		get isEmpty(): boolean {
			return this.lines.length === 0;
		},
		// The invoice's page: a row per line, 20 points apart, and the total under them.
		get pageHeight(): number {
			return 170 + this.lines.length * 20;
		},
		get totalY(): number {
			return -(118 + this.lines.length * 20);
		},
	},
	view: div(
		{ class: "flex max-w-md flex-col gap-2" },
		// Each line renders with its own view and handles its own messages.
		renderEach(field("lines")),
		div(
			{ class: "flex justify-between border-t border-base-300 pt-2" },
			span({}, field("count"), " items"),
			strong({}, "Total $", field("total")),
		),
	),
	// renderEach puts each line's render for the same target where it is: a NewExpression in the
	// array, a row in the table, an item in the list, its tools among the cart's.
	renders: {
		tui: h(
			"box",
			{ borderStyle: "round", borderText: "Cart", paddingX: "1", width: "56" },
			renderEach(field("lines")),
			h(
				"box",
				{ flexDirection: "row", justifyContent: "space-between" },
				h("text", { dim: "true" }, field("count"), " items"),
				h("text", { bold: "true" }, "Total $", field("total")),
			),
		),
		// C.Cart({ lines: [C.Line({ ... }), ...] }): each line's code in the array.
		js: make("Cart", [
			prop("lines", h("ArrayExpression", {}, h("elements", {}, renderEach(field("lines"))))),
		]),
		md: h(
			"Root",
			{},
			when(
				field("isEmpty"),
				h("Paragraph", {}, "The cart is empty."),
				h(
					"Table",
					{ align: ["left", "right", "right", "right"] },
					h(
						"TableRow",
						{},
						h("TableCell", {}, "Item"),
						h("TableCell", {}, "Qty"),
						h("TableCell", {}, "Price"),
						h("TableCell", {}, "Subtotal"),
					),
					renderEach(field("lines")),
					h(
						"TableRow",
						{},
						h("TableCell", {}, h("Strong", {}, "Total")),
						h("TableCell", {}, field("count")),
						h("TableCell", {}, ""),
						h("TableCell", {}, h("Strong", {}, "$", field("total"))),
					),
				),
			),
		),
		// An invoice: a header, each line's row, a rule and the total.
		ps: h(
			"Page",
			{ width: 480, height: field("pageHeight") },
			h(
				"Group",
				{ x: 30, y: field("pageHeight") },
				h("Text", { x: 0, y: -50, size: 20, font: "Helvetica-Bold" }, "Invoice"),
				when(
					field("isEmpty"),
					h("Text", { x: 0, y: -90, fill: "#666666" }, "The cart is empty."),
					h(
						"Group",
						{},
						h(
							"Group",
							{ y: -82 },
							h("Text", { ...HEADER, x: ITEM }, "ITEM"),
							h("Text", { ...HEADER, x: QTY, align: "right" }, "QTY"),
							h("Text", { ...HEADER, x: PRICE, align: "right" }, "PRICE"),
							h("Text", { ...HEADER, x: SUBTOTAL, align: "right" }, "SUBTOTAL"),
						),
						h("Line", { x1: 0, y1: -88, x2: SUBTOTAL, y2: -88, stroke: "#999999", lineWidth: 0.5 }),
						h("Group", { y: -106, stepY: -20 }, renderEach(field("lines"))),
					),
				),
				h(
					"Group",
					{ y: field("totalY") },
					h("Line", { x1: 0, y1: 14, x2: SUBTOTAL, y2: 14, stroke: "#333333" }),
					h("Text", { x: ITEM, y: 0, font: "Helvetica-Bold" }, field("count"), " items"),
					h(
						"Text",
						{ x: SUBTOTAL, y: 0, font: "Helvetica-Bold", align: "right" },
						"Total $",
						field("total"),
					),
				),
			),
		),
		// A Word table: a header row, each line's and the total's.
		docx: h(
			"Section",
			{},
			h("Heading", { level: 1 }, "Cart"),
			when(
				field("isEmpty"),
				h("Paragraph", {}, "The cart is empty."),
				h(
					"Table",
					{},
					h(
						"TableRow",
						{ header: true },
						h("TableCell", GREY, h("Strong", {}, "Item")),
						h("TableCell", GREY, h("Strong", {}, "Qty")),
						h("TableCell", GREY, h("Strong", {}, "Price")),
						h("TableCell", GREY, h("Strong", {}, "Subtotal")),
					),
					renderEach(field("lines")),
					h(
						"TableRow",
						{},
						h("TableCell", {}, h("Strong", {}, "Total")),
						rightCell([field("count")]),
						h("TableCell", {}),
						rightCell([h("Strong", {}, "$", field("total"))]),
					),
				),
			),
		),
		llmContext: h(
			"Section",
			{ title: "Cart" },
			h("Fact", { name: "Items", value: field("count") }),
			h("Fact", { name: "Total" }, "$", field("total")),
			h("Items", { empty: "The cart is empty." }, renderEach(field("lines"))),
			when(
				field("isEmpty"),
				h("Hint", {}, "There's nothing to change: the cart has no lines."),
				"",
			),
		),
		// The cart has no tools of its own: its lines' are its.
		llmTools: h("Tools", {}, renderEach(field("lines"))),
	},
	on: {
		// sourceKey is the index of the line the notification came from.
		removeLine: {
			sourceKey: { keyOf: "lines" },
			run(next, [], ctx) {
				if (ctx.sourceKey !== undefined) next.lines.splice(ctx.sourceKey, 1);
				ctx.stopNext();
			},
		},
	},
};
