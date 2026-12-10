// The board, as stories. What is done is done as whoever uses it would: clicks, typing, keys.
// A drop is told as the list hears it, since where among its cards it landed is read from a
// page: what was dragged (a Drag, at the path of the card or the list), where, and which half.

import { Drag, index, path } from "../../dist/tutuca.full.js";
import {
	always,
	anyEvent,
	applies,
	book,
	byLabel,
	byRole,
	byText,
	changes,
	clicks,
	has,
	holds,
	move,
	nth,
	presses,
	queries,
	sends,
	shows,
	showsNo,
	story,
	types,
	weighted,
	within,
} from "../../dist/tutuca.test.js";
import { makeBoard } from "./kanban.js";
import { defineKanbanViews } from "./web-views.js";

const listTitles = (root) => root.lists.map((one) => one.title);
// Every card of the board, whichever list holds it, in an order that says nothing of where.
const cardsOf = (root) =>
	root.lists
		.flatMap((one) => one.cards.map((each) => `${each.title} [${each.labels}]`))
		.sort()
		.join("\n");
const sortedListTitles = (root) => listTitles(root).sort().join("\n");
// A step is a drop when a list was told of one, or when one was fired on a page.
const isDrop = (act) => act.message?.name === "dropped" || act.type === "drop";
const listNamed = (title) => byRole("region", title);
const cardIn = (title, i) => nth(within(listNamed(title), byRole("listitem")), i);
const cardBox = byLabel("Enter a title for this card…");
const listBox = byLabel("Enter list title…");
const list = (at) => path(index("lists", at));
const card = (inList, at) => path(index("lists", inList), index("cards", at));
const cardDrag = (inList, at) => new Drag(card(inList, at), "card", null);
const listDrag = (at) => new Drag(list(at), "list", null);
const dropOn = (onList, drag, at = 0, half = "before") =>
	sends("dropped", { drag, at, half }, list(onList));
// The board's lists are these, by their titles and in this order. And a list's cards.
const hasLists = (...titles) => has({ lists: titles.map((title) => ({ title })) });
const hasCards = (ofList, ...titles) =>
	has({ cards: titles.map((title) => ({ title })) }, list(ofList));

// A drop as a run nobody wrote makes one: on any list, of any card or any list of the board.
// A page reads where it landed, so no event says it: the list is told, as in the stories.
const dropsSomething = (driver, choices) => {
	const { lists } = driver.root;
	if (lists.length === 0) return null;
	const to = choices.pick(lists.length);
	const from = choices.pick(lists.length);
	const card = choices.pick(lists[from].cards.length + 1);
	if (card === lists[from].cards.length)
		return dropOn(to, listDrag(from), 0, choices.bool() ? "after" : "before");
	return dropOn(to, cardDrag(from, card), choices.pick(lists[to].cards.length + 1));
};

export const kanbanBook = book("Kanban", {
	// What holds whatever is done, by a story or by a run nobody wrote.
	rules: [
		always(
			changes(
				"a drop loses no card and no list, and makes none",
				(before, after, act) =>
					!isDrop(act) ||
					(cardsOf(after) === cardsOf(before) &&
						sortedListTitles(after) === sortedListTitles(before)),
			),
		),
		always(
			holds("every list and every card has a title", (root) =>
				root.lists.every(
					(one) => one.title.trim() !== "" && one.cards.every((each) => each.title.trim() !== ""),
				),
			),
		),
		always(
			holds(
				"a composer that is closed holds nothing",
				(root) =>
					(root.addingList || root.newListTitle === "") &&
					root.lists.every((one) => one.adding || one.newTitle === ""),
			),
		),
	],
	// What a run nobody wrote does: what can be clicked, typed and pressed, and now and then a
	// drop.
	moves: [weighted([6, anyEvent()], [1, move("something is dropped on a list", dropsSomething)])],
	// Exploring stops where there are more lists and cards than tell anything new.
	bounds: holds(
		"there are four lists at most, of four cards at most",
		(root) => root.lists.length <= 4 && root.lists.every((one) => one.cards.length <= 4),
	),
	// Every message the board, a list and a card take is handled by some run: what the board
	// applies to a list in a drop too.
	cover: "messages",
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
				types(cardBox, "Celebrate"),
				presses(cardBox, "Enter", { value: "Celebrate" }),
				hasCards(2, "Ship the drawing example", "Celebrate"),
				shows(cardBox, { value: "" }),
				presses(cardBox, "Escape"),
				shows(within(listNamed("Done"), byText("+ Add a card"))),
			],
		}),
		story("an empty title adds nothing", {
			make: makeBoard,
			acts: [
				clicks(within(listNamed("Doing"), byText("+ Add a card"))),
				clicks(byText("Add card")),
				queries("count", 1, { path: list(1) }),
			],
		}),
		story("a list is added after the last", {
			make: makeBoard,
			acts: [
				clicks(byText("+ Add another list")),
				types(listBox, "Later"),
				clicks(byText("Add list")),
				shows(byRole("region"), { count: 4 }),
				hasLists("To do", "Doing", "Done", "Later"),
			],
		}),
		story("Escape closes the list composer and forgets what was typed", {
			make: makeBoard,
			acts: [
				clicks(byText("+ Add another list")),
				types(listBox, "Later"),
				presses(listBox, "Escape"),
				shows(byText("+ Add another list")),
				has({ addingList: false, newListTitle: "" }),
				hasLists("To do", "Doing", "Done"),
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
		story("Escape leaves a list's title as it was", {
			make: makeBoard,
			acts: [
				clicks(byText("Doing")),
				types(byLabel("List title"), "In progress"),
				presses(byLabel("List title"), "Escape"),
				showsNo(byLabel("List title")),
				shows(listNamed("Doing")),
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
				has({ title: "Try the Trello-like demo", labels: ["green", "red"] }, card(0, 2)),
				clicks(cardIn("To do", 0)),
				clicks(byText("Delete")),
				hasCards(0, "Port the touch support", "Try the Trello-like demo"),
			],
		}),
		story("Cancel leaves a card's title as it was", {
			make: makeBoard,
			acts: [
				clicks(cardIn("Doing", 0)),
				types(byLabel("Card title"), "Never mind"),
				clicks(byText("Cancel")),
				showsNo(byLabel("Card title")),
				has({ title: "Review the event routing", editing: false }, card(1, 0)),
			],
		}),
		story("a card is dragged to another list, and within its own", {
			make: makeBoard,
			acts: [
				dropOn(1, cardDrag(0, 0), 0),
				hasCards(1, "Write the drag and drop docs", "Review the event routing"),
				hasCards(0, "Port the touch support", "Try the kanban demo"),
				dropOn(0, cardDrag(0, 0), 2),
				hasCards(0, "Try the kanban demo", "Port the touch support"),
				dropOn(2, cardDrag(1, 1), 1),
				hasCards(2, "Ship the drawing example", "Review the event routing"),
			],
		}),
		story("a card dropped where it already is stays there", {
			make: makeBoard,
			acts: [
				dropOn(0, cardDrag(0, 1), 1),
				dropOn(0, cardDrag(0, 1), 2),
				hasCards(
					0,
					"Write the drag and drop docs",
					"Port the touch support",
					"Try the kanban demo",
				),
			],
		}),
		// What the board takes a card out of a list with, said to a list by itself.
		story("a list gives up the card at a place", {
			make: makeBoard,
			acts: [
				applies(list(0), "takeCard", { at: 1 }),
				hasCards(0, "Write the drag and drop docs", "Try the kanban demo"),
			],
		}),
		story("a list is dragged before or after another", {
			make: makeBoard,
			acts: [
				dropOn(0, listDrag(2), 0, "before"),
				hasLists("Done", "To do", "Doing"),
				dropOn(2, listDrag(0), 0, "after"),
				hasLists("To do", "Doing", "Done"),
			],
		}),
		story("what is dropped from outside the page is nobody's", {
			make: makeBoard,
			acts: [dropOn(0, null), queries("count", 3, { path: list(0) })],
		}),
		story("a list is deleted", {
			make: makeBoard,
			acts: [clicks(nth(byLabel("Delete this list"), 1)), hasLists("To do", "Done")],
		}),
	],
});

// The example a playground, and the test beside this, reads: the board's views and its stories.
export default { views: defineKanbanViews, book: kanbanBook };
