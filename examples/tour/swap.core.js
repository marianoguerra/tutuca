// The deck of swap.js, written with the core alone. A `MessageHandler` that returns a
// component puts it in this one's place; one that returns nothing keeps what it changed. A
// field that holds components of any type is an `AnyComponentType`.
import {
	AnyComponentType,
	ArrayType,
	ComponentSpec,
	Element,
	EventArg,
	Field,
	MessageHandler,
	On,
	RenderEach,
	Send,
	StringType,
} from "../../dist/tutuca.core.js";

export const cardSpec = new ComponentSpec("Card", {
	fields: { text: new StringType() },
	on: {
		// What it returns takes the card's place: a form with its text.
		edit: new MessageHandler((card) => formSpec.make({ text: card.text })),
	},
});

export const cardView = new Element("li", { class: "card" }, {}, [
	new Element("span", {}, {}, [new Field("text")]),
	new Element("button", {}, { click: new Send("edit") }, ["Edit"]),
]);

export const formSpec = new ComponentSpec("Form", {
	fields: { text: new StringType() },
	on: {
		type: new MessageHandler((draft, { text }) => {
			draft.text = text;
		}),
		save: new MessageHandler((form) => cardSpec.make({ text: form.text })),
	},
});

export const formView = new Element("li", { class: "form" }, {}, [
	new Element(
		"input",
		{ "aria-label": "Text", value: new Field("text") },
		{
			input: new Send("type", { text: new EventArg("value") }),
			keydown: new On(new Send("save"), { key: "Enter" }),
		},
	),
	new Element("button", {}, { click: new Send("save") }, ["Save"]),
]);

// It holds components of any type, and shows each with that one's own view.
export const deckSpec = new ComponentSpec("Deck", {
	fields: { items: new ArrayType(new AnyComponentType()) },
});

export const deckView = new Element("ul", {}, {}, [new RenderEach("items")]);

const makeRoot = () =>
	deckSpec.make({
		items: [
			cardSpec.make({ text: "Read the notes" }),
			formSpec.make({ text: "Write a component" }),
		],
	});

import {
	always,
	book,
	byRole,
	byText,
	canAlways,
	clicks,
	holds,
	nth,
	presses,
	shows,
	showsNo,
	story,
	types,
} from "../../dist/tutuca.test.js";

const box = byRole("textbox");

export const deckBook = book("Deck", {
	// What holds of any run, written or not: exploring clicks and types at random.
	rules: [
		// What takes a place takes that one: the deck is never told, and never changes size.
		always(holds("the deck holds two, whatever each became", (root) => root.items.length === 2)),
		// From wherever a run is, every form can be saved.
		canAlways(showsNo(box)),
	],
	// Every message a card and a form take is handled by some run.
	cover: "messages",
	stories: [
		story("starts with a card and a form", {
			make: makeRoot,
			acts: [shows(byText("Read the notes")), shows(box, { count: 1 })],
		}),
		story("a card becomes a form with its text", {
			make: makeRoot,
			acts: [
				clicks(byRole("button", "Edit")),
				shows(box, { count: 2 }),
				shows(nth(box, 0), { value: "Read the notes" }),
			],
		}),
		story("a form becomes a card with what was typed", {
			make: makeRoot,
			acts: [
				types(box, "Write two"),
				clicks(byRole("button", "Save")),
				shows(byText("Write two")),
				shows(byRole("button", "Edit"), { count: 2 }),
			],
		}),
		story("Enter saves a form as its button does", {
			make: makeRoot,
			acts: [presses(box, "Enter"), showsNo(box), shows(byText("Write a component"))],
		}),
	],
});

export default {
	root: makeRoot(),
	specs: [cardSpec, formSpec, deckSpec],
	views: (target) => {
		target.define(cardSpec, { main: cardView });
		target.define(formSpec, { main: formView });
		target.define(deckSpec, { main: deckView });
	},
	book: deckBook,
	styles: `
		ul { list-style: none; padding: 0; }
		li { display: flex; gap: 0.5rem; align-items: center; margin: 0.4rem 0; }
		span, input { flex: 1; }
	`,
};
