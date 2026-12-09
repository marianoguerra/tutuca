// Composition comparison, 02: parallel composition. The challenges are Ty Overby's:
// https://tyoverby.com/composition-comparison/ and
// https://github.com/TyOverby/composition-comparison.
//
// Two counters side by side, each on its own. The pair holds them as two fields and shows each
// with its own view. A click is delivered by its path, to the counter clicked, so the pair
// wraps no message of theirs (Elm's Html.map) and keeps no reducer for them (React's two
// useReducer). What a counter holds is read where it is: the sum is a query of the pair over
// its counters, with nothing returned to it beside a view (Bonsai's `view, state`).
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

export const pairSpec = component({
	name: "Pair",
	model: Schema.Struct({
		first: Schema.Component(counterSpec),
		second: Schema.Component(counterSpec),
	}),
	queries: { sum: Schema.Int },
}).make({
	queries: {
		get sum() {
			return this.first.count + this.second.count;
		},
	},
	view: (h, m) =>
		h.section(m.first.render(), m.second.render(), h.p({ class: "sum" }, "sum: ", m.sum)),
});

const makeRoot = () =>
	pairSpec.make({
		first: counterSpec.make({ label: "first" }),
		second: counterSpec.make({ label: "second" }),
	});

import {
	always,
	book,
	byRole,
	byText,
	changes,
	clicks,
	has,
	holds,
	nth,
	shows,
	story,
} from "../../dist/tutuca.test.js";

const plus = (index) => nth(byRole("button", "+"), index);
const minus = (index) => nth(byRole("button", "-"), index);

export const pairBook = book("Pair", {
	// What parallel means: whatever is clicked, one counter moves and the other is as it was.
	rules: [
		always(
			changes(
				"a click changes one counter and leaves the other",
				(before, after) =>
					(after.first.count !== before.first.count) !==
					(after.second.count !== before.second.count),
			),
		),
		always(
			holds(
				"the sum is of what both are at",
				(root) => root.sum === root.first.count + root.second.count,
			),
		),
	],
	// Exploring stops two from zero: further counts tell nothing new.
	bounds: holds(
		"each counter is within two of zero",
		(root) => Math.abs(root.first.count) <= 2 && Math.abs(root.second.count) <= 2,
	),
	cover: "messages",
	stories: [
		story("each counts on its own", {
			make: makeRoot,
			acts: [
				clicks(plus(0)),
				clicks(plus(0)),
				clicks(plus(1)),
				has({ first: { count: 2 }, second: { count: 1 } }),
			],
		}),
		story("the pair reads what they hold", {
			make: makeRoot,
			acts: [clicks(plus(0)), clicks(plus(1)), clicks(plus(1)), shows(byText("sum: 3"))],
		}),
		story("counting down, the sum goes below zero", {
			make: makeRoot,
			acts: [clicks(minus(0)), clicks(minus(1)), shows(byText("sum: -2"))],
		}),
	],
});

export default {
	root: makeRoot(),
	specs: [counterSpec, pairSpec],
	book: pairBook,
	styles: `
		.counter { display: flex; gap: 0.6rem; align-items: center; margin: 0.4rem 0; }
		.label { min-width: 6ch; }
		.count { min-width: 3ch; text-align: center; font-variant-numeric: tabular-nums; }
		.sum { opacity: 0.6; }
		button { width: 2rem; padding: 0.3rem 0; }
	`,
};
