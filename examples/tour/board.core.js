// The board of board.js, written with the core alone. A drop arrives as any event does, as a
// message, with what was dragged (`new EventArg("drag")`) among its args. Where among the
// cards it landed is an extra (`dropIndex`, which reads the page), so here each card reacts
// to a drop itself, saying its own place, and the list says its end: the nearest element that
// reacts to an event is the one that gets it.
import {
	AbstractPath,
	ArrayType,
	ComponentSpec,
	ComponentType,
	Each,
	Element,
	EventArg,
	Field,
	IndexStep,
	Local,
	Message,
	MessageHandler,
	Path,
	RenderEach,
	Send,
	StringType,
} from "../../dist/tutuca.core.js";
// What a story says was dragged: a page makes one as a drag starts.
import { Drag } from "../../dist/tutuca.full.js";

export const listSpec = new ComponentSpec("List", {
	fields: { title: new StringType(), cards: new ArrayType(new StringType()) },
	methods: {
		get size() {
			return this.cards.length;
		},
	},
	on: {
		dropped: new MessageHandler((_draft, { drag, at }, context) => {
			if (drag !== null) context.notify(new Message("moveCard", { drag, at }));
		}),
		take: new MessageHandler((draft, { at }) => {
			draft.cards.splice(at, 1);
		}),
		put: new MessageHandler((draft, { card, at }) => {
			draft.cards.splice(at, 0, card);
		}),
	},
});

// Dropped on a card, before it; dropped on the list, after the last.
const dropAt = (at) => new Send("dropped", { drag: new EventArg("drag"), at });

export const listView = new Element(
	"section",
	{ class: "list", role: "region", "aria-label": new Field("title") },
	{ drop: dropAt(new Field("size")) },
	[
		new Element("h3", {}, {}, [new Field("title")]),
		new Element("ul", {}, {}, [
			new Each(
				"cards",
				new Element(
					"li",
					{ draggable: "true", "data-dragtype": "card" },
					{ drop: dropAt(new Local("key")) },
					[new Local("value")],
				),
			),
		]),
	],
);

export const boardSpec = new ComponentSpec("Board", {
	fields: { lists: new ArrayType(new ComponentType(listSpec)) },
	on: {
		// The drag's path says which card of which list was dragged; the notification, which
		// list it was dropped on.
		moveCard: new MessageHandler((draft, { drag, at }, context) => {
			context.stopNotification();
			const [from, card] = drag.path.steps;
			const to = context.sourceStep.index;
			// Taken out of its own list first, a card before the place it lands moves that place.
			const lands = from.index === to && card.index < at ? at - 1 : at;
			const moved = draft.lists[from.index].cards[card.index];
			const listAt = (at) => new AbstractPath([new IndexStep("lists", at)]);
			context.sendAt(listAt(from.index), new Message("take", { at: card.index }));
			context.sendAt(listAt(to), new Message("put", { card: moved, at: lands }));
		}),
	},
});

export const boardView = new Element("div", { class: "board" }, {}, [new RenderEach("lists")]);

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
	new Drag(new Path([new IndexStep("lists", list), new IndexStep("cards", card)]), "card", null);
const dropOn = (list, drag, at) =>
	sends("dropped", { drag, at }, new Path([new IndexStep("lists", list)]));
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
	views: (target) => {
		target.define(listSpec, { main: listView });
		target.define(boardSpec, { main: boardView });
	},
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
