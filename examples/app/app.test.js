// The example, joined as its main.js joins it.

import assert from "node:assert/strict";
import { test } from "node:test";
// biome-ignore lint/correctness/noUnresolvedImports: jsdom uses conditional exports that Node resolves.
import { JSDOM } from "jsdom";
import { DomTarget, infoOf, message, Target } from "../../dist/tutuca.full.js";
import { lint } from "../../dist/tutuca.lint.js";
import { Driver } from "../../dist/tutuca.test.js";
import { counterListSpec } from "../counters/counters.js";
import {
	defineAppViews,
	makeRoot,
	makeScopes,
	SHOPS,
	shopsToSave,
	todoAppPath,
	todosToSave,
} from "./app.js";
import { fixedAnswers, SAVED } from "./fixed.js";
import { filterOfHash, todoAppSpec } from "./todos.js";

// Every driver a test started: what any of them found wrong is looked at in the end.
const drivers = [];

const start = (savedTodos = [], savedShops = SHOPS) => {
	const { window } = new JSDOM('<div id="app"></div>');
	const container = window.document.getElementById("app");
	// Who answers the shops, here: at once, and always the same. Searches are answered when a
	// test says so: searches holds what was asked, its signal, and how to answer it.
	const searches = [];
	const scopes = makeScopes(
		fixedAnswers(
			({ query }, { signal }) =>
				new Promise((resolve) => {
					searches.push({ query, signal, answer: (matches) => resolve({ query, matches }) });
				}),
		),
	);
	const hostReceived = [];
	const target = new DomTarget(container);
	defineAppViews(target);
	let displays = 0;
	const display = target.display.bind(target);
	target.display = (tree) => {
		displays += 1;
		display(tree);
	};
	// The driver joins the host and the target, checks the root as it changes, and keeps the
	// time for the searches' time limit: nothing passes until elapse().
	const driver = new Driver(makeRoot(scopes, savedTodos, "all", savedShops), {
		target,
		on: { orderPlaced: (args) => hostReceived.push(`orderPlaced ${args.number}`) },
	});
	drivers.push(driver);
	const { host } = driver;
	const arrived = [];
	const deliver = target.onMessage;
	target.onMessage = (path, message) => {
		arrived.push(`${path} ${message.name}`);
		deliver(path, message);
	};
	const find = (selector) => container.querySelector(selector);
	const findAll = (selector) => [...container.querySelectorAll(selector)];
	return {
		window,
		container,
		host,
		scopes,
		searches,
		driver,
		elapse: (milliseconds) => driver.elapse(milliseconds),
		arrived,
		hostReceived,
		displays: () => displays,
		// Lets promises that are settled run what waits on them, then runs what they pushed.
		async settle() {
			await new Promise((resolve) => setTimeout(resolve, 0));
			driver.settle();
		},
		find,
		findAll,
		click: (domElement) => domElement.click(),
		doubleClick: (domElement) =>
			domElement.dispatchEvent(new window.MouseEvent("dblclick", { bubbles: true })),
		// What a user typing does: the input's value changes, and an input event says so.
		type: (domElement, text) => {
			domElement.value = text;
			domElement.dispatchEvent(new window.Event("input", { bubbles: true }));
		},
		press: (domElement, key) =>
			domElement.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true })),
		add(title) {
			this.type(find(".new-todo"), title);
			this.press(find(".new-todo"), "Enter");
		},
		titles: () => findAll(".todo-list label").map((label) => label.textContent),
		todos: () => todosToSave(host.root),
		setFilter(filter) {
			driver.send(message("setFilter", { filter }), todoAppPath);
		},
		selectTab: (index) => findAll(".tab")[index].click(),
	};
};

test("lint finds nothing wrong in the components and their views", () => {
	const scopes = makeScopes(fixedAnswers());
	const target = new Target("dom");
	defineAppViews(target);
	assert.deepEqual(lint(target, { scope: scopes.app }).map(String), []);
});

test(`todos: nothing but the input when there are none`, () => {
	const app = start();
	assert.ok(app.find(".new-todo"));
	assert.equal(app.find(".main"), null);
	assert.equal(app.find(".footer"), null);
});

test(`todos: Enter adds a trimmed todo and clears the input`, () => {
	const app = start();
	app.add("  milk  ");
	assert.deepEqual(app.titles(), ["milk"]);
	assert.equal(app.find(".new-todo").value, "");
	assert.equal(app.find(".todo-count").textContent, "1 item left");
	app.add("   ");
	app.type(app.find(".new-todo"), "eggs");
	app.press(app.find(".new-todo"), "a");
	assert.deepEqual(app.titles(), ["milk"]);
	app.press(app.find(".new-todo"), "Enter");
	assert.deepEqual(app.titles(), ["milk", "eggs"]);
	assert.equal(app.find(".todo-count").textContent, "2 items left");
});

test(`todos: toggling one, and all`, () => {
	const app = start(SAVED);
	assert.deepEqual(
		app.findAll(".todo-list li").map((li) => li.classList.contains("completed")),
		[false, true, false],
	);
	assert.equal(app.findAll(".toggle")[1].checked, true);
	app.click(app.findAll(".toggle")[0]);
	assert.equal(app.arrived.at(-1), ".panels[1].todos[0] toggle");
	assert.equal(app.todos()[0].completed, true);
	assert.equal(app.find(".todo-count").textContent, "1 item left");

	app.click(app.find(".toggle-all"));
	assert.deepEqual(
		app.todos().map((todo) => todo.completed),
		[true, true, true],
	);
	assert.equal(app.find(".toggle-all").checked, true);
	app.click(app.find(".toggle-all"));
	assert.deepEqual(
		app.todos().map((todo) => todo.completed),
		[false, false, false],
	);
});

test(`todos: destroy removes that one`, () => {
	const app = start(SAVED);
	app.click(app.findAll(".destroy")[1]);
	assert.deepEqual(app.titles(), ["milk", "tea"]);
	assert.equal(app.host.queue.isEmpty, true);
});

test(`todos: dragging one onto another moves it there`, () => {
	const app = start(SAVED);
	const before = app.titles();
	const fire = (domElement, type) =>
		domElement.dispatchEvent(new app.window.Event(type, { bubbles: true, cancelable: true }));
	const drag = (from, onto) => {
		const items = app.findAll(".todo-list li");
		fire(items[from], "dragstart");
		fire(items[onto], "dragover");
		// No pointer in these events: the drop is on the first half, before the todo.
		fire(items[onto], "drop");
		fire(items[from], "dragend");
	};
	drag(2, 0);
	assert.deepEqual(app.titles(), [before[2], before[0], before[1]]);
	assert.deepEqual(app.arrived.slice(-1), [".panels[1].todos[0] dropOn"]);
	drag(0, 2);
	assert.deepEqual(app.titles(), [before[0], before[2], before[1]]);
	// Dropped on itself, nothing moves; and nothing is left marked.
	drag(1, 1);
	assert.deepEqual(app.titles(), [before[0], before[2], before[1]]);
	assert.equal(app.find("[data-dragging], [data-draggingover]"), null);
	assert.equal(app.host.queue.isEmpty, true);
});

test(`todos: clear completed, shown only when there is something to clear`, () => {
	const app = start(SAVED);
	app.click(app.find(".clear-completed"));
	assert.deepEqual(app.titles(), ["milk", "tea"]);
	assert.equal(app.find(".clear-completed"), null);
});

test(`todos: each filter shows its items, and a click reaches the right todo`, () => {
	const app = start(SAVED);
	app.setFilter("active");
	assert.deepEqual(app.titles(), ["milk", "tea"]);
	assert.equal(app.find(".filters .selected").textContent, "Active");
	// "tea" is second on the page and third in the list.
	app.click(app.findAll(".toggle")[1]);
	assert.equal(app.arrived.at(-1), ".panels[1].todos[2] toggle");
	assert.deepEqual(app.titles(), ["milk"]);
	app.setFilter("completed");
	assert.deepEqual(app.titles(), ["eggs", "tea"]);
	app.click(app.findAll(".destroy")[1]);
	assert.deepEqual(
		app.todos().map((todo) => todo.title),
		["milk", "eggs"],
	);
	app.setFilter("all");
	assert.deepEqual(app.titles(), ["milk", "eggs"]);
	assert.equal(app.find(".filters .selected").textContent, "All");
});

test(`todos: double click edits; Enter saves, Escape cancels`, () => {
	const app = start(SAVED);
	assert.equal(app.find(".edit"), null);
	app.doubleClick(app.findAll(".todo-list label")[0]);
	const edit = app.find(".edit");
	assert.equal(edit.value, "milk");
	assert.equal(app.window.document.activeElement, edit);
	assert.equal(app.find(".todo-list li").classList.contains("editing"), true);
	app.type(app.find(".edit"), " oat milk ");
	app.press(app.find(".edit"), "Enter");
	assert.equal(app.find(".edit"), null);
	assert.deepEqual(app.titles(), ["oat milk", "eggs", "tea"]);

	app.doubleClick(app.findAll(".todo-list label")[1]);
	app.type(app.find(".edit"), "changed");
	app.press(app.find(".edit"), "Escape");
	assert.equal(app.find(".edit"), null);
	assert.deepEqual(app.titles(), ["oat milk", "eggs", "tea"]);
	// Leaving the input as the edit ends is not a second message.
	assert.equal(app.arrived.filter((line) => line.endsWith("finishEdit")).length, 0);
});

test(`todos: leaving the input saves, and an empty title removes the todo`, () => {
	const app = start(SAVED);
	app.doubleClick(app.findAll(".todo-list label")[2]);
	app.type(app.find(".edit"), "green tea");
	app.find(".edit").blur();
	assert.equal(app.arrived.at(-1), ".panels[1].todos[2] finishEdit");
	assert.deepEqual(app.titles(), ["milk", "eggs", "green tea"]);

	app.doubleClick(app.findAll(".todo-list label")[0]);
	app.type(app.find(".edit"), "  ");
	app.press(app.find(".edit"), "Enter");
	assert.deepEqual(app.titles(), ["eggs", "green tea"]);
});

test(`tabs: selecting shows another panel, and its messages have its path`, () => {
	const app = start();
	assert.equal(app.find(".tab.selected").textContent, "Todos");
	assert.ok(app.find(".todoapp"));
	app.selectTab(0);
	// Where it happened: on an item of the titles. It is for the tabs, which hold them.
	assert.equal(app.arrived.at(-1), ".titles[0] select");
	assert.equal(app.find(".tab.selected").textContent, "Counters");
	assert.equal(app.find(".todoapp"), null);
	assert.equal(app.find(".total").textContent, "Total: 5");
	app.click(app.findAll(".counter")[1].querySelectorAll("button")[1]);
	assert.equal(app.arrived.at(-1), ".panels[0].counters[1] inc");
	assert.equal(app.find(".total").textContent, "Total: 6");
	// What a panel held is still there when its tab is shown again.
	app.selectTab(1);
	app.add("milk");
	app.selectTab(0);
	app.selectTab(1);
	assert.deepEqual(app.titles(), ["milk"]);
});

test(`picker: picking puts the chosen component where the picker was`, async () => {
	const app = start();
	app.selectTab(2);
	assert.deepEqual(
		app.findAll(".option").map((button) => button.textContent),
		[
			"A list of counters",
			"A todo list",
			"Two shops",
			"Searches",
			"A list of books",
			"A JSON editor",
			"A tracker",
		],
	);
	// What is offered is data: nothing is made until it is picked.
	assert.equal(app.host.root.panels[2].options[1].example, "todos");
	app.click(app.findAll(".option")[1]);
	assert.equal(app.arrived.at(-1), ".panels[2].options[1] pick");
	await app.settle();
	assert.equal(app.find(".picker"), null);
	assert.equal(infoOf(app.host.root.panels[2]).isOf(todoAppSpec), true);
	// And it works where it now is.
	app.add("picked");
	assert.equal(app.arrived.at(-1), ".panels[2] addTodo");
	assert.deepEqual(app.titles(), ["picked"]);
	// The other todo app, in its own tab, is another one.
	app.selectTab(1);
	assert.deepEqual(app.titles(), []);
});

test(`picker: the other option`, async () => {
	const app = start();
	app.selectTab(2);
	app.click(app.findAll(".option")[0]);
	await app.settle();
	assert.equal(infoOf(app.host.root.panels[2]).isOf(counterListSpec), true);
	app.click(app.find(".add"));
	assert.equal(app.arrived.at(-1), ".panels[2] add");
	assert.equal(app.findAll(".counter").length, 1);
});

test(`picker: any example of the app, made when it is picked`, async () => {
	const app = start();
	app.selectTab(2);
	app.click(app.findAll(".option")[4]);
	await app.settle();
	assert.equal(app.find(".picker"), null);
	assert.notEqual(app.find(".books"), null);
	assert.equal(app.findAll(".book").length > 0, true);
});

test("typing keeps the input and its focus", () => {
	const app = start(SAVED);
	const input = app.find(".new-todo");
	input.focus();
	app.type(input, "b");
	app.type(input, "br");
	assert.equal(app.find(".new-todo"), input);
	assert.equal(app.window.document.activeElement, input);
	assert.equal(input.value, "br");
	// And the items stay the same nodes when one before them goes.
	const items = app.findAll(".todo-list li");
	app.click(app.findAll(".destroy")[0]);
	assert.deepEqual(app.findAll(".todo-list li"), [items[1], items[2]]);
	assert.equal(app.window.document.activeElement, input);
});

test("what is stored, and the filter a hash names", () => {
	const app = start(SAVED);
	assert.deepEqual(app.todos(), SAVED);
	app.add("new");
	assert.deepEqual(app.todos().at(-1), { title: "new", completed: false });
	assert.equal(filterOfHash("#/active"), "active");
	assert.equal(filterOfHash("#/completed"), "completed");
	assert.equal(filterOfHash("#/"), "all");
	assert.equal(filterOfHash(""), "all");
});

test("the toggle-all checkbox is neither on nor off when only some are done", () => {
	const app = start(SAVED);
	const toggleAll = app.find(".toggle-all");
	const done = app.todos().filter((todo) => todo.completed).length;
	assert.equal(toggleAll.indeterminate, done > 0 && done < SAVED.length);
	app.click(toggleAll);
	assert.equal(app.find(".toggle-all").indeterminate, false);
	app.click(app.findAll(".todo-list .toggle")[0]);
	assert.equal(app.find(".toggle-all").indeterminate, true);
	// The label is the checkbox's by the property names of class and for.
	const label = app.find(".toggle-all-label");
	assert.equal(label.getAttribute("for"), "toggle-all");
	assert.equal(label.control, app.find(".toggle-all"));
});

test("shops are stored as refs, and made again in the scope each was made in", () => {
	const app = start();
	assert.deepEqual(shopsToSave(app.host.root), SHOPS);
	// The other way around: what was stored says where each is made, not which side it is on.
	const swapped = start([], [SHOPS[1], SHOPS[0]]);
	const { left, right } = swapped.host.root.panels[3];
	assert.equal(infoOf(left).scope, swapped.scopes.demo);
	assert.equal(infoOf(right).scope, swapped.scopes.app);
	assert.equal(left.title, "Shop out of stock");
	// Everything in a shop was made in its scope: its init made the products there.
	assert.equal(left.catalog.products.length, 3);
	assert.equal(infoOf(left.catalog.products[0]).scope, swapped.scopes.demo);
	assert.equal(infoOf(left.cart).scope, swapped.scopes.demo);
	assert.deepEqual(shopsToSave(swapped.host.root), [SHOPS[1], SHOPS[0]]);
});

// The shops: the fourth tab. The left one is made in the scope `app`, the right in `app/demo`.
const startShops = () => {
	const app = start();
	app.selectTab(3);
	const shop = (index) => {
		const section = app.findAll(".shop")[index];
		return {
			section,
			products: () => [...section.querySelectorAll(".product")],
			addButtons: () => [...section.querySelectorAll(".add-product")],
			inCart: () =>
				[...section.querySelectorAll(".product")].map(
					(li) => li.querySelector(".in-cart")?.textContent ?? "",
				),
			lines: () => [...section.querySelectorAll(".line .name")].map((span) => span.textContent),
			total: () => section.querySelector(".cart-total").textContent,
			checkout: () => section.querySelector(".checkout"),
			text: (selector) => section.querySelector(selector)?.textContent ?? null,
		};
	};
	return { app, left: shop(0), right: shop(1) };
};

test("shops: a product's Add reaches the cart, and the cart's reply reaches the product", () => {
	const { app, left, right } = startShops();
	assert.equal(left.text(".empty"), "Nothing yet.");
	app.click(left.addButtons()[1]);
	assert.equal(app.arrived.at(-1), ".panels[3].left.catalog.products[1] add");
	assert.deepEqual(left.lines(), ["Coffee × 1"]);
	assert.deepEqual(left.inCart(), ["", "in cart: 1", ""]);
	assert.equal(left.total(), "Total: $6");
	app.click(left.addButtons()[1]);
	app.click(left.addButtons()[0]);
	assert.deepEqual(left.lines(), ["Coffee × 2", "Tea × 1"]);
	assert.deepEqual(left.inCart(), ["in cart: 1", "in cart: 2", ""]);
	assert.equal(left.total(), "Total: $16");
	// The other shop is another shop.
	assert.deepEqual(right.lines(), []);
	assert.equal(app.host.queue.isEmpty, true);
});

test("shops: Add all is many messages and one more display", () => {
	const { app, left } = startShops();
	const before = app.displays();
	app.click(left.section.querySelector(".add-all"));
	assert.deepEqual(left.lines(), ["Tea × 1", "Coffee × 1", "Mug × 1"]);
	assert.deepEqual(left.inCart(), ["in cart: 1", "in cart: 1", "in cart: 1"]);
	assert.equal(left.total(), "Total: $19");
	// The click itself changed nothing to show; everything it caused was shown once.
	assert.equal(app.displays() - before, 1);
});

test("shops: checkout asks, waits, and then the order is placed", async () => {
	const { app, left } = startShops();
	assert.equal(left.checkout().disabled, true);
	app.click(left.addButtons()[2]);
	assert.equal(left.checkout().disabled, false);
	app.click(left.checkout());
	// Asked, not answered: the promise hasn't settled.
	assert.equal(left.checkout().textContent, "Placing…");
	assert.equal(left.checkout().disabled, true);
	assert.deepEqual(left.lines(), ["Mug × 1"]);
	assert.deepEqual(app.hostReceived, []);

	await app.settle();
	assert.equal(left.checkout().textContent, "Checkout");
	assert.deepEqual(left.lines(), []);
	assert.deepEqual(left.inCart(), ["", "", ""]);
	assert.equal(left.text(".order"), "Order A-1 placed at 12:00");
	assert.equal(left.text(".error"), null);
	// The notification nobody in the tree handles got to the host.
	assert.deepEqual(app.hostReceived, ["orderPlaced A-1"]);
	assert.equal(app.host.queue.isEmpty, true);
});

test("shops: the same shop in another scope gets another answer", async () => {
	const { app, right } = startShops();
	app.click(right.addButtons()[0]);
	app.click(right.checkout());
	assert.equal(right.checkout().textContent, "Placing…");
	await app.settle();
	assert.equal(right.text(".error"), "Out of stock");
	assert.deepEqual(right.lines(), ["Tea × 1"]);
	assert.equal(right.text(".order"), null);
	assert.equal(right.checkout().disabled, false);
	assert.deepEqual(app.hostReceived, []);
});

// The searches: the fifth tab. One pinned search, never given (the field's default), and two
// others.
const startSearches = () => {
	const app = start();
	app.selectTab(4);
	const search = (index) => {
		const at = () => app.findAll(".search")[index];
		return {
			at,
			type: (text) => app.type(at().querySelector(".search-input"), text),
			text: (selector) => at().querySelector(selector)?.textContent ?? null,
			matches: () => [...at().querySelectorAll(".match")].map((li) => li.textContent),
		};
	};
	return { app, pinned: search(0), first: search(1), second: search(2) };
};

test("searches: the pinned search is a default, and it asks where the board was made", async () => {
	const { app, pinned } = startSearches();
	assert.equal(infoOf(app.host.root.panels[4].pinned).scope.name, "app");
	assert.equal(app.findAll(".search").length, 3);
	// Only the others can be removed.
	assert.equal(pinned.at().querySelector(".remove"), null);
	pinned.type("tea");
	assert.equal(pinned.text(".searching"), "Searching… ");
	assert.deepEqual(
		app.searches.map((each) => each.query),
		["tea"],
	);
	app.searches[0].answer(["Green tea", "Teacake"]);
	await app.settle();
	assert.equal(pinned.text(".searching"), null);
	assert.equal(pinned.text(".matches-for"), "Matches for “tea”");
	assert.deepEqual(pinned.matches(), ["Green tea", "Teacake"]);
	assert.equal(pinned.text(".counts"), "asked 1 · gave up 0");
});

test("searches: typing again gives up the search before, whose answer comes too late", async () => {
	const { app, pinned } = startSearches();
	pinned.type("te");
	pinned.type("tea");
	const [te, tea] = app.searches;
	assert.equal(te.signal.aborted, true);
	assert.equal(tea.signal.aborted, false);
	// The answers come back in the other order.
	tea.answer(["Green tea"]);
	te.answer(["Green tea", "Teacake"]);
	await app.settle();
	assert.equal(pinned.text(".matches-for"), "Matches for “tea”");
	assert.deepEqual(pinned.matches(), ["Green tea"]);
	assert.equal(pinned.text(".counts"), "asked 2 · gave up 1");
	// Emptying the input gives up what is waiting and asks nothing.
	pinned.type("tea!");
	pinned.type("");
	assert.equal(app.searches.length, 3);
	assert.equal(app.searches[2].signal.aborted, true);
	assert.equal(pinned.text(".matches"), null);
	assert.equal(pinned.text(".counts"), "asked 3 · gave up 2");
});

test("searches: past the time limit a search says so, and drops a late answer", async () => {
	const { app, pinned } = startSearches();
	pinned.type("slow");
	assert.equal(app.driver.timers[0].due, 1500);
	app.elapse(1500);
	assert.equal(pinned.text(".error"), "No answer in 1.5 s ");
	assert.equal(app.searches[0].signal.aborted, true);
	app.searches[0].answer(["Slow tea"]);
	await app.settle();
	assert.equal(pinned.text(".matches"), null);
});

test("searches: an answer for a removed search doesn't land on the one in its place", async () => {
	const { app, first } = startSearches();
	first.type("coffee");
	app.click(app.find(".remove-first"));
	// The second is the first of the others now, at the path the answer was asked from.
	assert.equal(app.findAll(".search").length, 2);
	assert.equal(first.at().querySelector(".search-input").value, "");
	app.searches[0].answer(["Turkish coffee"]);
	await app.settle();
	assert.equal(first.text(".matches"), null);
	assert.equal(first.text(".counts"), "asked 0 · gave up 0");
	assert.equal(app.host.queue.isEmpty, true);
});

test("searches: a search removed by its own button, and one added in its scope", () => {
	const { app, second } = startSearches();
	app.click(second.at().querySelector(".remove"));
	assert.equal(app.findAll(".search").length, 2);
	app.click(app.find(".add-search"));
	assert.equal(app.findAll(".search").length, 3);
	const added = app.host.root.panels[4].others.at(-1);
	assert.equal(infoOf(added).scope.name, "app");
	assert.equal(added.removable, true);
});

// The books: the sixth tab. 22 books, 5 a page, sorted by title.
const startBooks = () => {
	const app = start();
	app.selectTab(5);
	return {
		app,
		titles: () => app.findAll(".book .title").map((span) => span.textContent),
		ranks: () => app.findAll(".book .rank").map((span) => span.textContent),
		marks: () => app.findAll(".book mark").map((mark) => mark.textContent),
		summary: () => app.find(".pager .summary").textContent,
		pages: () => app.findAll(".pager .page").map((button) => button.textContent),
		current: () => app.find(".pager .page.current").textContent,
		filter: (text) => app.type(app.find(".books-query"), text),
		sortBy: (by) => {
			const select = app.find(".books-sort");
			select.value = by;
			select.dispatchEvent(new app.window.Event("change", { bubbles: true }));
		},
		row: (title) =>
			app.findAll(".book").find((li) => li.querySelector(".title").textContent === title),
	};
};

test("books: the first page, in order, ranked, with a pager", () => {
	const books = startBooks();
	assert.deepEqual(books.titles(), [
		"Anna Karenina",
		"Bleak House",
		"Crime and Punishment",
		"Dracula",
		"Emma",
	]);
	assert.deepEqual(books.ranks(), ["1", "2", "3", "4", "5"]);
	assert.equal(books.summary(), "1–5 of 22");
	assert.deepEqual(books.pages(), ["1", "2", "3", "4", "5"]);
	assert.equal(books.current(), "1");
	assert.equal(books.app.find(".pager .previous").disabled, true);
});

test("books: pages go on in the same order, and the last one is short", () => {
	const books = startBooks();
	books.app.click(books.app.find(".pager .next"));
	assert.deepEqual(books.ranks(), ["6", "7", "8", "9", "10"]);
	assert.equal(books.titles()[0], "Frankenstein");
	assert.equal(books.current(), "2");
	books.app.click(books.app.findAll(".pager .page")[4]);
	assert.deepEqual(books.titles(), ["War and Peace", "Wuthering Heights"]);
	assert.equal(books.summary(), "21–22 of 22");
	assert.equal(books.app.find(".pager .next").disabled, true);
});

test("books: a row is where its book really is, whatever page it is on", () => {
	const books = startBooks();
	books.app.click(books.app.findAll(".pager .page")[2]);
	// The first row of page 3 is the eleventh in order: Middlemarch, the first of the list.
	assert.equal(books.titles()[0], "Middlemarch");
	books.app.click(books.row("Middlemarch").querySelector(".star"));
	assert.equal(books.app.arrived.at(-1), ".panels[5].books[0] toggleFavorite");
	assert.equal(books.app.host.root.panels[5].books[0].favorite, true);
	assert.equal(books.row("Middlemarch").querySelector(".star").textContent, "★");
	books.app.click(books.app.find(".books-favorites input"));
	assert.deepEqual(books.titles(), ["Middlemarch"]);
	assert.equal(books.summary(), "1–1 of 1");
});

test("books: filtering marks what was typed, and starts from the first page again", () => {
	const books = startBooks();
	books.app.click(books.app.find(".pager .next"));
	books.filter("the");
	assert.equal(books.current(), "1");
	assert.deepEqual(books.titles(), [
		"The Brothers Karamazov",
		"The Count of Monte Cristo",
		"The Portrait of a Lady",
		"Wuthering Heights",
	]);
	assert.deepEqual(books.marks(), ["The", "The", "The", "the"]);
	assert.deepEqual(books.pages(), ["1"]);
	// By author too, with nothing to mark in the title.
	books.filter("austen");
	assert.deepEqual(books.titles(), ["Emma", "Persuasion", "Pride and Prejudice"]);
	assert.deepEqual(books.marks(), []);
	books.filter("nothing like it");
	assert.equal(books.summary(), "No book matches");
	assert.equal(books.app.find(".books .empty").textContent, "No book matches.");
});

test("books: a book's row is known by its id, so a new order moves the rows it had", () => {
	const books = startBooks();
	books.filter("austen");
	const emma = books.row("Emma");
	books.sortBy("year");
	assert.deepEqual(books.titles(), ["Pride and Prejudice", "Emma", "Persuasion"]);
	assert.deepEqual(books.ranks(), ["1", "2", "3"]);
	// The same element, moved, and changed only where its rank did.
	assert.equal(books.row("Emma"), emma);
});

// The JSON editor: the seventh tab. One tree, its mode on the view stack.
const startJson = () => {
	const app = start();
	app.selectTab(6);
	const pane = (name) => app.find(`.json-${name}`);
	// The first entry of that key in a pane, at whatever depth: the top level comes first.
	const entry = (key, paneName = "tree") =>
		[...pane(paneName).querySelectorAll(".json-entry")].find((span) => {
			const keyPart = span.querySelector(".json-key");
			return (keyPart.querySelector("input")?.value ?? JSON.parse(keyPart.textContent)) === key;
		});
	return {
		app,
		pane,
		entry,
		json: () => JSON.parse(app.find(".json-text").textContent),
		setMode: (mode) =>
			app.click(app.findAll(".json-mode").find((button) => button.textContent === mode)),
		keywords: () => [...entry("keywords").querySelectorAll(".json-row")],
	};
};

test("json: viewed, every value shows its main view, and the text is the value", () => {
	const json = startJson();
	assert.deepEqual(json.json(), {
		name: "tutuca",
		version: 1,
		private: true,
		keywords: ["components", "paths", "messages"],
		author: { name: "someone", url: null },
		modules: [
			{ name: "schema", imports: [] },
			{ name: "record", imports: ["schema"] },
		],
	});
	assert.equal(json.pane("tree").querySelectorAll("input").length, 0);
	assert.equal(json.entry("name").textContent, '"name": "tutuca"');
	assert.equal(json.pane("preview"), null);
	// Commas: after every row but the last.
	assert.deepEqual(
		json.keywords().map((row) => row.querySelector(":scope > .json-punct").textContent),
		[",", ",", ""],
	);
});

test("json: edit is pushed for the whole tree, through arrays and objects, to every depth", () => {
	const json = startJson();
	json.setMode("Edit");
	const tree = json.pane("tree");
	// Every key and every string and number, at any depth, is an input now.
	assert.equal(tree.querySelectorAll(".json-key input").length, 12);
	assert.equal(tree.querySelectorAll(".json-string input").length, 8);
	assert.equal(tree.querySelectorAll("input.json-number").length, 1);
	assert.equal(tree.querySelectorAll("button.json-bool").length, 1);
	// The preview pushes main over edit: the same values, read only.
	assert.equal(json.pane("preview").querySelectorAll("input").length, 0);
	assert.equal(json.entry("name", "preview").textContent, '"name": "tutuca"');

	json.app.type(json.entry("name").querySelector(".json-string input"), "tutu");
	assert.equal(json.app.arrived.at(-1), ".panels[6].value.entries[0].value setValue");
	assert.equal(json.json().name, "tutu");
	assert.equal(json.entry("name", "preview").textContent, '"name": "tutu"');
	json.app.click(json.entry("private").querySelector("button.json-bool"));
	assert.equal(json.json().private, false);
	// A number follows its text only while the text reads as one.
	const version = json.entry("version").querySelector("input.json-number");
	json.app.type(version, "2.5");
	assert.equal(json.json().version, 2.5);
	json.app.type(version, "2.5x");
	assert.equal(json.json().version, 2.5);
	assert.match(version.className, /invalid/);
	// Back to view: inputs gone, what was typed kept.
	json.setMode("View");
	assert.equal(json.pane("tree").querySelectorAll("input").length, 0);
	assert.equal(json.entry("name").textContent, '"name": "tutu"');
});

test("json: an item added is chosen, then swapped for a value of that type", () => {
	const json = startJson();
	json.setMode("Edit");
	json.app.click(json.entry("keywords").querySelector(".json-add"));
	assert.equal(json.keywords().length, 4);
	assert.deepEqual(json.json().keywords, ["components", "paths", "messages", null]);
	const choices = json.keywords()[3].querySelectorAll(".json-choice");
	json.app.click([...choices].find((button) => button.title === "number"));
	assert.equal(json.keywords()[3].querySelector("input.json-number").value, "0");
	assert.deepEqual(json.json().keywords, ["components", "paths", "messages", 0]);
	// A new key of an object starts the same way.
	json.app.click(json.entry("author").querySelector(".json-add"));
	assert.deepEqual(json.json().author, { name: "someone", url: null, key3: null });
});

test("json: rows move up and are removed; a moved row keeps its elements", () => {
	const json = startJson();
	json.setMode("Edit");
	const paths = json.keywords()[1].querySelector("input");
	json.app.click(json.keywords()[1].querySelector(".json-moveUp"));
	assert.deepEqual(json.json().keywords, ["paths", "components", "messages"]);
	// Keyed by id, the row is moved, not rewritten: the same input, now first.
	assert.equal(json.keywords()[0].querySelector("input"), paths);
	json.app.click(json.keywords()[2].querySelector(".json-remove"));
	assert.deepEqual(json.json().keywords, ["paths", "components"]);
	// The last row has no comma, now that it is last.
	assert.equal(json.keywords()[1].querySelector(".json-row > .json-punct").textContent, "");
	// An entry's own buttons are the entry's.
	json.app.click(json.entry("author").querySelector(":scope > .json-remove"));
	assert.equal("author" in json.json(), false);
});

test("json: a collection closes to how many it holds", () => {
	const json = startJson();
	json.app.click(json.entry("keywords").querySelector(".json-toggle"));
	assert.equal(json.entry("keywords").querySelector(".json-toggle").textContent, "[…]");
	assert.equal(json.entry("keywords").querySelector(".json-summary").textContent, "3 items");
});

// The tracker: the eighth tab. Two sections; water is in both.
const startTracker = () => {
	const app = start();
	app.selectTab(7);
	const section = (index) => {
		const at = () => app.findAll(".tracker-section")[index];
		return {
			at,
			thing: (title) =>
				[...at().querySelectorAll(".thing")].find(
					(button) => button.querySelector(".thing-title").textContent === title,
				),
			titles: () => [...at().querySelectorAll(".thing-title")].map((span) => span.textContent),
			counts: () => at().querySelector(".section-counts").textContent,
		};
	};
	return { app, body: section(0), mind: section(1) };
};

test("tracker: each section shows its things from what the tracker provides, against its own goal", () => {
	const { body, mind } = startTracker();
	assert.deepEqual(body.titles(), ["Drink water", "Take a walk", "Stretch"]);
	assert.deepEqual(mind.titles(), ["Drink water", "Read a chapter"]);
	// The goal of the nearest provider above where each is shown: its section.
	assert.equal(body.thing("Drink water").querySelector(".thing-count").textContent, "0 / 3");
	assert.equal(mind.thing("Drink water").querySelector(".thing-count").textContent, "0 / 8");
});

test("tracker: a tap reaches the thing in the tracker, and goes up through the section it was in", async () => {
	const { app, body, mind } = startTracker();
	app.click(mind.thing("Drink water"));
	// How it was reached: the second section, the first of the things provided.
	assert.equal(app.arrived.at(-1), ".panels[7].sections[1]⟨things⟩[0] log");
	assert.equal(app.host.root.panels[7].things[0].count, 1);
	// One water, shown twice: both show the new count.
	assert.equal(body.thing("Drink water").querySelector(".thing-count").textContent, "1 / 3");
	assert.equal(mind.thing("Drink water").querySelector(".thing-count").textContent, "1 / 8");
	// Only the section it was tapped in heard of it; then the tracker, which stopped it.
	assert.equal(mind.counts(), "1 taps here · 1 logged in all");
	assert.equal(body.counts(), "0 taps here · 0 logged in all");
	assert.equal(app.find(".tracker-last").textContent, "Last logged: Drink water");
	assert.deepEqual(app.hostReceived, []);
	app.click(body.thing("Take a walk"));
	app.click(body.thing("Drink water"));
	assert.equal(body.counts(), "2 taps here · 3 logged in all");
	assert.equal(mind.counts(), "1 taps here · 1 logged in all");
	// The time it asked for comes back the way the tap came, to the same thing.
	await app.settle();
	assert.equal(body.thing("Drink water").querySelector(".thing-last").textContent, "at 12:00");
	assert.equal(mind.thing("Drink water").querySelector(".thing-last").textContent, "at 12:00");
	assert.equal(mind.thing("Read a chapter").querySelector(".thing-last"), null);
});

// A component changes another's fields only by applying a message to it: the todo app its
// todos' `completed`, a shop its cart lines' `quantity` and its products' `inCart`.
test("in all of the above no task failed, and the checks found nothing", () => {
	assert.equal(drivers.length > 30, true);
	assert.deepEqual(
		drivers.flatMap((driver) => driver.problems.map(String)),
		[],
	);
});
