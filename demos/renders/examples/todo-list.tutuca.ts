// The Renders demo's todo list (demos/renders/examples/todo-list.js) as a pure-tutuca module:
// the landing page's todo list with renders for every target.
//
// As in counter.tutuca.ts: each target's tags are spelled h(name, attrs, ...children) (tutuca/view
// has no target tag builders, so what they check as they build is checked as the target
// renders); llm's positional arguments are written as the attrs they stand for; When, Choose and
// Case are when() over queries the JS doesn't have (hasText, hasItems, allDone). The page enables
// the targets before it loads this module.
//
// Three messages more than the JS: llm's toolArg(param) has no spelling, so each tool sends the
// whole tool input (eventProperty("input")) to a message that reads its param: addTask (title),
// toggleTask and removeTask (index). The JS's add, toggle and remove do both, the form's and the
// tools'; here add, toggle and remove are the page's, as in site/examples/todo-list.tutuca.ts.
import { get } from "tutuca/data";
import {
	button,
	div,
	each,
	eventProperty,
	field,
	form,
	h,
	input,
	label,
	li,
	lookupBind,
	p,
	send,
	sourceKey,
	span,
	targetValue,
	ul,
	when,
} from "tutuca/view";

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

// Which task a tool is about: its index, each said with its title, so the model picks by what
// the user calls it and can only pick one that's there.
const whichTask = h(
	"Enum",
	{ name: "index" },
	"Which task.",
	each(
		field("items"),
		h("Option", { value: lookupBind("key") }, field("title"), when(field("done"), " (done)", "")),
	),
);

export type TodoList = {
	text: string;
	items: { title: string; done: boolean }[];
	readonly left: number;
	readonly isEmpty: boolean;
	readonly pageHeight: number;
	readonly leftY: number;
	readonly hasText: boolean;
	readonly hasItems: boolean;
	readonly allDone: boolean;
};

// add's work, the form's text or a tool's title: whether it added.
function added(items: { title: string; done: boolean }[], title: string): boolean {
	const text = title.trim();
	if (text === "") return false;
	items.push({ title: text, done: false });
	return true;
}

export const TodoList = {
	defaults: { text: "", items: [] },
	queries: {
		get left(): number {
			return this.items.filter((item) => !item.done).length;
		},
		get isEmpty(): boolean {
			return this.items.length === 0;
		},
		// The printed checklist's page: a row per item (one for "Nothing to do."), 22 points apart.
		get pageHeight(): number {
			return 130 + Math.max(1, this.items.length) * 22;
		},
		get leftY(): number {
			return -(104 + Math.max(1, this.items.length) * 22);
		},
		// Not in the JS: what its llm When and Case test.
		get hasText(): boolean {
			return this.text !== "";
		},
		get hasItems(): boolean {
			return this.items.length > 0;
		},
		get allDone(): boolean {
			return this.items.filter((item) => !item.done).length === 0;
		},
	},
	view: div(
		{ class: "flex max-w-sm flex-col gap-3" },
		form(
			{ class: "join", "on:submit+prevent": send("add") },
			// targetValue() is the input's value, sent with each keystroke.
			input({
				class: "input join-item",
				placeholder: "What needs doing?",
				value: field("text"),
				"on:input": send("setText", targetValue()),
			}),
			// h, not button: tutuca/view's button says type="button", this one submits the form.
			h("button", { class: "btn btn-primary join-item" }, "Add"),
		),
		when(
			field("isEmpty"),
			p({ class: "opacity-60" }, "Nothing to do."),
			ul(
				{ class: "flex flex-col gap-1" },
				// Inside the loop, field() reads the item; sourceKey() is its index.
				each(
					field("items"),
					li(
						{ class: "flex items-center gap-2" },
						label(
							{ class: "flex flex-1 items-center gap-2" },
							input({
								type: "checkbox",
								class: "checkbox checkbox-sm",
								checked: field("done"),
								"on:change": send("toggle", sourceKey()),
							}),
							span({}, field("title")),
						),
						button({ class: "btn btn-xs btn-ghost", "on:click": send("remove", sourceKey()) }, "✕"),
					),
				),
			),
		),
		p({ class: "text-sm opacity-60" }, field("left"), " left"),
	),
	// The same list in a terminal. Enter in the input submits it, as in a form; the [ ] and ✕
	// boxes take focus with Tab and a click, and Enter or space presses them.
	renders: {
		tui: h(
			"box",
			{ borderStyle: "round", borderText: "Todo", paddingX: "1", gap: "1", width: "48" },
			h(
				"box",
				{ flexDirection: "row", gap: "1", "on:submit": send("add") },
				h("input", {
					flexGrow: "1",
					placeholder: "What needs doing?",
					value: field("text"),
					"on:input": send("setText", targetValue()),
				}),
				h(
					"box",
					{ focusable: "true", bold: "true", color: "green", "on:click": send("add") },
					"[Add]",
				),
			),
			when(
				field("isEmpty"),
				h("text", { dim: "true" }, "Nothing to do."),
				// A scroll container: past six items it scrolls, by wheel, PageUp and PageDown, and to
				// what Tab focuses.
				h(
					"box",
					{ maxHeight: "6", overflowY: "auto", paddingRight: "1" },
					each(
						field("items"),
						h(
							"box",
							{ flexDirection: "row", gap: "1" },
							h(
								"box",
								{ focusable: "true", "on:click": send("toggle", sourceKey()) },
								when(field("done"), "[x]", "[ ]"),
							),
							h(
								"text",
								{ flexGrow: "1", dim: field("done"), strikethrough: field("done") },
								field("title"),
							),
							h(
								"box",
								{ focusable: "true", color: "red", "on:click": send("remove", sourceKey()) },
								"✕",
							),
						),
					),
				),
			),
			h("text", { dim: "true" }, field("left"), " left"),
		),
		// C.TodoList({ text: "", items: [{ title: "Buy milk", done: false }, ...] }): an item is a
		// record, an object in its array.
		js: make("TodoList", [
			literal("text"),
			prop(
				"items",
				h(
					"ArrayExpression",
					{},
					h(
						"elements",
						{},
						each(
							field("items"),
							h("ObjectExpression", {}, h("properties", {}, literal("title"), literal("done"))),
						),
					),
				),
			),
		]),
		// ## Todo, a task list item per item, and how many are left.
		md: h(
			"Root",
			{},
			h("Heading", { depth: 2 }, "Todo"),
			when(
				field("isEmpty"),
				h("Paragraph", {}, "Nothing to do."),
				h(
					"List",
					{},
					each(
						field("items"),
						h("ListItem", { checked: field("done") }, h("Paragraph", {}, field("title"))),
					),
				),
			),
			h("Paragraph", {}, field("left"), " left"),
		),
		// A checklist to print: a box per item, ticked when it's done, from the page's top.
		ps: h(
			"Page",
			{ width: 320, height: field("pageHeight") },
			h(
				"Group",
				{ x: 36, y: field("pageHeight") },
				h("Text", { x: 0, y: -52, size: 20, font: "Helvetica-Bold" }, "Todo"),
				when(
					field("isEmpty"),
					h("Text", { x: 0, y: -84, fill: "#666666" }, "Nothing to do."),
					h(
						"Group",
						{ y: -84, stepY: -22 },
						each(
							field("items"),
							h(
								"Group",
								{},
								h("Rect", { x: 0, y: -2, width: 12, height: 12, stroke: "#333333" }),
								when(
									field("done"),
									h(
										"Path",
										{ stroke: "#22aa77", lineWidth: 2, lineCap: "round", lineJoin: "round" },
										h("MoveTo", { x: 2, y: 4 }),
										h("LineTo", { x: 5, y: 1 }),
										h("LineTo", { x: 10, y: 9 }),
									),
									null,
								),
								h(
									"Text",
									{ x: 20, y: 0, fill: when(field("done"), "#888888", "#000000") },
									field("title"),
								),
							),
						),
					),
				),
				h("Text", { x: 0, y: field("leftY"), size: 10, fill: "#666666" }, field("left"), " left"),
			),
		),
		// A heading, a task per item, and how many are left.
		docx: h(
			"Section",
			{},
			h("Heading", { level: 1 }, "Todo"),
			when(
				field("isEmpty"),
				h("Paragraph", {}, "Nothing to do."),
				h(
					"List",
					{},
					each(field("items"), h("ListItem", { checked: field("done") }, field("title"))),
				),
			),
			h("Paragraph", {}, h("Emphasis", {}, field("left"), " left")),
		),
		// What a model is told: how many are left, the tasks (the first 20) and, by the state,
		// what's being typed and what would help next.
		llmContext: h(
			"Section",
			{ title: "Todo list" },
			h("Fact", { name: "Left", value: field("left") }),
			when(field("hasText"), h("Fact", { name: "Being typed", value: field("text") }), ""),
			h(
				"Items",
				{ max: 20, empty: "There are no tasks." },
				each(field("items"), h("Item", { done: field("done") }, field("title"))),
			),
			when(
				field("isEmpty"),
				h("Hint", {}, "Offer to add the first tasks."),
				when(field("allDone"), h("Hint", {}, "Everything is done."), ""),
			),
			when(
				field("hasText"),
				h("Hint", {}, "The user is typing a task: it isn't on the list yet."),
				"",
			),
		),
		// What a model can do: add always; toggle and remove only when there are tasks, and only
		// to the ones there are.
		llmTools: h(
			"Tools",
			{},
			h(
				"Tool",
				{ name: "add_task", "on:call": send("addTask", eventProperty("input")) },
				"Add a task to the list.",
				h("Str", { name: "title", minLength: 1 }, "What needs doing."),
			),
			when(
				field("hasItems"),
				h(
					"Tool",
					{ name: "toggle_task", "on:call": send("toggleTask", eventProperty("input")) },
					"Mark a task done, or not done.",
					whichTask,
				),
				"",
			),
			when(
				field("hasItems"),
				h(
					"Tool",
					{ name: "remove_task", "on:call": send("removeTask", eventProperty("input")) },
					"Remove a task from the list.",
					whichTask,
				),
				"",
			),
		),
	},
	on: {
		setText: {
			run(next, [text]: [string]) {
				next.text = text;
			},
		},
		// The form adds what's typed.
		add: {
			run(next, []: []) {
				if (added(next.items, this.text)) next.text = "";
			},
		},
		toggle: {
			run(next, [i]: [number]) {
				const item = next.items[i];
				if (item === undefined) return;
				item.done = !item.done;
			},
		},
		remove: {
			run(next, [i]: [number]) {
				next.items.splice(i, 1);
			},
		},
		// The tools': the title or index their input says, leaving what's typed.
		addTask: {
			run(next, [call]: [unknown]) {
				const title = get(call, "title");
				if (typeof title === "string") added(next.items, title);
			},
		},
		toggleTask: {
			run(next, [call]: [unknown]) {
				const i = get(call, "index");
				if (typeof i !== "number") return;
				const item = next.items[i];
				if (item === undefined) return;
				item.done = !item.done;
			},
		},
		removeTask: {
			run(next, [call]: [unknown]) {
				const i = get(call, "index");
				if (typeof i === "number") next.items.splice(i, 1);
			},
		},
	},
};
