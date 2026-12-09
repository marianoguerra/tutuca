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

import {
	always,
	book,
	byRole,
	byText,
	changes,
	clicks,
	holds,
	shows,
	story,
} from "../../dist/tutuca.test.js";

// Where it starts and what is done to it, as data: the Stories tab runs these.
export const counterBook = book("Counter", {
	// What holds of any run, written or not: exploring clicks at random and is held to it.
	rules: [
		always(
			changes(
				"a click moves the count by one",
				(before, after) => Math.abs(after.count - before.count) === 1,
			),
		),
	],
	// Exploring stops where a count further from zero tells nothing new.
	bounds: holds("the count is within three of zero", (root) => Math.abs(root.count) <= 3),
	// Every message it takes is handled by some run.
	cover: "messages",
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
		.count { min-width: 2ch; text-align: center; font-weight: 600; font-variant-numeric: tabular-nums; }
		button { width: 2.5rem; height: 2.5rem; padding: 0; }
	`,
};
