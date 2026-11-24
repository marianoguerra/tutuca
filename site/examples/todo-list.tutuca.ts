// The todo-list example as a pure-tutuca module: a form adds items, each a record (not a
// component), checked and removed by its index.
import {
	button,
	div,
	each,
	field,
	form,
	h,
	input,
	label,
	li,
	p,
	send,
	sourceKey,
	span,
	targetValue,
	ul,
	when,
} from "tutuca/view";

export type TodoList = {
	text: string;
	items: { title: string; done: boolean }[];
	readonly left: number;
	readonly isEmpty: boolean;
};

export const TodoList = {
	defaults: { text: "", items: [] },
	queries: {
		get left(): number {
			return this.items.filter((item) => !item.done).length;
		},
		get isEmpty(): boolean {
			return this.items.length === 0;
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
	on: {
		setText: {
			run(next, [text]: [string]) {
				next.text = text;
			},
		},
		add: {
			run(next, []: []) {
				const text = this.text.trim();
				if (text === "") return;
				next.items.push({ title: text, done: false });
				next.text = "";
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
	},
};
