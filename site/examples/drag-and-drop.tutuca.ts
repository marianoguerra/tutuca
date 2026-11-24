// The drag-and-drop example as a pure-tutuca module: a filtered list of planets, each dragged
// onto another to move it there, after it when the drop lands on its lower half: dropHalf()
// says which, read by the page as the drop arrives, so the handler never measures the page.
import {
	div,
	dragKey,
	dropHalf,
	each,
	field,
	input,
	li,
	lookupBind,
	send,
	sourceKey,
	targetValue,
	ul,
} from "tutuca/view";

export type Planets = { query: string; items: string[] };

export const Planets = {
	defaults: { query: "", items: [] },
	loops: {
		matching: {
			filter(key: number, item: string): boolean {
				return item.toLowerCase().includes(this.query.toLowerCase());
			},
		},
	},
	view: div(
		{ class: "flex max-w-xs flex-col gap-3" },
		input({
			type: "search",
			class: "input",
			placeholder: "Filter",
			value: field("query"),
			"on:input": send("setQuery", targetValue()),
		}),
		ul(
			{ class: "flex flex-col gap-1" },
			each(
				field("items"),
				li(
					{
						class:
							"cursor-grab rounded-box border border-base-300 px-3 py-2 data-[dragging]:opacity-40 data-[draggingover=planet]:border-primary",
						draggable: "true",
						"data-dragtype": "planet",
						"on:drop": send("move", dragKey(), sourceKey(), dropHalf()),
					},
					lookupBind("value"),
				),
				"matching",
			),
		),
	),
	on: {
		setQuery: {
			run(next, [query]: [string]) {
				next.query = query;
			},
		},
		// from is null when what was dropped didn't come from this list.
		move: {
			constraints: { from: { keyOf: "items" }, to: { keyOf: "items" } },
			run(next, [from, to, half]: [number | null, number, "before" | "after"]) {
				if (from === null || from === to) return;
				const [item] = next.items.splice(from, 1);
				if (item === undefined) return;
				const at = from < to ? to - 1 : to;
				next.items.splice(at + (half === "after" ? 1 : 0), 0, item);
			},
		},
	},
};
