// The counters of counters.js, written with Effect's schemas: only the imports differ, and
// a field holding components is a `Component` of tutuca.effect.js, as Effect's `Schema` has
// no such thing. What is made is a component like any other, with the same stories.
import { Schema } from "effect";
import { Component, component, messages } from "../../dist/tutuca.effect.js";

const Msg = messages({ inc: {}, dec: {}, remove: {} });
// What a counter says upwards, and whoever holds it takes.
const Said = messages({ removeCounter: {} });

export const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: Schema.Number }),
	messages: Msg,
	notifies: Said,
	queries: { isNegative: Schema.Boolean },
}).make({
	queries: {
		// A query that takes nothing is read in a view as a field is.
		get isNegative() {
			return this.count < 0;
		},
	},
	on: {
		inc: (draft) => {
			draft.count += 1;
		},
		dec: (draft) => {
			draft.count -= 1;
		},
		remove: (_draft, _args, context) => {
			context.notify(Said.removeCounter());
		},
	},
	view: (h, m) =>
		h.li(
			{ class: h.if(m.isNegative, "counter negative", "counter") },
			h.button({ "on:click": Msg.dec() }, "-"),
			h.span({ class: "count" }, m.count),
			h.button({ "on:click": Msg.inc() }, "+"),
			h.button({ class: "remove", "on:click": Msg.remove() }, "remove"),
		),
});

const ListMsg = messages({ add: {} });

export const counterListSpec = component({
	name: "CounterList",
	model: Schema.Struct({ counters: Schema.Array(Component(counterSpec)) }),
	messages: { ...ListMsg, ...Said },
	queries: { total: Schema.Number },
}).make({
	queries: {
		get total() {
			return this.counters.reduce((sum, counter) => sum + counter.count, 0);
		},
	},
	on: {
		add: (draft) => {
			draft.counters.push(counterSpec.make());
		},
		// context.sourceStep is the step to the counter the notification came from.
		removeCounter: (draft, _args, context) => {
			draft.counters.splice(context.sourceStep.index, 1);
			context.stopNotification();
		},
	},
	view: (h, m) =>
		h.section(
			h.p({ class: "total" }, "Total: ", m.total),
			h.button({ "on:click": ListMsg.add() }, "Add a counter"),
			h.ul(m.counters.renderEach()),
		),
});

const makeRoot = () =>
	counterListSpec.make({ counters: [counterSpec.make(), counterSpec.make({ count: 5 })] });

import {
	always,
	book,
	byAttr,
	byRole,
	byText,
	changes,
	clicks,
	has,
	holds,
	nth,
	shows,
	story,
	within,
} from "../../dist/tutuca.test.js";

const counter = byAttr("class", /^counter/);
const inCounter = (index, name) => within(nth(counter, index), byRole("button", name));

export const countersBook = book("Counters", {
	// What holds of any run, written or not: exploring clicks at random and is held to these.
	rules: [
		always(
			holds(
				"the total is the sum of the counters",
				(root) => root.total === root.counters.reduce((sum, one) => sum + one.count, 0),
			),
		),
		always(
			changes("a click adds or removes one counter, or moves the total by one", (before, after) => {
				const more = after.counters.length - before.counters.length;
				return Math.abs(more === 0 ? after.total - before.total : more) === 1;
			}),
		),
	],
	// Exploring stops where there are more counters than tell anything new.
	bounds: holds("there are three counters at most", (root) => root.counters.length <= 3),
	// Every message a counter and the list take is handled by some run.
	cover: "messages",
	stories: [
		story("starts with two, and says their total", {
			make: makeRoot,
			acts: [shows(counter, { count: 2 }), shows(byText("Total: 5"))],
		}),
		story("a counter counts up and down, and the total follows", {
			make: makeRoot,
			acts: [
				clicks(inCounter(0, "+")),
				clicks(inCounter(0, "+")),
				clicks(inCounter(1, "-")),
				shows(byText("Total: 6")),
				has({ counters: [{ count: 2 }, { count: 4 }] }),
			],
		}),
		story("below zero a counter is negative", {
			make: makeRoot,
			acts: [clicks(inCounter(0, "-")), shows(byAttr("class", "counter negative"), { count: 1 })],
		}),
		story("one is added at the end, and one removes itself", {
			make: makeRoot,
			acts: [
				clicks(byRole("button", "Add a counter")),
				shows(counter, { count: 3 }),
				clicks(inCounter(0, "remove")),
				shows(counter, { count: 2 }),
				has({ counters: [{ count: 5 }, { count: 0 }] }),
			],
		}),
	],
});

export default {
	root: makeRoot(),
	specs: [counterSpec, counterListSpec],
	book: countersBook,
	styles: `
		ul { list-style: none; padding: 0; }
		.counter { display: flex; gap: 0.5rem; align-items: center; padding: 0.4rem 0; border-bottom: 1px solid var(--line-strong, color-mix(in srgb, currentColor 22%, transparent)); }
		.count { min-width: 3ch; text-align: center; font-variant-numeric: tabular-nums; }
		.negative .count { color: var(--bad, light-dark(#d93036, #ff6166)); }
		.remove { margin-left: auto; }
	`,
};
