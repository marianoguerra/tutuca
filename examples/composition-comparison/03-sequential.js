// Composition comparison, 03: sequential composition. The challenges are Ty Overby's:
// https://tyoverby.com/composition-comparison/ and
// https://github.com/TyOverby/composition-comparison.
//
// The second counter counts by what the first is at. The pair reads the first where it is
// (`draft.first.count`), so it needs nothing returned beside a view. What it needs is to hear
// when the first changes: a counter notifies `changed` after each change, and the pair, hearing
// it from its first, tells the second its new step with `setStep`, a pure change of the
// counter's own that `apply` runs and checks. The pair never writes the second's fields itself.
// That the step follows the first is an invariant of the pair, so a change that would break it
// is caught as it happens.
//
// The first's change and the pair's `setStep` are two messages, yet nobody sees the step behind:
// a message runs with all it caused (here, the `changed` hop) before the next one, and an event
// with all it caused before the page is shown. So the invariant holds after every click, and two
// clicks in a frame are two steps of the right size (the race React's reducer has to be merged
// for).
//
// Other ways, and why not here:
// - The pair provides its first (`provides: { first: abstractPath("first") }`), and a counter
//   made with `byFrom: "first"` reads `context.provided(byFrom).count` as it counts. No copy,
//   but the wiring is a string, and a counter must know what has a `.count`. A plain
//   `uses.provided("by")` won't do: what the pair provides reaches both counters, and the first
//   would count by itself.
// - The counter says it was clicked (`stepped({ dir })`) and the pair changes the count: Elm's
//   and React's one update. But then a counter can't count alone, as it does in 01.
import { apply, brokenInvariants, component, messages, Schema } from "../../dist/tutuca.full.js";

const Msg = messages({ inc: {}, dec: {}, setStep: { by: Schema.Int } });
// What a counter says upwards, and whoever holds it may take.
const Said = messages({ changed: { count: Schema.Int } });

export const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({
		label: Schema.String,
		count: Schema.Int,
		by: Schema.Int.annotate({ default: 1 }),
	}),
	messages: Msg,
	notifies: Said,
}).make({
	on: {
		inc: (draft, _args, context) => {
			draft.count += draft.by;
			context.notify(Said.changed({ count: draft.count }));
		},
		dec: (draft, _args, context) => {
			draft.count -= draft.by;
			context.notify(Said.changed({ count: draft.count }));
		},
		setStep: {
			pure: true,
			run: (draft, { by }) => {
				draft.by = by;
			},
		},
	},
	view: (h, m) =>
		h.div(
			{ class: "counter" },
			h.span({ class: "label" }, m.label),
			h.button({ "on:click": Msg.dec() }, "-"),
			h.span({ class: "count" }, m.count),
			h.button({ "on:click": Msg.inc() }, "+"),
			h.span({ class: "by" }, "by ", m.by),
		),
});

export const pairSpec = component({
	name: "Pair",
	model: Schema.Struct({
		first: Schema.Component(counterSpec),
		second: Schema.Component(counterSpec),
	}),
	messages: Said,
}).make({
	invariants: {
		stepFollows() {
			return this.second.by === this.first.count;
		},
	},
	on: {
		// context.sourceStep is the step to the counter it came from: the field it is in.
		changed: (draft, { count }, context) => {
			if (context.sourceStep.name === "first") apply(draft.second, "setStep", { by: count });
			context.stopNotification();
		},
	},
	view: (h, m) => h.section(m.first.render(), m.second.render()),
});

// The second starts at the first's count, as the invariant says.
const makeRoot = () =>
	pairSpec.make({
		first: counterSpec.make({ label: "first" }),
		second: counterSpec.make({ label: "second", by: 0 }),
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
	// What sequential means, of any run: the pair's invariant is never broken, and the second
	// moves by what the first was at when it was clicked.
	rules: [
		always(holds("the step follows the first", (root) => brokenInvariants(root).length === 0)),
		always(
			changes(
				"the second moves by what the first was at, or stays",
				(before, after) =>
					after.second.count === before.second.count ||
					(after.first.count === before.first.count &&
						Math.abs(after.second.count - before.second.count) === Math.abs(before.first.count)),
			),
		),
	],
	// Exploring stops where the first is far enough to tell a step from another.
	bounds: holds(
		"the first is within two of zero, and the second within four",
		(root) => Math.abs(root.first.count) <= 2 && Math.abs(root.second.count) <= 4,
	),
	// Every message is handled by some run: `setStep` too, which the pair applies.
	cover: "messages",
	stories: [
		story("the second counts by what the first is at", {
			make: makeRoot,
			acts: [
				clicks(plus(0)),
				clicks(plus(0)),
				clicks(plus(1)),
				has({ second: { count: 2, by: 2 } }),
				shows(byText("by 2")),
			],
		}),
		story("the second's own clicks don't change its step", {
			make: makeRoot,
			acts: [
				clicks(plus(0)),
				clicks(plus(0)),
				clicks(plus(0)),
				clicks(plus(1)),
				clicks(minus(1)),
				clicks(plus(1)),
				has({ second: { count: 3, by: 3 } }),
			],
		}),
		story("below zero, the second counts backwards", {
			make: makeRoot,
			acts: [clicks(minus(0)), clicks(plus(1)), has({ second: { count: -1, by: -1 } })],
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
		.by { opacity: 0.6; }
		button { width: 2rem; padding: 0.3rem 0; }
	`,
};
