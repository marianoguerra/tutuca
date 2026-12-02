// The dice of reply.js, written with Effect's schemas: only the imports differ, and a field
// holding components is a `Component` of tutuca.effect.js. Where a message goes
// (`abstractPath`, `index`) is Tutuca's, as it is no schema.
import { Schema } from "effect";
import { Component, component, messages } from "../../dist/tutuca.effect.js";
import { abstractPath, index } from "../../dist/tutuca.full.js";

const DieMsg = messages({ roll: {} });
// What a die replies with, and whoever told it to roll takes.
const Replied = messages({ rolled: { value: Schema.Int } });

export const dieSpec = component({
	name: "Die",
	model: Schema.Struct({ value: Schema.Int }),
	messages: DieMsg,
}).make({
	on: {
		roll: (draft, _args, context) => {
			draft.value = 1 + Math.floor(context.random() * 6);
			context.reply(Replied.rolled({ value: draft.value }));
		},
	},
	view: (h, m) => h.li(h.button({ class: "die", "on:click": DieMsg.roll() }, m.value)),
});

const Msg = messages({ rollAll: {} });

export const tableSpec = component({
	name: "Table",
	model: Schema.Struct({
		dice: Schema.Array(Component(dieSpec)),
		// What the dice replied with, in the order the replies came.
		heard: Schema.Array(Schema.Int),
	}),
	messages: { ...Msg, ...Replied },
	queries: { heardSaid: Schema.String },
}).make({
	queries: {
		get heardSaid() {
			return this.heard.length === 0 ? "nothing" : this.heard.join(", ");
		},
	},
	on: {
		rollAll: (draft, _args, context) => {
			draft.heard = [];
			for (const at of draft.dice.keys())
				context.sendAt(abstractPath(index("dice", at)), DieMsg.roll());
		},
		rolled: (draft, { value }) => {
			draft.heard.push(value);
		},
	},
	view: (h, m) =>
		h.section(
			h.button({ "on:click": Msg.rollAll() }, "Roll all"),
			h.ul(m.dice.renderEach()),
			h.p({ class: "heard" }, "The table heard: ", m.heardSaid),
		),
});

const makeRoot = () => tableSpec.make({ dice: [1, 2, 3].map((value) => dieSpec.make({ value })) });

import {
	book,
	byAttr,
	byRole,
	clicks,
	holds,
	nth,
	receives,
	shows,
	story,
} from "../../dist/tutuca.test.js";

const die = byAttr("class", "die");
const rolled = (root) => root.dice.map((one) => one.value).join();

export const tableBook = book("Table", {
	stories: [
		story("starts with three dice and nothing heard", {
			make: makeRoot,
			acts: [shows(die, { count: 3 }), holds("nothing heard", (root) => root.heard.length === 0)],
		}),
		story("told to roll by the table, each die replies to the table", {
			make: makeRoot,
			acts: [
				clicks(byRole("button", "Roll all")),
				holds("it heard what each rolled", (root) => root.heard.join() === rolled(root)),
			],
		}),
		story("clicked, a die replies to the host", {
			make: makeRoot,
			acts: [
				clicks(nth(die, 0)),
				receives("rolled"),
				holds("the table heard nothing", (root) => root.heard.length === 0),
			],
		}),
	],
});

export default {
	root: makeRoot(),
	specs: [dieSpec, tableSpec],
	book: tableBook,
	styles: `
		ul { list-style: none; padding: 0; display: flex; gap: 0.5rem; }
		button { font: inherit; padding: 0.25rem 0.6rem; cursor: pointer; }
		.die { width: 2.6rem; height: 2.6rem; font-size: 1.3rem; font-variant-numeric: tabular-nums; }
	`,
};
