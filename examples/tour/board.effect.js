// The board of board.js, written with Effect's schemas: only the imports differ, and a field
// holding components is a `Component` of tutuca.effect.js. What a drop reads of the page
// (`h.event.drag`, `dropIndex`) is Tutuca's, as it is no schema.
import { Schema } from "effect";
import { Component, component, messages } from "../../dist/tutuca.effect.js";
import { abstractPath, Drag, dropIndex, index, path } from "../../dist/tutuca.full.js";

// What was dragged, and before which card it was dropped.
const Drop = { drag: Schema.Any, at: Schema.Int };
const ListMsg = messages({
	dropped: Drop,
	take: { at: Schema.Int },
	put: { card: Schema.String, at: Schema.Int },
});
// What a list says upwards, and the board takes.
const Said = messages({ moveCard: Drop });

export const listSpec = component({
	name: "List",
	model: Schema.Struct({ title: Schema.String, cards: Schema.Array(Schema.String) }),
	messages: ListMsg,
	notifies: Said,
}).make({
	on: {
		dropped: (_draft, { drag, at }, context) => {
			if (drag !== null) context.notify(Said.moveCard({ drag, at }));
		},
		take: (draft, { at }) => {
			draft.cards.splice(at, 1);
		},
		put: (draft, { card, at }) => {
			draft.cards.splice(at, 0, card);
		},
	},
	view: (h, m) =>
		h.section(
			{
				class: "list",
				role: "region",
				"aria-label": m.title,
				// Both are read as the drop happens: of the event, and of where it landed.
				"on:drop": ListMsg.dropped.with({ drag: h.event.drag, at: dropIndex("li") }),
			},
			h.h3(m.title),
			h.ul(m.cards.each((card) => h.li({ draggable: "true", "data-dragtype": "card" }, card))),
		),
});

export const boardSpec = component({
	name: "Board",
	model: Schema.Struct({ lists: Schema.Array(Component(listSpec)) }),
	messages: Said,
}).make({
	on: {
		// The drag's path says which card of which list was dragged; the notification, which
		// list it was dropped on.
		moveCard: (draft, { drag, at }, context) => {
			context.stopNotification();
			const [from, card] = drag.path.steps;
			const to = context.sourceStep.index;
			// Taken out of its own list first, a card before the place it lands moves that place.
			const lands = from.index === to && card.index < at ? at - 1 : at;
			const moved = draft.lists[from.index].cards[card.index];
			context.sendAt(abstractPath(index("lists", from.index)), ListMsg.take({ at: card.index }));
			context.sendAt(abstractPath(index("lists", to)), ListMsg.put({ card: moved, at: lands }));
		},
	},
	view: (h, m) => h.div({ class: "board" }, m.lists.renderEach()),
});

const makeRoot = () =>
	boardSpec.make({
		lists: [
			listSpec.make({ title: "To do", cards: ["Read the core", "Write a component"] }),
			listSpec.make({ title: "Done", cards: ["Open the playground"] }),
		],
	});

import {
	always,
	book,
	byRole,
	holds,
	move,
	sends,
	shows,
	story,
	within,
} from "../../dist/tutuca.test.js";

// A drop as a list hears it: where it landed is read from a page, so a story says it.
const cardDrag = (list, card) =>
	new Drag(path(index("lists", list), index("cards", card)), "card", null);
const dropOn = (list, drag, at) => sends("dropped", { drag, at }, path(index("lists", list)));
const cardsOf = (root, list) => root.lists[list].cards.join(", ");
// Every card there is, whichever list holds it.
const everyCard = (root) =>
	root.lists
		.flatMap((list) => list.cards)
		.sort()
		.join(", ");

export const boardBook = book("Board", {
	// A drop moves a card: none is lost, and none is there twice.
	rules: [
		always(
			holds("every card is in one list, once", (root) => everyCard(root) === everyCard(makeRoot())),
		),
	],
	// Exploring is told what a drop is: any card, before any card of any list or after its last.
	moves: [
		move("any card is dropped anywhere", ({ root }, choices) => {
			const drags = root.lists.flatMap((list, at) =>
				list.cards.map((_, card) => cardDrag(at, card)),
			);
			const to = choices.int(0, root.lists.length - 1);
			return dropOn(to, choices.of(drags), choices.int(0, root.lists[to].cards.length));
		}),
	],
	// Every message a list and the board take is handled by some run.
	cover: "messages",
	stories: [
		story("a card is dragged to another list", {
			make: makeRoot,
			acts: [
				dropOn(1, cardDrag(0, 0), 0),
				holds("it left its list", (root) => cardsOf(root, 0) === "Write a component"),
				shows(within(byRole("region", "Done"), byRole("listitem")), { count: 2 }),
				holds("it is first there", (root) => root.lists[1].cards[0] === "Read the core"),
			],
		}),
		story("and within its own", {
			make: makeRoot,
			acts: [
				dropOn(0, cardDrag(0, 0), 2),
				holds(
					"the first is last",
					(root) => cardsOf(root, 0) === "Write a component, Read the core",
				),
			],
		}),
	],
});

export default {
	root: makeRoot(),
	specs: [listSpec, boardSpec],
	book: boardBook,
	styles: `
		.board { display: flex; gap: 0.75rem; align-items: flex-start; }
		.list { flex: 1; padding: 0.75rem; border: 1px dashed var(--line-strong, color-mix(in srgb, currentColor 22%, transparent)); border-radius: 8px; }
		.list[data-draggingover] { border-style: solid; border-color: currentColor; }
		h3 { margin: 0 0 0.5rem; font: inherit; font-weight: 600; }
		ul { list-style: none; margin: 0; padding: 0; min-height: 2rem; }
		li { padding: 0.4rem 0.6rem; margin: 0.4rem 0; cursor: grab; border: 1px solid var(--line-strong, color-mix(in srgb, currentColor 22%, transparent)); border-radius: 6px; }
		li[data-dragging] { opacity: 0.4; }
	`,
};
