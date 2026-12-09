// The example, joined as its main.js joins it. What it does is said as stories (stories.js,
// its book of the whole app): they are run here as every example's are, and again on a page.
// What is left to do by hand is what a story can't say: what only a page has (the focus, which
// element is which, a property of an element, the events of a real drag, how many times it was
// displayed), what an answer given later than a story can give it does (one that comes after
// its search was given up, a promise of a scope's own answerer), and what is asked of the
// app's functions and not of a component.

import assert from "node:assert/strict";
import { test } from "node:test";
// biome-ignore lint/correctness/noUnresolvedImports: jsdom uses conditional exports that Node resolves.
import { JSDOM } from "jsdom";
import { DomTarget, infoOf, Target } from "../../dist/tutuca.full.js";
import { lint } from "../../dist/tutuca.lint.js";
import { Dom, Driver } from "../../dist/tutuca.test.js";
import { testExample } from "../run-stories.js";
import { defineAppViews, makeRoot, makeScopes, SHOPS, shopsToSave, todosToSave } from "./app.js";
import { fixedAnswers, SAVED } from "./fixed.js";
import todosExample, { appExample } from "./stories.js";
import { filterOfHash } from "./todos.js";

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
		environment: new Dom(window, () => target),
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
		titles: () => findAll(".todo-list label").map((label) => label.textContent),
		selectTab: (index) => findAll(".tab")[index].click(),
	};
};

test("lint finds nothing wrong in the components and their views", () => {
	const scopes = makeScopes(fixedAnswers());
	const target = new Target("dom");
	defineAppViews(target);
	assert.deepEqual(lint(target, { scope: scopes.app }).map(String), []);
});

// The whole app, as its stories say it: each is a test, shown as a tree with no page.
testExample(test, "app", { default: appExample });

// And on a page: the same stories, of the app and of the todos alone, with a DOM target on
// jsdom. Nothing of them is left out for want of a page.
for (const { views, book } of [appExample, todosExample])
	for (const story of book.stories)
		test(`${story.fullTitle}, on a page`, () => {
			const { window } = new JSDOM('<div id="app"></div>');
			const makeTarget = () => {
				const target = new DomTarget(window.document.getElementById("app"));
				views(target);
				return target;
			};
			const run = story.run({ environment: new Dom(window, makeTarget) });
			run.driver.stop();
			assert.equal(run.ok, true, String(run));
			assert.deepEqual(run.skipped, []);
		});

// By hand, from here on.

test("todos: a key the input doesn't take is nobody's", () => {
	const app = start();
	// A story can't press it: in a tree, firing what nothing reacts to is a mistake.
	app.type(app.find(".new-todo"), "eggs");
	app.press(app.find(".new-todo"), "a");
	assert.deepEqual(app.titles(), []);
	assert.deepEqual(app.arrived, [".panels[1] typeNew"]);
	app.press(app.find(".new-todo"), "Enter");
	assert.deepEqual(app.titles(), ["eggs"]);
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

test(`todos: the edit input has the focus, and losing it as the edit ends says nothing`, () => {
	const app = start(SAVED);
	app.doubleClick(app.findAll(".todo-list label")[0]);
	const edit = app.find(".edit");
	assert.equal(edit.value, "milk");
	assert.equal(app.window.document.activeElement, edit);
	app.type(app.find(".edit"), " oat milk ");
	app.press(app.find(".edit"), "Enter");
	assert.equal(app.find(".edit"), null);

	app.doubleClick(app.findAll(".todo-list label")[1]);
	app.type(app.find(".edit"), "changed");
	app.press(app.find(".edit"), "Escape");
	assert.equal(app.find(".edit"), null);
	assert.deepEqual(app.titles(), ["oat milk", "eggs", "tea"]);
	// Leaving the input as the edit ends is not a second message.
	assert.equal(app.arrived.filter((line) => line.endsWith("finishEdit")).length, 0);

	// Leaving it while it is edited is one: the page says so by itself.
	app.doubleClick(app.findAll(".todo-list label")[2]);
	app.type(app.find(".edit"), "green tea");
	app.find(".edit").blur();
	assert.equal(app.arrived.at(-1), ".panels[1].todos[2] finishEdit");
	assert.deepEqual(app.titles(), ["oat milk", "eggs", "green tea"]);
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
	const root = makeRoot(makeScopes(fixedAnswers()), SAVED);
	assert.deepEqual(todosToSave(root), SAVED);
	assert.equal(filterOfHash("#/active"), "active");
	assert.equal(filterOfHash("#/completed"), "completed");
	assert.equal(filterOfHash("#/"), "all");
	assert.equal(filterOfHash(""), "all");
});

test("the toggle-all checkbox is neither on nor off as a property, and its label is its own", () => {
	const app = start(SAVED);
	// indeterminate has no attribute: it is a property of the element.
	assert.equal(app.find(".toggle-all").indeterminate, true);
	app.click(app.find(".toggle-all"));
	assert.equal(app.find(".toggle-all").indeterminate, false);
	assert.equal(app.find(".toggle-all").checked, true);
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

test("an event is delivered where it happened, which is not always where it is handled", () => {
	const app = start();
	// On an item of the titles. It is for the tabs, which hold them.
	app.selectTab(5);
	assert.equal(app.arrived.at(-1), ".titles[5] select");
	// On a book, which is data of the list: the list handles it.
	app.click(app.find(".book .star"));
	assert.equal(app.arrived.at(-1), ".panels[5].books[9] toggleFavorite");
	assert.equal(app.host.root.panels[5].books[9].favorite, true);
	// On a thing as a section shows it: the second section, the first of the things provided.
	app.selectTab(7);
	app.click(app.findAll(".tracker-section")[1].querySelector(".thing"));
	assert.equal(app.arrived.at(-1), ".panels[7].sections[1]⟨things⟩[0] log");
	assert.equal(app.host.root.panels[7].things[0].count, 1);
});

// The shops: the fourth tab. The left one is made in the scope `app`, the right in `app/demo`.
const startShops = () => {
	const app = start();
	app.selectTab(3);
	const shop = (index) => {
		const section = app.findAll(".shop")[index];
		return {
			section,
			addButtons: () => [...section.querySelectorAll(".add-product")],
			lines: () => [...section.querySelectorAll(".line .name")].map((span) => span.textContent),
			checkout: () => section.querySelector(".checkout"),
			text: (selector) => section.querySelector(selector)?.textContent ?? null,
		};
	};
	return { app, left: shop(0), right: shop(1) };
};

test("shops: Add all is many messages and one more display", () => {
	const { app, left } = startShops();
	const before = app.displays();
	app.click(left.section.querySelector(".add-all"));
	assert.deepEqual(left.lines(), ["Tea × 1", "Coffee × 1", "Mug × 1"]);
	// The click itself changed nothing to show; everything it caused was shown once.
	assert.equal(app.displays() - before, 1);
});

// A story answers an order itself. Here whoever answers in the shop's scope does, with a
// promise: the test waits for it.
test("shops: the scope a shop was made in says who answers its order", async () => {
	const { app, left, right } = startShops();
	app.click(left.addButtons()[2]);
	app.click(left.checkout());
	assert.equal(left.checkout().textContent, "Placing…");
	assert.deepEqual(app.hostReceived, []);
	await app.settle();
	assert.equal(left.text(".order"), "Order A-1 placed at 12:00");
	assert.equal(left.text(".error"), null);
	// The host's own handler was given the notification nobody in the tree handles.
	assert.deepEqual(app.hostReceived, ["orderPlaced A-1"]);
	assert.equal(app.host.queue.isEmpty, true);

	// The same shop in another scope gets another answer.
	app.click(right.addButtons()[0]);
	app.click(right.checkout());
	assert.equal(right.checkout().textContent, "Placing…");
	await app.settle();
	assert.equal(right.text(".error"), "Out of stock");
	assert.deepEqual(right.lines(), ["Tea × 1"]);
	assert.equal(right.text(".order"), null);
	assert.equal(right.checkout().disabled, false);
	assert.deepEqual(app.hostReceived, ["orderPlaced A-1"]);
});

// The searches: the fifth tab. Whoever answers them in the app's scope is the test's: it
// keeps each search asked, with its signal, and answers when it is told to, which may be
// after the search was given up. A story can only answer a search that still waits.
const startSearches = () => {
	const app = start();
	app.selectTab(4);
	const at = () => app.find(".search");
	const pinned = {
		type: (text) => app.type(at().querySelector(".search-input"), text),
		text: (selector) => at().querySelector(selector)?.textContent ?? null,
		matches: () => [...at().querySelectorAll(".match")].map((li) => li.textContent),
	};
	return { app, pinned };
};

test("searches: whoever answers is told a search was given up, and its answer comes too late", async () => {
	const { app, pinned } = startSearches();
	pinned.type("te");
	pinned.type("tea");
	// Asked where the board was made: the app's scope.
	assert.deepEqual(
		app.searches.map((each) => each.query),
		["te", "tea"],
	);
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
});

test("searches: past the time limit whoever answers is told, and a late answer is dropped", async () => {
	const { app, pinned } = startSearches();
	pinned.type("slow");
	app.elapse(1500);
	assert.equal(pinned.text(".error"), "No answer in 1.5 s ");
	assert.equal(app.searches[0].signal.aborted, true);
	app.searches[0].answer(["Slow tea"]);
	await app.settle();
	assert.equal(pinned.text(".matches"), null);
	assert.equal(pinned.text(".error"), "No answer in 1.5 s ");
});

test("books: a book's row is known by its id, so a new order moves the rows it had", () => {
	const app = start();
	app.selectTab(5);
	const row = (title) =>
		app.findAll(".book").find((li) => li.querySelector(".title").textContent === title);
	app.type(app.find(".books-query"), "austen");
	const emma = row("Emma");
	const select = app.find(".books-sort");
	select.value = "year";
	select.dispatchEvent(new app.window.Event("change", { bubbles: true }));
	assert.equal(app.find(".book .title").textContent, "Pride and Prejudice");
	// The same element, moved, and changed only where its rank did.
	assert.equal(row("Emma"), emma);
	assert.equal(emma.querySelector(".rank").textContent, "2");
});

test("json: a row moved up keeps its elements", () => {
	const app = start();
	app.selectTab(6);
	app.click(app.findAll(".json-mode").find((button) => button.textContent === "Edit"));
	// The rows of the first array of the tree: the keywords.
	const keywords = () => [...app.find(".json-tree .json-block .json-block").children];
	const paths = keywords()[1].querySelector("input");
	assert.equal(paths.value, "paths");
	app.click(keywords()[1].querySelector(".json-moveUp"));
	// Keyed by id, the row is moved, not rewritten: the same input, now first.
	assert.equal(keywords()[0].querySelector("input"), paths);
});

// A component changes another's fields only by applying a message to it: the todo app its
// todos' `completed`, a shop its cart lines' `quantity` and its products' `inCart`.
test("in all that was done by hand no task failed, and the checks found nothing", () => {
	assert.equal(drivers.length > 10, true);
	assert.deepEqual(
		drivers.flatMap((driver) => driver.problems.map(String)),
		[],
	);
});
