// The counter of counter.js, written with the core alone (dist/tutuca.core.js): each class
// the short syntax stands for, made with `new`. The spec says its fields and a handler for
// each message; nothing says which messages it takes but the handlers. Its view isn't part of
// it: a target holds it, so the example gives it to whatever target shows it (`views`).
import {
	ComponentSpec,
	Element,
	Field,
	MessageHandler,
	NumberType,
	Send,
} from "../../dist/tutuca.core.js";

export const counterSpec = new ComponentSpec("Counter", {
	fields: { count: new NumberType() },
	on: {
		inc: new MessageHandler((draft) => {
			draft.count += 1;
		}),
		dec: new MessageHandler((draft) => {
			draft.count -= 1;
		}),
	},
});

// An element is its tag, its attrs, what it reacts to by type of event, and its children.
export const counterView = new Element("div", { class: "counter" }, {}, [
	new Element("button", {}, { click: new Send("dec") }, ["-"]),
	new Element("span", { class: "count" }, {}, [new Field("count")]),
	new Element("button", {}, { click: new Send("inc") }, ["+"]),
]);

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
	views: (target) => target.define(counterSpec, { main: counterView }),
	book: counterBook,
	styles: `
		.counter { display: flex; gap: 0.75rem; align-items: center; font-size: 1.5rem; }
		.count { min-width: 2ch; text-align: center; font-weight: 600; font-variant-numeric: tabular-nums; }
		button { width: 2.5rem; height: 2.5rem; padding: 0; }
	`,
};
