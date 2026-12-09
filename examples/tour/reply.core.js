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
	always,
	arrives,
	book,
	byAttr,
	byRole,
	clicks,
	has,
	holds,
	nth,
	onlyAfter,
	receives,
	shows,
	story,
} from "../../dist/tutuca.test.js";

const die = byAttr("class", "die");
const rolled = (root) => root.dice.map((one) => one.value).join();

export const tableBook = book("Table", {
	// What holds of any run, written or not: exploring clicks at random and is held to these.
	rules: [
		always(
			holds("every die shows one to six", (root) =>
				root.dice.every((one) => one.value >= 1 && one.value <= 6),
			),
		),
		// A reply goes to who told the die to roll: the table hears none it didn't ask for.
		onlyAfter(
			holds("the table heard something", (root) => root.heard.length > 0),
			arrives("rollAll"),
		),
	],
	// Every message a die and the table take is handled by some run.
	cover: "messages",
	stories: [
		story("starts with three dice and nothing heard", {
			make: makeRoot,
			acts: [shows(die, { count: 3 }), has({ heard: [] })],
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
			acts: [clicks(nth(die, 0)), receives("rolled"), has({ heard: [] })],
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
		.die { width: 2.75rem; height: 2.75rem; padding: 0; font-size: 1.3rem; font-variant-numeric: tabular-nums; }
	`,
};
