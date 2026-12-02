// A counter. What a component is, is said first: its name, what it holds (its model) and the
// messages it takes. Then how it does it: a handler for each message, and a view, a function
// of what it reads. The default export is what a playground shows; app() takes the same, and
// a container.
import { component, messages, Schema } from "../../dist/tutuca.full.js";

const Msg = messages({ inc: {}, dec: {} });

export const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: Schema.Number }),
	messages: Msg,
}).make({
	on: {
		inc: (draft) => {
			draft.count += 1;
		},
		dec: (draft) => {
			draft.count -= 1;
		},
	},
	view: (h, m) =>
		h.div(
			{ class: "counter" },
			h.button({ "on:click": Msg.dec() }, "-"),
			h.span({ class: "count" }, m.count),
			h.button({ "on:click": Msg.inc() }, "+"),
		),
});

import { book, byRole, byText, clicks, shows, story } from "../../dist/tutuca.test.js";

// Where it starts and what is done to it, as data: the Stories tab runs these.
export const counterBook = book("Counter", {
	stories: [
		story("starts at zero", {
			make: () => counterSpec.make(),
			acts: [shows(byText("0"))],
		}),
		story("plus adds one, minus takes one", {
			make: () => counterSpec.make(),
			acts: [
				clicks(byRole("button", "+")),
				clicks(byRole("button", "+")),
				shows(byText("2")),
				clicks(byRole("button", "-")),
				shows(byText("1")),
			],
		}),
	],
});

export default {
	root: counterSpec.make(),
	specs: [counterSpec],
	book: counterBook,
	styles: `
		.counter { display: flex; gap: 0.75rem; align-items: center; font-size: 1.5rem; }
		.count { min-width: 2ch; text-align: center; font-variant-numeric: tabular-nums; }
		button { font: inherit; width: 2.2rem; height: 2.2rem; cursor: pointer; }
	`,
};
