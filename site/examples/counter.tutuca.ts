// The counter example as a pure-tutuca module: the same component, loadable in tutuca JS
// (componentModule) and compiled to wasm by tutuca-wasm.
import { button, div, field, send, span } from "tutuca/view";

export type Counter = { count: number };

export const Counter = {
	// Fields are schemas: count is a number that starts at 0.
	defaults: { count: 0 },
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
	},
	// The view is data: send("inc") is the message a click sends to this component.
	view: div(
		{ class: "flex items-center gap-3" },
		button({ class: "btn", "on:click": send("dec") }, "−"),
		span({ class: "text-2xl font-bold tabular-nums" }, field("count")),
		button({ class: "btn btn-primary", "on:click": send("inc") }, "+"),
	),
};
