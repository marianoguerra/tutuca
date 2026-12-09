// Composition comparison, 04: multiplicity. The challenges are Ty Overby's:
// https://tyoverby.com/composition-comparison/ and
// https://github.com/TyOverby/composition-comparison.
//
// A counter says how many more counters are shown, each labeled by its index. A counter that
// isn't shown keeps what it is at, and has it again when it is shown. The list holds its
// counters in an array that only grows: when "how many" notifies that it changed, the list
// makes the counters it lacks, and none is ever taken out. Which are shown is a loop's filter,
// read from what "how many" is at now, so nothing says which are visible but the count itself.
// Elm keeps a Dict beside the count, and React an object it never prunes; Bonsai's assoc is fed
// a map made from the count.
//
// Other ways, and why not here:
// - A record keyed by index (Elm's Dict): the indexes are 0, 1, 2…, so an array says the same.
// - "How many" as a number of the list's own, with its own `more` and `fewer`: no notification,
//   and the fewest lines, but "how many" is then no counter, which the challenge asks it to be.
// - A counter made only when it is first clicked: a counter that isn't there is no place a
//   click can be delivered to.
import { component, loopOf, messages, renderEach, Schema } from "../../dist/tutuca.full.js";

const Msg = messages({ inc: {}, dec: {} });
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

export const listSpec = component({
	name: "CounterList",
	model: Schema.Struct({
		howMany: Schema.Component(counterSpec),
		others: Schema.Array(Schema.Component(counterSpec)),
	}),
	messages: Said,
	loops: { shown: "others" },
}).make({
	loops: {
		shown: { filter: (list, _counter, index) => index < list.howMany.count },
	},
	on: {
		// From "how many", the field it is in; from one of the others, its index.
		changed: (draft, { count }, context) => {
			if (context.sourceStep.name === "howMany")
				while (draft.others.length < count)
					draft.others.push(counterSpec.make({ label: String(draft.others.length) }));
			context.stopNotification();
		},
	},
	view: (h, m) =>
		h.section(m.howMany.render(), h.div({ class: "others" }, renderEach(loopOf("shown")))),
});

const makeRoot = () => listSpec.make({ howMany: counterSpec.make({ label: "how many" }) });

import {
	always,
	book,
	byAttr,
	byRole,
	byText,
	changes,
	clicks,
	holds,
	nth,
	shows,
	story,
} from "../../dist/tutuca.test.js";

const counter = byAttr("class", "counter");
const plus = (index) => nth(byRole("button", "+"), index);
const minus = (index) => nth(byRole("button", "-"), index);

export const listBook = book("CounterList", {
	// What multiplicity means, of any run: there is a counter for each one shown, and one that
	// isn't shown is kept as it was.
	rules: [
		always(
			holds(
				"there is a counter for each one shown",
				(root) => root.others.length >= root.howMany.count,
			),
		),
		always(
			changes("one counter is made at most, and none is taken out", (before, after) => {
				const made = after.others.length - before.others.length;
				return made === 0 || made === 1;
			}),
		),
		always(
			changes("a counter that isn't shown keeps what it is at", (before, after) =>
				before.others.every(
					(one, index) => index < before.howMany.count || after.others[index].count === one.count,
				),
			),
		),
	],
	// Exploring stops at two counters, each close to zero: more of them tell nothing new.
	bounds: holds(
		"how many is within two of zero, and the others within one",
		(root) =>
			Math.abs(root.howMany.count) <= 2 && root.others.every((one) => Math.abs(one.count) <= 1),
	),
	cover: "messages",
	stories: [
		story("starts with none but how many", {
			make: makeRoot,
			acts: [shows(counter, { count: 1 })],
		}),
		story("shows as many as it says, each by its index", {
			make: makeRoot,
			acts: [
				clicks(plus(0)),
				clicks(plus(0)),
				clicks(plus(0)),
				shows(counter, { count: 4 }),
				shows(byText("2")),
			],
		}),
		story("a counter hidden and shown again is where it was", {
			make: makeRoot,
			acts: [
				clicks(plus(0)),
				clicks(plus(0)),
				clicks(plus(0)),
				clicks(plus(3)),
				clicks(plus(3)),
				clicks(minus(0)),
				clicks(minus(0)),
				shows(counter, { count: 2 }),
				clicks(plus(0)),
				clicks(plus(0)),
				shows(counter, { count: 4 }),
				holds("counter 2 is still at two", (root) => root.others[2].count === 2),
				holds("none was made again", (root) => root.others.length === 3),
			],
		}),
	],
});

export default {
	root: makeRoot(),
	specs: [counterSpec, listSpec],
	book: listBook,
	styles: `
		.counter { display: flex; gap: 0.6rem; align-items: center; margin: 0.4rem 0; }
		.label { min-width: 8ch; }
		.count { min-width: 3ch; text-align: center; font-variant-numeric: tabular-nums; }
		.others { margin-left: 1.5rem; }
		button { width: 2rem; padding: 0.3rem 0; }
	`,
};
