// The dice of reply.js, written with the core alone. A reply is a `Message` given to
// `context.reply`, which sends it to whatever the message being handled came from. The core
// has no whole numbers among its types, so what a die shows is any number here.
import {
	AbstractPath,
	ArrayType,
	ComponentSpec,
	ComponentType,
	Element,
	Field,
	IndexStep,
	Message,
	MessageHandler,
	NumberType,
	RenderEach,
	Send,
} from "../../dist/tutuca.core.js";

export const dieSpec = new ComponentSpec("Die", {
	fields: { value: new NumberType() },
	on: {
		roll: new MessageHandler((draft, _args, context) => {
			draft.value = 1 + Math.floor(context.random() * 6);
			context.reply(new Message("rolled", { value: draft.value }));
		}),
	},
});

export const dieView = new Element("li", {}, {}, [
	new Element("button", { class: "die" }, { click: new Send("roll") }, [new Field("value")]),
]);

export const tableSpec = new ComponentSpec("Table", {
	fields: {
		dice: new ArrayType(new ComponentType(dieSpec)),
		// What the dice replied with, in the order the replies came.
		heard: new ArrayType(new NumberType()),
	},
	methods: {
		get heardSaid() {
			return this.heard.length === 0 ? "nothing" : this.heard.join(", ");
		},
	},
	on: {
		rollAll: new MessageHandler((draft, _args, context) => {
			draft.heard = [];
			for (const at of draft.dice.keys())
				context.sendAt(new AbstractPath([new IndexStep("dice", at)]), new Message("roll"));
		}),
		rolled: new MessageHandler((draft, { value }) => {
			draft.heard.push(value);
		}),
	},
});

export const tableView = new Element("section", {}, {}, [
	new Element("button", {}, { click: new Send("rollAll") }, ["Roll all"]),
	new Element("ul", {}, {}, [new RenderEach("dice")]),
	new Element("p", { class: "heard" }, {}, ["The table heard: ", new Field("heardSaid")]),
]);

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
	views: (target) => {
		target.define(dieSpec, { main: dieView });
		target.define(tableSpec, { main: tableView });
	},
	book: tableBook,
	styles: `
		ul { list-style: none; padding: 0; display: flex; gap: 0.5rem; }
		button { font: inherit; padding: 0.25rem 0.6rem; cursor: pointer; }
		.die { width: 2.6rem; height: 2.6rem; font-size: 1.3rem; font-variant-numeric: tabular-nums; }
	`,
};
