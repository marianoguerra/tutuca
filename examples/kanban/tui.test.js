// The board in a terminal: the components ./stories.js drives through a page's views, driven
// through keys and the mouse and read as text.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Host, Target } from "../../dist/tutuca.full.js";
import { lint } from "../../dist/tutuca.lint.js";
import { LaidInput, TuiTarget } from "../../dist/tutuca.tui.js";
import { makeBoard } from "./kanban.js";
import { defineKanbanTuiViews } from "./tui-views.js";

// A host and a terminal target joined as ./tui.js joins them. What a user does is said by
// what it is done to: what a button or a title says, which input it is, where a text is on
// the screen.
const start = (columns = 80) => {
	const host = new Host(makeBoard());
	const target = new TuiTarget({ columns, rows: 40 });
	defineKanbanTuiViews(target);
	target.render(host.root);
	host.afterTurn((root) => target.render(root));
	const arrived = [];
	target.onMessage = (path, message) => {
		arrived.push(`${path} ${message.name}`);
		host.arrive(path, message);
		host.turn();
	};
	const saying = (label) => target.focusables.filter((node) => node.lines?.[0] === label);
	// The cell a text starts at.
	const cellOf = (said) => {
		const lines = target.text.split("\n");
		const y = lines.findIndex((line) => line.includes(said));
		assert.notEqual(y, -1, `nothing says ${said}`);
		return [lines[y].indexOf(said), y];
	};
	return {
		host,
		target,
		arrived,
		text: () => target.text,
		titles: (list) => host.root.lists[list].cards.map((card) => card.title),
		lists: () => host.root.lists.map((list) => list.title),
		// Presses the nth thing that says label: a button "[Save]", a title "To do".
		press(label, nth = 0) {
			const node = saying(label)[nth];
			assert.ok(node !== undefined, `nothing says ${label} (${nth})`);
			target.focus(node);
			target.key({ key: "Enter" });
		},
		// Types into the input that has the focus, a key at a time, then presses the keys after.
		type(typed, ...keys) {
			assert.ok(target.focused instanceof LaidInput, "no input has the focus");
			for (const key of typed) target.key({ key });
			for (const key of keys) target.key({ key });
		},
		// Drags what says `from` to `rows` under where `onto` is said.
		drag(from, onto, rows = 0) {
			const [x, y] = cellOf(from);
			const [toX, toY] = cellOf(onto);
			target.mouseDown(x, y);
			target.mouseMove(toX, toY + rows);
			target.mouseUp(toX, toY + rows);
		},
	};
};

test("the terminal's views lint with no issues", () => {
	const target = new Target("tui");
	defineKanbanTuiViews(target);
	assert.deepEqual(lint(target).map(String), []);
});

test("the board shows its lists side by side, each with its cards", () => {
	const board = start();
	const header = board
		.text()
		.split("\n")
		.find((line) => line.includes("To do"));
	assert.match(header, /To do +3 \[×\].*Doing +1 \[×\].*Done +1 \[×\]/);
	assert.match(board.text(), /Port the touch support/);
	assert.match(board.text(), /\[\+ Add another list\]/);
});

test("a card is added from the list's composer, which stays open", () => {
	const board = start();
	board.press("[+ Add a card]", 2);
	board.type("Celebrate", "Enter");
	assert.deepEqual(board.titles(2), ["Ship the drawing example", "Celebrate"]);
	assert.ok(board.target.focused instanceof LaidInput);
	board.type("", "Escape");
	assert.equal(board.host.root.lists[2].adding, false);
});

test("Enter on a card's title edits it: its title, its labels, and it is deleted", () => {
	const board = start();
	board.press("Try the kanban demo");
	board.type(" twice", "Enter");
	assert.equal(board.titles(0)[2], "Try the kanban demo twice");
	board.press("Try the kanban demo twice");
	board.press("[○ red]");
	board.press("[○ green]");
	assert.match(board.text(), /\[● green\] \[○ yellow\]/);
	board.press("[Save]");
	// In the order the labels have, not the one they were put on in.
	assert.deepEqual(board.host.root.lists[0].cards[2].labels, ["green", "red"]);
	board.press("Try the kanban demo twice");
	board.press("[Delete]");
	assert.deepEqual(board.titles(0), ["Write the drag and drop docs", "Port the touch support"]);
});

test("Enter on a list's title renames it, and its × takes it away", () => {
	const board = start();
	board.press("Doing");
	board.type("!", "Enter");
	assert.deepEqual(board.lists(), ["To do", "Doing!", "Done"]);
	board.press("[×]", 1);
	assert.deepEqual(board.lists(), ["To do", "Done"]);
});

test("a list is added from the composer beside the board's title", () => {
	// Wide enough for a fourth list.
	const board = start(110);
	board.press("[+ Add another list]");
	board.type("Later", "Enter", "Escape");
	assert.deepEqual(board.lists(), ["To do", "Doing", "Done", "Later"]);
	assert.match(board.text(), /Later +0 \[×\]/);
});

test("a card dragged onto another list goes where among its cards it is let go", () => {
	const board = start();
	// Onto the first row of Doing's card: above its middle, so before it.
	board.drag("Try the kanban demo", "Review the event");
	// The drop is the list's: what it tells the board goes up from there.
	assert.equal(board.arrived.at(-1), ".lists[1] dropped");
	assert.deepEqual(board.titles(1), ["Try the kanban demo", "Review the event routing"]);
	assert.deepEqual(board.titles(0), ["Write the drag and drop docs", "Port the touch support"]);
	// Onto Done's button under its card: after it.
	board.drag("Port the touch support", "Ship the drawing", 3);
	assert.deepEqual(board.titles(2), ["Ship the drawing example", "Port the touch support"]);
	assert.equal(board.target.drag, null);
	// Pressed where it was picked up, the card isn't being edited: a drag is not a click.
	assert.equal(board.host.root.lists[2].cards[1].editing, false);
});

test("a card dragged within its list moves there", () => {
	const board = start();
	board.drag("Try the kanban demo", "Write the drag and");
	assert.deepEqual(board.titles(0), [
		"Try the kanban demo",
		"Write the drag and drop docs",
		"Port the touch support",
	]);
});

test("a list dragged by its header goes to the half of another it is let go on", () => {
	const board = start();
	board.drag("Done", "To do");
	assert.deepEqual(board.lists(), ["Done", "To do", "Doing"]);
	// The right half of the last list: after it.
	const [x, y] = [board.text().split("\n")[3].indexOf("Doing") + 20, 3];
	const [fromX, fromY] = [board.text().split("\n")[3].indexOf("Done"), 3];
	board.target.mouseDown(fromX, fromY);
	board.target.mouseMove(x, y);
	board.target.mouseUp(x, y);
	assert.deepEqual(board.lists(), ["To do", "Doing", "Done"]);
});
