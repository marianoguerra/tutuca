// The board, as stories. What is done is done as whoever uses it would: clicks, typing, keys.
// A drop is told as the list hears it, since where among its cards it landed is read from a
// page: what was dragged (a Drag, at the path of the card or the list), where, and which half.

import { Drag, index, path } from "../../dist/tutuca.full.js";
import {
	book,
	byLabel,
	byRole,
	byText,
	clicks,
	holds,
	nth,
	presses,
	sends,
	shows,
	story,
	types,
	within,
} from "../../dist/tutuca.test.js";
import { defineKanbanViews, makeBoard } from "./kanban.js";

const titles = (root, list) => root.lists[list].cards.map((card) => card.title);
const listNamed = (title) => byRole("region", title);
const cardIn = (title, i) => nth(within(listNamed(title), byRole("listitem")), i);
const cardDrag = (list, card) =>
	new Drag(path(index("lists", list), index("cards", card)), "card", null);
const listDrag = (list) => new Drag(path(index("lists", list)), "list", null);
const dropOn = (list, drag, at = 0, half = "before") =>
	sends("dropped", { drag, at, half }, path(index("lists", list)));

export const kanbanBook = book("Kanban", {
	stories: [
		story("starts with the week's three lists", {
			make: makeBoard,
			acts: [
				shows(byRole("region"), { count: 3 }),
				shows(within(listNamed("To do"), byRole("listitem")), { count: 3 }),
				shows(byText("+ Add another list")),
			],
		}),
		story("a card is added from the list's composer, which stays open", {
			make: makeBoard,
			acts: [
				clicks(within(listNamed("Done"), byText("+ Add a card"))),
				types(byLabel("Enter a title for this card…"), "Celebrate"),
				presses(byLabel("Enter a title for this card…"), "Enter", { value: "Celebrate" }),
				holds("at the end of Done", (root) => titles(root, 2).at(-1) === "Celebrate"),
				shows(byLabel("Enter a title for this card…"), { value: "" }),
				presses(byLabel("Enter a title for this card…"), "Escape"),
				shows(within(listNamed("Done"), byText("+ Add a card"))),
			],
		}),
		story("an empty title adds nothing", {
			make: makeBoard,
			acts: [
				clicks(within(listNamed("Doing"), byText("+ Add a card"))),
				clicks(byText("Add card")),
				holds("Doing still has one", (root) => titles(root, 1).length === 1),
			],
		}),
		story("a list is added after the last", {
			make: makeBoard,
			acts: [
				clicks(byText("+ Add another list")),
				types(byLabel("Enter list title…"), "Later"),
				clicks(byText("Add list")),
				shows(byRole("region"), { count: 4 }),
				holds("Later is last", (root) => root.lists.at(-1).title === "Later"),
			],
		}),
		story("a list is renamed where it is", {
			make: makeBoard,
			acts: [
				clicks(byText("Doing")),
				types(byLabel("List title"), "In progress"),
				presses(byLabel("List title"), "Enter", { value: "In progress" }),
				shows(listNamed("In progress")),
			],
		}),
		story("a card is edited, labelled and deleted", {
			make: makeBoard,
			acts: [
				clicks(cardIn("To do", 2)),
				types(byLabel("Card title"), "Try the Trello-like demo"),
				clicks(byLabel("green label")),
				clicks(byLabel("red label")),
				clicks(byText("Save")),
				holds(
					"renamed, green and red",
					(root) =>
						root.lists[0].cards[2].title === "Try the Trello-like demo" &&
						root.lists[0].cards[2].labels.join() === "green,red",
				),
				clicks(cardIn("To do", 0)),
				clicks(byText("Delete")),
				holds("the first card is gone", (root) => titles(root, 0)[0] === "Port the touch support"),
			],
		}),
		story("a card is dragged to another list, and within its own", {
			make: makeBoard,
			acts: [
				dropOn(1, cardDrag(0, 0), 0),
				holds(
					"at the top of Doing",
					(root) =>
						titles(root, 1).join() === "Write the drag and drop docs,Review the event routing",
				),
				holds("To do has two", (root) => titles(root, 0).length === 2),
				dropOn(0, cardDrag(0, 0), 2),
				holds(
					"moved below the other",
					(root) => titles(root, 0).join() === "Try the kanban demo,Port the touch support",
				),
				dropOn(2, cardDrag(1, 1), 1),
				holds(
					"into Done, at the end",
					(root) => titles(root, 2).at(-1) === "Review the event routing",
				),
			],
		}),
		story("a list is dragged before or after another", {
			make: makeBoard,
			acts: [
				dropOn(0, listDrag(2), 0, "before"),
				holds("Done first", (root) => root.lists.map((l) => l.title).join() === "Done,To do,Doing"),
				dropOn(2, listDrag(0), 0, "after"),
				holds(
					"Done last again",
					(root) => root.lists.map((l) => l.title).join() === "To do,Doing,Done",
				),
			],
		}),
		story("what is dropped from outside the page is nobody's", {
			make: makeBoard,
			acts: [
				sends("dropped", { drag: null, at: 0, half: "before" }, path(index("lists", 0))),
				holds("nothing moved", (root) => titles(root, 0).length === 3),
			],
		}),
		story("a list is deleted", {
			make: makeBoard,
			acts: [
				clicks(nth(byLabel("Delete this list"), 1)),
				holds("Doing is gone", (root) => root.lists.map((l) => l.title).join() === "To do,Done"),
			],
		}),
	],
});

// The example a playground, and the test beside this, reads: the board's views and its stories.
export default { views: defineKanbanViews, book: kanbanBook };
