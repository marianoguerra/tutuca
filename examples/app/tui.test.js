// The example in a terminal: the same components as ./app.test.js drives through a page,
// driven through keys and read as text.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Host, infoOf, Target } from "../../dist/tutuca.full.js";
import { lint } from "../../dist/tutuca.lint.js";
import { LaidInput, TuiTarget } from "../../dist/tutuca.tui.js";
import { makeRoot as makeCounters } from "../counters/counters.js";
import { defineTuiViews as defineCounterTuiViews } from "../counters/tui-views.js";
import { makeRoot, makeScopes, todosToSave } from "./app.js";
import { fixedAnswers, SAVED } from "./fixed.js";
import { todoAppSpec } from "./todos.js";
import { defineAppTuiViews } from "./tui-views.js";

// A host and a terminal target joined as ./tui.js joins them, with a screen tall enough to
// show a whole tab. What a user does is said by what it is done to: the text of a button,
// which input it is.
const join = (root, defineViews, hostOptions = {}) => {
	const host = new Host(root, hostOptions);
	const target = new TuiTarget({ columns: 100, rows: 60 });
	defineViews(target);
	target.render(host.root);
	host.afterTurn((newRoot) => target.render(newRoot));
	const arrived = [];
	target.onMessage = (path, message) => {
		arrived.push(`${path} ${message.name}`);
		host.arrive(path, message);
		host.turn();
	};
	const labelled = (label) => target.focusables.filter((node) => node.lines?.[0] === label);
	const inputs = () => target.focusables.filter((node) => node instanceof LaidInput);
	return {
		host,
		target,
		arrived,
		text: () => target.text,
		// Presses the nth thing that says label: a button "[Add]", a checkbox "[ ] done".
		press(label, nth = 0) {
			const node = labelled(label)[nth];
			assert.ok(node !== undefined, `nothing says ${label} (${nth})`);
			target.focus(node);
			target.key({ key: "Enter" });
		},
		// Types into the nth input, a key at a time, then presses the keys after.
		type(nth, typed, ...keys) {
			target.focus(inputs()[nth]);
			for (const key of typed) target.key({ key });
			for (const key of keys) target.key({ key });
		},
		async settle() {
			await new Promise((resolve) => setTimeout(resolve, 0));
			host.turn();
		},
	};
};

const start = (savedTodos = []) => {
	const searches = [];
	const scopes = makeScopes(
		fixedAnswers(
			({ query }) =>
				new Promise((resolve) => {
					searches.push({ query, answer: (matches) => resolve({ query, matches }) });
				}),
		),
	);
	const hostReceived = [];
	const app = join(makeRoot(scopes, savedTodos), defineAppTuiViews, {
		on: { orderPlaced: (args) => hostReceived.push(args.number) },
		wait: () => () => {},
	});
	return { ...app, searches, hostReceived, tab: (title) => app.press(`[${title}]`) };
};

test("the terminal's views lint with no issues", () => {
	for (const define of [defineAppTuiViews, defineCounterTuiViews]) {
		const target = new Target("tui");
		define(target);
		assert.deepEqual(lint(target).map(String), []);
	}
});

test("counters, alone: the same components as the page's, on another target", () => {
	const app = join(makeCounters(), defineCounterTuiViews);
	assert.match(app.text(), /Total: 5/);
	app.press("[+]", 0);
	app.press("[-]", 1);
	assert.match(app.text(), /Total: 5/);
	app.press("[remove]", 0);
	assert.deepEqual(app.arrived, [".counters[0] inc", ".counters[1] dec", ".counters[0] remove"]);
	assert.match(app.text(), /Total: 4/);
	app.press("[Add a counter]");
	assert.equal(app.host.root.counters.length, 2);
});

test("tabs: selecting shows another panel, and its messages have its path", () => {
	const app = start();
	assert.match(app.text(), /What needs to be done\?/);
	app.tab("Counters");
	assert.equal(app.arrived.at(-1), ".titles[0] select");
	assert.match(app.text(), /Total: 5/);
	app.press("[+]", 1);
	assert.equal(app.arrived.at(-1), ".panels[0].counters[1] inc");
	assert.match(app.text(), /Total: 6/);
});

test("todos: Enter adds, the checkbox toggles, a filter shows its items", () => {
	const app = start(SAVED);
	app.type(0, " bread ", "Enter");
	assert.equal(app.arrived.at(-1), ".panels[1] addTodo");
	assert.deepEqual(todosToSave(app.host.root).at(-1), { title: "bread", completed: false });
	assert.match(app.text(), /3 items left/);
	app.press("[ ]", 0);
	assert.equal(app.arrived.at(-1), ".panels[1].todos[0] toggle");
	assert.match(app.text(), /\[x\] milk/);
	app.press("[Active]");
	assert.doesNotMatch(app.text(), /milk|eggs/);
	assert.match(app.text(), /\[ \] tea/);
	// The first one showing is the third of the list: its message goes where it really is.
	app.press("[×]", 0);
	assert.equal(app.arrived.at(-1), ".panels[1].todos[2] remove");
	app.press("[All]");
	app.press("[Clear completed]");
	assert.deepEqual(
		todosToSave(app.host.root).map((todo) => todo.title),
		["bread"],
	);
});

test("todos: edit takes the focus; Enter saves, Escape cancels, leaving saves", () => {
	const app = start(SAVED);
	app.press("[edit]", 0);
	assert.ok(app.target.focused instanceof LaidInput);
	assert.equal(app.target.focused.value, "milk");
	for (const key of ["!", "Enter"]) app.target.key({ key });
	assert.equal(app.host.root.panels[1].todos[0].title, "milk!");
	app.press("[edit]", 1);
	for (const key of ["?", "Escape"]) app.target.key({ key });
	assert.equal(app.host.root.panels[1].todos[1].title, "eggs");
	app.press("[edit]", 2);
	for (const key of ["s", "Tab"]) app.target.key({ key });
	assert.equal(app.arrived.at(-1), ".panels[1].todos[2] finishEdit");
	assert.equal(app.host.root.panels[1].todos[2].title, "teas");
});

test("todos: dragging one with the mouse onto another moves it there", () => {
	const app = start(SAVED);
	// Where a todo is on the screen: the row with its checkbox and title.
	const rowOf = (title) =>
		app
			.text()
			.split("\n")
			.findIndex((line) => line.includes(`] ${title}`));
	const drag = (from, onto) => {
		const [x, y] = [2, rowOf(from)];
		app.target.mouseDown(x, y);
		app.target.mouseMove(x, rowOf(onto));
		app.target.mouseUp(x, rowOf(onto));
	};
	drag("tea", "milk");
	assert.ok(app.arrived.includes(".panels[1].todos[0] dropOn"));
	assert.deepEqual(
		todosToSave(app.host.root).map((todo) => todo.title),
		["tea", "milk", "eggs"],
	);
	assert.equal(app.target.drag, null);
	// Pressed where it was picked up, the checkbox wasn't clicked: a drag is not a click.
	assert.deepEqual(
		todosToSave(app.host.root).map((todo) => todo.completed),
		[false, false, true],
	);
});

test("picker: picking puts the chosen component where the picker was", async () => {
	const app = start();
	app.tab("Picker");
	app.press("[A todo list]");
	assert.equal(app.arrived.at(-1), ".panels[2].options[1] pick");
	await app.settle();
	assert.equal(infoOf(app.host.root.panels[2]).isOf(todoAppSpec), true);
	app.type(0, "picked", "Enter");
	assert.equal(app.arrived.at(-1), ".panels[2] addTodo");
	assert.match(app.text(), /\[ \] picked/);
});

test("shops: add, reply and checkout, answered by the scope each shop was made in", async () => {
	const app = start();
	app.tab("Shops");
	app.press("[Add]", 0);
	app.host.turn();
	assert.match(app.text(), /in cart: 1/);
	assert.match(app.text(), /Tea × 1/);
	app.press("[Checkout]", 0);
	await app.settle();
	assert.match(app.text(), /Order A-1 placed at 12:00/);
	assert.deepEqual(app.hostReceived, ["A-1"]);
	// The other shop, made in the scope where orders fail.
	app.press("[Add all]", 1);
	app.host.turn();
	// The first shop's cart is empty again, so its Checkout can't have the focus: one is left.
	app.press("[Checkout]", 0);
	await app.settle();
	assert.match(app.text(), /Out of stock/);
});

test("search: typing asks, and the answer to the last query is shown", async () => {
	const app = start();
	app.tab("Search");
	app.type(0, "tea");
	assert.match(app.text(), /Searching…/);
	app.searches.at(-1).answer(["Green tea", "Oolong tea"]);
	await app.settle();
	assert.match(app.text(), /Matches for “tea”/);
	assert.match(app.text(), /Oolong tea/);
	const before = app.host.root.panels[4].others.length;
	app.press("[Add a search]");
	app.press("[×]", 0);
	app.host.turn();
	assert.equal(app.host.root.panels[4].others.length, before);
});

test("books: one loop filters, sorts and pages; a row's button reaches its book", () => {
	const app = start();
	app.tab("Books");
	assert.match(app.text(), /1–5 of 22/);
	assert.match(app.text(), /1 {3}Anna Karenina/);
	app.press("[Year]");
	assert.match(app.text(), /1 {3}Pride and Prejudice/);
	app.press("[›]");
	assert.match(app.text(), /6–10 of 22/);
	app.type(0, "austen");
	assert.match(app.text(), /1–3 of 3/);
	app.press("[☆]", 2);
	// Where it happened is a book, plain data: the message is for the list that holds it.
	assert.equal(app.arrived.at(-1), ".panels[5].books[4] toggleFavorite");
	assert.equal(app.host.root.panels[5].books.find((book) => book.favorite).title, "Persuasion");
	app.press("[ ] Favorites only");
	assert.match(app.text(), /1–1 of 1/);
});

test("json: Edit puts another view on the whole tree, and a row's button is its item's", () => {
	const app = start();
	app.tab("JSON");
	assert.match(app.text(), /"name": "tutuca"/);
	assert.doesNotMatch(app.text(), /Preview/);
	app.press("[Edit]");
	assert.match(app.text(), /Preview/);
	assert.match(app.text(), /\[\+ key\]/);
	const json = () => app.host.root.panels[6].value.toJson();
	// The first × is the first entry's: the entry asks, the object that holds it removes it.
	app.press("[×]", 0);
	assert.equal(app.arrived.at(-1), ".panels[6].value.entries[0] remove");
	app.host.turn();
	assert.equal("name" in json(), false);
	app.press("[true]");
	assert.equal(json().private, false);
	app.press("[View]");
	assert.doesNotMatch(app.text(), /\[\+ key\]/);
});

test("tracker: a tap counts where the thing is, against the goal of the section it is shown in", async () => {
	const app = start();
	app.tab("Tracker");
	assert.match(app.text(), /\[Drink water 0 \/ 3\]/);
	assert.match(app.text(), /\[Drink water 0 \/ 8\]/);
	app.press("[Drink water 0 / 8]");
	await app.settle();
	app.host.turn();
	assert.match(app.text(), /\[Drink water 1 \/ 3 at 12:00\]/);
	assert.match(app.text(), /\[Drink water 1 \/ 8 at 12:00\]/);
	assert.match(app.text(), /Last logged/);
});
