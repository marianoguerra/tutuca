// Composition comparison, 01: a component. The challenges are Ty Overby's, who solves each in
// Bonsai, Elm and React: https://tyoverby.com/composition-comparison/ and
// https://github.com/TyOverby/composition-comparison. These four files are tutuca's answers.
//
// A counter with a label, that counts by a step, 1 unless it is made with another. There is no
// state to lift out of it: a counter is what it holds, and whoever holds a counter holds its
// state. Elm splits it into init, update and view; React keeps it in a reducer above it.
import { component, messages, Schema } from "../../dist/tutuca.full.js";

const Msg = messages({ inc: {}, dec: {} });

export const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({
		label: Schema.String,
		count: Schema.Int,
		by: Schema.Int.annotate({ default: 1 }),
	}),
	messages: Msg,
}).make({
	on: {
		inc: (draft) => {
			draft.count += draft.by;
		},
		dec: (draft) => {
			draft.count -= draft.by;
		},
	},
	view: (h, m) =>
		h.div(
			{ class: "counter" },
			h.span({ class: "label" }, m.label),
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
	canAlways,
	changes,
	clicks,
	has,
	holds,
	shows,
	story,
} from "../../dist/tutuca.test.js";

export const counterBook = book("Counter", {
	// What holds of a counter whatever is clicked, and of every counter the other three files hold.
	rules: [
		always(
			changes(
				"a click moves the count by one step, and nothing else",
				(before, after) =>
					Math.abs(after.count - before.count) === Math.abs(after.by) &&
					after.by === before.by &&
					after.label === before.label,
			),
		),
		canAlways(has({ count: 0 })),
	],
	// Exploring stops three steps from zero: further counts tell nothing new.
	bounds: holds(
		"the count is within three steps of zero",
		(root) => Math.abs(root.count) <= 3 * Math.abs(root.by),
	),
	cover: "messages",
	stories: [
		story("starts at zero, with its label", {
			make: () => counterSpec.make({ label: "counter" }),
			acts: [shows(byText("counter")), shows(byText("0"))],
		}),
		story("counts by one", {
			make: () => counterSpec.make({ label: "counter" }),
			acts: [clicks(byRole("button", "+")), clicks(byRole("button", "+")), shows(byText("2"))],
		}),
		story("made with a step, counts by it", {
			make: () => counterSpec.make({ label: "by five", by: 5 }),
			acts: [
				clicks(byRole("button", "+")),
				clicks(byRole("button", "-")),
				clicks(byRole("button", "-")),
				shows(byText("-5")),
			],
		}),
	],
});

export default {
	root: counterSpec.make({ label: "counter" }),
	specs: [counterSpec],
	book: counterBook,
	styles: `
		.counter { display: flex; gap: 0.6rem; align-items: center; margin: 0.4rem 0; }
		.label { min-width: 6ch; }
		.count { min-width: 3ch; text-align: center; font-variant-numeric: tabular-nums; }
		button { width: 2rem; padding: 0.3rem 0; }
	`,
};
