// The Renders demo's counter (demos/renders/examples/counter.js) as a pure-tutuca module: the
// landing page's counter with renders for every target.
//
// tutuca/view has no target tag builders (tui's box and text, js, md, ps, docx, llmContext,
// llmTools), so each target's tags are spelled with h(name, attrs, ...children), the element
// the target's builders make; what those builders check as they build (a tag's attrs and
// children, against the target's schema) is checked only as the target renders. llm's
// positional arguments are written as the attrs they stand for (Section's title, Fact's name and
// value, Tool's name and on:call). Its Choose/Case and Unless have no spelling: they are
// when() over two queries the JS doesn't have, isZero and the same isNegative.
//
// The page enables the targets (enableTargets(tuiTarget, jsTarget, ...)) before it loads this
// module, as the JS module does before its component() call.
import { button, div, field, h, send, span, when } from "tutuca/view";

// C.Name({ field: value, ... }): the code that makes a component in a state, with a scope's
// components, as a story's make does.
function make(name: string, property: unknown): unknown {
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
		h("arguments", {}, h("ObjectExpression", {}, h("properties", {}, property))),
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

export type Counter = {
	count: number;
	readonly isNegative: boolean;
	readonly magnitude: number;
	readonly isZero: boolean;
};

export const Counter = {
	// Fields are schemas: count is a number that starts at 0.
	defaults: { count: 0 },
	// A negative number in JavaScript is a minus before a positive literal.
	queries: {
		// -0 too, which prints as -0 (1 / -0 is -Infinity: pure-js has no Object.is).
		get isNegative(): boolean {
			return this.count < 0 || (this.count === 0 && 1 / this.count < 0);
		},
		get magnitude(): number {
			return Math.abs(this.count);
		},
		// Not in the JS: what its llm Case and Unless compare, { test: field("count"), is: 0 }.
		get isZero(): boolean {
			return this.count === 0;
		},
	},
	// The view is data: send("inc") is the message a click sends to this component.
	view: div(
		{ class: "flex items-center gap-3" },
		button({ class: "btn", "on:click": send("dec") }, "−"),
		span({ class: "text-2xl font-bold tabular-nums" }, field("count")),
		button({ class: "btn btn-primary", "on:click": send("inc") }, "+"),
	),
	renders: {
		// The same messages from a terminal: boxes instead of buttons, clicked or focused with Tab
		// and pressed with Enter.
		tui: h(
			"box",
			{ flexDirection: "row", gap: "1", alignItems: "center" },
			h(
				"box",
				{ borderStyle: "round", paddingX: "1", focusable: "true", "on:click": send("dec") },
				"−",
			),
			h("text", { bold: "true", color: "cyan" }, field("count")),
			h(
				"box",
				{ borderStyle: "round", paddingX: "1", focusable: "true", "on:click": send("inc") },
				"+",
			),
		),
		// C.Counter({ count: 3 }), the code that makes it with this count.
		js: make(
			"Counter",
			prop(
				"count",
				when(
					field("isNegative"),
					h(
						"UnaryExpression",
						{ operator: "-" },
						h("argument", {}, h("Literal", { value: field("magnitude") })),
					),
					h("Literal", { value: field("count") }),
				),
			),
		),
		// Count: **3**
		md: h("Paragraph", {}, "Count: ", h("Strong", {}, field("count"))),
		// A printed card, red below zero: points, from the page's bottom left.
		ps: h(
			"Page",
			{ width: 200, height: 120 },
			h("Rect", { x: 4, y: 4, width: 192, height: 112, stroke: "#999999" }),
			h("Text", { x: 100, y: 92, size: 11, align: "center", fill: "#666666" }, "COUNT"),
			h(
				"Text",
				{
					x: 100,
					y: 36,
					size: 40,
					align: "center",
					font: "Helvetica-Bold",
					fill: when(field("isNegative"), "#c0392b", "#222222"),
				},
				field("count"),
			),
		),
		// Count: 3, the count bold.
		docx: h("Paragraph", {}, "Count: ", h("Strong", {}, field("count"))),
		// What a model is told: the count, and what it means, by its sign.
		llmContext: h(
			"Section",
			{ title: "Counter" },
			h("Fact", { name: "Count", value: field("count") }),
			when(
				field("isZero"),
				h("Text", {}, "It's where it starts."),
				when(field("isNegative"), h("Hint", {}, "It's below zero; increment brings it back."), ""),
			),
		),
		// What a model can do: reset is offered only when there's something to reset.
		llmTools: h(
			"Tools",
			{},
			h("Tool", { name: "increment", "on:call": send("inc") }, "Add one to the count."),
			h("Tool", { name: "decrement", "on:call": send("dec") }, "Take one from the count."),
			when(
				field("isZero"),
				"",
				h("Tool", { name: "reset", "on:call": send("reset") }, "Set the count to 0."),
			),
		),
	},
	// Handlers change next, a draft of the new state; tutuca renders it.
	on: {
		inc: {
			run(next, []: []) {
				next.count += 1;
			},
		},
		dec: {
			run(next, []: []) {
				next.count -= 1;
			},
		},
		reset: {
			run(next, []: []) {
				next.count = 0;
			},
		},
	},
};
