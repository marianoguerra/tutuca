// A card that becomes a form, and a form that becomes a card. A handler may return another
// component, which takes this one's place where it is. What holds them isn't told: the list
// here handles no message at all.
import { component, messages, Schema } from "../../dist/tutuca.full.js";

const CardMsg = messages({ edit: {} });
const FormMsg = messages({ type: { text: Schema.String }, save: {} });

export const cardSpec = component({
	name: "Card",
	model: Schema.Struct({ text: Schema.String }),
	messages: CardMsg,
}).make({
	on: {
		// `replace` says the handler returns what takes the card's place: a form with its text.
		edit: { replace: true, run: (card) => formSpec.make({ text: card.text }) },
	},
	view: (h, m) =>
		h.li({ class: "card" }, h.span(m.text), h.button({ "on:click": CardMsg.edit() }, "Edit")),
});

export const formSpec = component({
	name: "Form",
	model: Schema.Struct({ text: Schema.String }),
	messages: FormMsg,
}).make({
	on: {
		type: (draft, { text }) => {
			draft.text = text;
		},
		save: { replace: true, run: (form) => cardSpec.make({ text: form.text }) },
	},
	view: (h, m) =>
		h.li(
			{ class: "form" },
			h.input({
				"aria-label": "Text",
				value: m.text,
				"on:input": FormMsg.type.with({ text: h.event.value }),
				"on:keydown+enter": FormMsg.save(),
			}),
			h.button({ "on:click": FormMsg.save() }, "Save"),
		),
});

// It holds components of any type, and shows each with that one's own view.
export const deckSpec = component({
	name: "Deck",
	model: Schema.Struct({ items: Schema.Array(Schema.Component()) }),
}).make({
	view: (h, m) => h.ul(m.items.renderEach()),
});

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
	book: deckBook,
	styles: `
		ul { list-style: none; padding: 0; }
		li { display: flex; gap: 0.5rem; align-items: center; margin: 0.4rem 0; }
		span, input { flex: 1; }
	`,
};
