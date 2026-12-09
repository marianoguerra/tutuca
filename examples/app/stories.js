// The app, as stories. Two books: the todos alone, with no tabs around them and no page under
// them; and the whole app, joined as its main.js joins it, where each story is what a test of
// it by hand would do and expect. Both are held to rules and explored.

import { ComponentScope, Drag, index, infoOf, path } from "../../dist/tutuca.full.js";
import {
	always,
	answers,
	anyEvent,
	anyTimer,
	applies,
	arrives,
	asks,
	book,
	byAttr,
	byLabel,
	byPlaceholder,
	byRole,
	byTag,
	byText,
	canAlways,
	changes,
	checks,
	clicks,
	componentPaths,
	elapses,
	fires,
	has,
	holds,
	inside,
	leadsTo,
	move,
	nth,
	presses,
	queries,
	receives,
	sends,
	shows,
	showsNo,
	story,
	types,
	weighted,
	when,
	within,
} from "../../dist/tutuca.test.js";
import { counterListSpec } from "../counters/counters.js";
import { defineAppViews, makeRoot, makeScopes, SAMPLE_JSON, SHOPS, todoAppPath } from "./app.js";
import * as ask from "./asks.js";
import { fixedAnswers, SAVED } from "./fixed.js";
import { searchSpec } from "./search.js";
import { cartSpec, shopSpec } from "./shop.js";
import { defineTodoViews, todoAppSpec, todoSpec } from "./todos.js";
import { trackerSpec } from "./tracker.js";

// What a locator finds says these texts, in this order, and nothing more.
const lists = (locator, ...texts) => [
	shows(locator, { count: texts.length }),
	...texts.map((text, at) => shows(nth(locator, at), { text })),
];
const classed = (pattern) => byAttr("class", pattern);
// Everything a message caused has run: nothing is left in the host's queue.
const nothingIsLeft = holds("nothing is left to run", (_root, driver) => driver.host.queue.isEmpty);

// The todos.

// What it starts with: `titles`, each a todo, done when it is one of `done`. Made in a scope,
// as todos added later are made in the one of the todo app.
const makeTodos = ({ titles = [], done = [] }) => {
	const scope = new ComponentScope("todos");
	scope.registerComponent(todoAppSpec);
	scope.registerComponent(todoSpec);
	return scope.make(todoAppSpec, {
		filter: "all",
		todos: titles.map((title) => scope.make(todoSpec, { title, completed: done.includes(title) })),
	});
};

const newTodo = byPlaceholder("What needs to be done?");
const todo = within(classed(/\btodo-list\b/), byRole("listitem"));
const todoTitle = within(todo, byTag("label"));
const toggle = (at) => within(nth(todo, at), byRole("checkbox"));
const remove = (at) => within(nth(todo, at), byRole("button", "×"));
const toggleAll = byLabel("Mark all as complete");
const edit = classed(/\bedit\b/);
const filterOn = classed(/^selected\b/);
// The todos are these, in this order, and no others.
const titlesAre = (...titles) => has({ todos: titles.map((title) => ({ title })) });
// Which are done, in the order they are in.
const doneAre = (...done) => has({ todos: done.map((completed) => ({ completed })) });
// What a drop on a todo carries: the todo that was dragged, by where it is, and where on the
// other the pointer was. With no pointer it is the half before; one below the middle is after.
const BELOW = { pointer: { x: 0, y: 30 }, rect: { left: 0, top: 0, width: 100, height: 40 } };
const drops = (from, onto, half) =>
	fires(nth(todo, onto), "drop", {
		drag: new Drag(path(index("todos", from)), "todo", null),
		...(half === "after" ? BELOW : {}),
	});

export const todosBook = book("Todos", {
	// What holds whatever is done, by a story or by a run nobody wrote.
	rules: [
		always(
			holds("no todo has an empty title", (root) =>
				root.todos.every((each) => each.title !== "" && each.title === each.title.trim()),
			),
		),
		always(
			changes(
				"one todo at most is added at a time, and adding it empties the input",
				(before, after) =>
					after.todos.length <= before.todos.length ||
					(after.todos.length === before.todos.length + 1 && after.newTitle === ""),
			),
		),
		// Whatever was added, done or hidden by a filter, there is a way to an empty list.
		canAlways(holds("there are no todos", (root) => root.todos.length === 0)),
	],
	// Exploring stops where there are more todos than tell anything new.
	bounds: holds("there are three todos at most", (root) => root.todos.length <= 3),
	// Every message a todo and the list take is handled by some run.
	cover: "messages",
	stories: [
		story("with none, only the input is shown", {
			make: makeTodos,
			acts: [
				shows(newTodo, { value: "" }),
				showsNo(todo),
				showsNo(toggleAll),
				showsNo(byText(/left$/)),
			],
		}),
		story("Enter adds what was typed, trimmed, and clears the input", {
			make: makeTodos,
			acts: [
				types(newTodo, "  milk "),
				shows(newTodo, { value: "  milk " }),
				presses(newTodo, "Enter"),
				titlesAre("milk"),
				shows(newTodo, { value: "" }),
				shows(byText("1 item left")),
				// Nothing but spaces is nothing to add.
				types(newTodo, "   "),
				presses(newTodo, "Enter"),
				titlesAre("milk"),
				types(newTodo, "eggs"),
				titlesAre("milk"),
				presses(newTodo, "Enter"),
				has({ todos: [{ title: "milk" }, { title: "eggs", completed: false }] }),
				...lists(todoTitle, "milk", "eggs"),
				shows(byText("2 items left")),
			],
		}),
		story("a todo is done and undone by its checkbox, and the done ones cleared", {
			make: makeTodos,
			values: { titles: ["milk", "eggs", "tea"] },
			acts: [
				showsNo(byRole("button", "Clear completed")),
				checks(toggle(1)),
				shows(toggle(1), { attrs: { checked: true } }),
				shows(classed(/^completed\b/), { count: 1 }),
				shows(byText("2 items left")),
				checks(toggle(1), false),
				shows(byText("3 items left")),
				checks(toggle(0)),
				clicks(byRole("button", "Clear completed")),
				titlesAre("eggs", "tea"),
				showsNo(byRole("button", "Clear completed")),
			],
		}),
		story("one checkbox marks them all done, or none, and is neither while only some are", {
			make: makeTodos,
			values: { titles: ["milk", "eggs", "tea"], done: ["eggs"] },
			acts: [
				doneAre(false, true, false),
				shows(toggle(1), { attrs: { checked: true } }),
				shows(toggleAll, { attrs: { checked: false, indeterminate: true } }),
				checks(toggle(0)),
				shows(byText("1 item left")),
				checks(toggleAll),
				doneAre(true, true, true),
				shows(toggleAll, { attrs: { checked: true, indeterminate: false } }),
				shows(byText("0 items left")),
				checks(toggleAll, false),
				doneAre(false, false, false),
				shows(toggleAll, { attrs: { checked: false, indeterminate: false } }),
				// What the checkbox marks each with is a message of the todo's, applied.
				applies(path(index("todos", 1)), "setCompleted", { completed: true }),
				shows(byText("2 items left")),
				shows(toggleAll, { attrs: { indeterminate: true } }),
			],
		}),
		story("a todo is edited where it is: Enter keeps it, Escape doesn't", {
			make: makeTodos,
			values: { titles: ["milk", "eggs"] },
			acts: [
				showsNo(edit),
				fires(byText("milk"), "dblclick"),
				shows(edit, { value: "milk" }),
				shows(classed(/^editing\b/), { count: 1 }),
				types(edit, " oat milk "),
				presses(edit, "Enter"),
				titlesAre("oat milk", "eggs"),
				showsNo(edit),
				fires(byText("eggs"), "dblclick"),
				types(edit, "no eggs"),
				presses(edit, "Escape"),
				showsNo(edit),
				titlesAre("oat milk", "eggs"),
			],
		}),
		story("leaving the edit keeps what was typed, and an empty title removes the todo", {
			make: makeTodos,
			values: { titles: ["milk", "eggs", "tea"] },
			acts: [
				fires(byText("tea"), "dblclick"),
				fires(edit, "blur", { value: " green tea " }),
				arrives("finishEdit", path(index("todos", 2))),
				titlesAre("milk", "eggs", "green tea"),
				showsNo(edit),
				fires(byText("milk"), "dblclick"),
				presses(edit, "Enter", { value: "  " }),
				titlesAre("eggs", "green tea"),
			],
		}),
		story("a filter shows only its todos, and a click reaches the todo it is shown for", {
			make: makeTodos,
			values: { titles: ["milk", "eggs", "tea"], done: ["eggs"] },
			acts: [
				shows(filterOn, { text: "All" }),
				sends("setFilter", { filter: "active" }),
				...lists(todoTitle, "milk", "tea"),
				shows(filterOn, { text: "Active" }),
				// "tea" is second in what is shown and third in the list.
				checks(toggle(1)),
				arrives("toggle", path(index("todos", 2))),
				...lists(todoTitle, "milk"),
				sends("setFilter", { filter: "completed" }),
				...lists(todoTitle, "eggs", "tea"),
				clicks(remove(1)),
				titlesAre("milk", "eggs"),
				nothingIsLeft,
				sends("setFilter", { filter: "all" }),
				...lists(todoTitle, "milk", "eggs"),
				shows(filterOn, { text: "All" }),
			],
		}),
		story("a todo dropped on another goes before it or after it", {
			make: makeTodos,
			values: { titles: ["milk", "eggs", "tea"] },
			acts: [
				drops(2, 0, "before"),
				arrives("dropOn", path(index("todos", 0))),
				titlesAre("tea", "milk", "eggs"),
				drops(0, 2, "after"),
				titlesAre("milk", "eggs", "tea"),
				drops(0, 1, "after"),
				titlesAre("eggs", "milk", "tea"),
				// Dropped on itself, nothing moves.
				drops(1, 1, "before"),
				titlesAre("eggs", "milk", "tea"),
				nothingIsLeft,
			],
		}),
	],
});

// The whole app.

// What it starts with: the todos and the shops kept from a visit before. The answers are the
// fixed ones: the time and a new example are given at once, and an order and a search wait for
// the story to answer them (the book holds them).
const makeApp = ({ todos = [], shops = SHOPS }) =>
	makeRoot(makeScopes(fixedAnswers()), todos, "all", shops);

// Where a panel is in the root, and what is in it.
const panel = (at, ...steps) => path(index("panels", at), ...steps);
const tab = (name) => within(byRole("tablist"), byRole("button", name));
const tabOn = classed(/^tab selected\b/);
const app = (title, acts, values = {}) => story(title, { make: makeApp, values, acts });

const hostGotNothing = holds(
	"nothing reached the host",
	(_root, driver) => driver.received.length === 0,
);

const counter = classed(/^counter\b/);

const option = classed(/^option\b/);
const picks = (label) => [clicks(tab("Picker")), clicks(byRole("button", label))];

// The shops: the left one is made in the scope `app`, the right in `app/demo`.
const shop = (at) => nth(classed(/^shop\b/), at);
const product = classed(/^product\b/);
const adds = (at) => clicks(within(nth(product, at), byRole("button", "Add")));
const line = within(classed(/^line\b/), classed(/^name\b/));
const checkout = classed(/^checkout\b/);
// How many of each product the cart is said to hold, beside the product: none is said for 0.
const inCart = (...counts) =>
	counts.map((count, at) => {
		const said = within(nth(product, at), classed(/^in-cart\b/));
		return count === 0 ? showsNo(said) : shows(said, { text: `in cart: ${count}` });
	});

// The searches: the pinned one first, then the others.
const search = (at) => nth(classed(/^search border/), at);
const searchInput = byPlaceholder(/^Search teas and coffees/);
const match = classed(/^match\b/);
const counts = classed(/^counts\b/);
const board = panel(4);
const noSearchWaits = holds("no search waits", (_root, driver) => driver.asked.length === 0);

// The books: 22 of them, 5 a page, sorted by title.
const bookRow = classed(/^book grid/);
const bookTitle = within(bookRow, byAttr("class", "title"));
const rank = within(bookRow, classed(/^rank\b/));
const summary = classed(/^summary\b/);
const page = classed(/^page\b/);
const pageOn = classed(/^page current\b/);
const booksQuery = byPlaceholder("Filter by title or author");

// The JSON editor: its tree, and the same tree again beside it while it is edited.
const jsonTree = classed(/\bjson-tree\b/);
const jsonPreview = classed(/\bjson-preview\b/);
// The entries of the sample, as they come in the tree: those of an object follow it.
const ENTRIES = ["name", "version", "private", "keywords", "author", "author.name", "author.url"];
const entry = (key, pane = jsonTree) =>
	nth(within(pane, classed(/^json-entry\b/)), ENTRIES.indexOf(key));
const keyword = within(entry("keywords"), classed(/^json-row\b/));
const jsonIs = (json) => queries("text", JSON.stringify(json, null, 2), { path: panel(6) });
const jsonOf = (root) => JSON.parse(panel(6).getIn(root).text);
const inputsOf = (pane) => within(pane, byTag("input"));
const jsonText = classed(/^json-text\b/);
// An item is added to the keywords, made of a type when one is said, moved up and removed:
// its row's buttons are its own, whatever it is. `json` is what it is as JSON.
const KEYWORDS = SAMPLE_JSON.keywords;
const comesAndGoes = (type, json) => [
	clicks(within(entry("keywords"), byRole("button", "+ item"))),
	...(type === null ? [] : [clicks(within(nth(keyword, 3), byAttr("title", type)))]),
	clicks(within(nth(keyword, 3), byAttr("title", "Move up"))),
	arrives("moveItemUp", panel(6, "value", index("entries", 3), "value")),
	jsonIs({ ...SAMPLE_JSON, keywords: [...KEYWORDS.slice(0, 2), json, KEYWORDS[2]] }),
	clicks(within(nth(keyword, 2), byAttr("title", "Remove"))),
	jsonIs(SAMPLE_JSON),
];

// The tracker: two sections, and water in both.
const section = (at) => nth(classed(/^tracker-section\b/), at);
const thing = (title) => byRole("button", new RegExp(title));
const thingTitle = classed(/^thing-title\b/);
const thingCount = (title) => within(thing(title), classed(/^thing-count\b/));
const sectionCounts = classed(/^section-counts\b/);

// What the rules are said of: every component of a spec in the root, wherever it is. A shop
// is in its tab, and wherever a picker became two of them.
const every = (root, spec) =>
	componentPaths(root)
		.map(([, component]) => component)
		.filter((component) => infoOf(component).isOf(spec));
const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

// An order was asked for and its answer hasn't come, in some shop; or in none.
const isPlacing = (root) => every(root, cartSpec).some((cart) => cart.placing);
const anOrderIsUnderWay = holds("an order is under way", isPlacing);
const noOrderIsUnderWay = holds("no order is under way", (root) => !isPlacing(root));

// What whoever searches would find: the teas and coffees that say the query.
const DRINKS = ["Green tea", "Teacake", "Turkish coffee", "Espresso"];
const found = (query) => ({
	query,
	matches: DRINKS.filter((drink) => drink.toLowerCase().includes(query.toLowerCase())),
});

// A search has the answer to what is typed, or nothing is typed: it doesn't wait, and it says
// nothing went wrong.
const isAnswered = (one) =>
	!one.searching && (one.status === "" || one.status.startsWith("Nothing matches"));

// A search that is shown is typed a query that finds something, or nothing at all: what is
// typed at random seldom finds a drink.
const aDrinkIsSearched = move("a drink is searched for", (driver, choices) => {
	const shown = searchInput.all(driver.tree).length;
	if (shown === 0) return null;
	return types(nth(searchInput, choices.int(0, shown - 1)), choices.of(["te", "tea", "es", ""]));
});
// The first ask of a kind that waits is answered as a server would, or fails, or finds nobody
// there to answer.
const aServerAnswers = move("a server answers", (driver, choices) => {
	if (driver.asked.length === 0) return null;
	const name = choices.of([...new Set(driver.asked.map((one) => one.ask))]);
	const { args } = driver.asked.find((one) => one.ask === name);
	const outcome = choices.of(["ok", "error", "unhandled"]);
	if (outcome === "unhandled") return answers(name).unhandled();
	if (outcome === "error") return answers(name).error(new Error("Out of stock"));
	return answers(name).ok(name === ask.search.name ? found(args.query) : { number: "A-1" });
});

// No more of anything than tells something new: what each component may hold, by its name.
const SMALL = {
	CounterList: (list) => list.counters.length <= 3,
	TodoApp: (list) => list.todos.length <= 4,
	SearchBoard: (held) => held.others.length <= 3,
	CartLine: (held) => held.quantity <= 2,
	Thing: (held) => held.count <= 3,
	JsonArray: (list) => list.items.length <= 5,
	JsonObject: (list) => list.entries.length <= 7,
};

export const appBook = book("App", {
	// An order and a search wait until a story answers them, as they wait for a server.
	hold: [ask.placeOrder, ask.search],
	// What holds of the whole app whatever is done in it, in whatever order the answers come.
	rules: [
		// The cart's reply to a product, and the count the catalog forgets once an order is placed.
		always(
			holds("each product says how many of it the cart of its shop holds", (root) =>
				every(root, shopSpec).every((one) =>
					one.catalog.products.every((each) => {
						const held = one.cart.lines.find((cartLine) => cartLine.productId === each.id);
						return each.inCart === (held?.quantity ?? 0);
					}),
				),
			),
		),
		// Placed, failed, or nobody there to place it.
		leadsTo(anOrderIsUnderWay, noOrderIsUnderWay),
		// An answer lands only on the search that asked, and only while it is for what is typed.
		always(
			holds("what a search lists matches the query it says, the one typed once answered", (root) =>
				every(root, searchSpec).every(
					(one) =>
						one.matches.every((each) => found(one.matchesFor).matches.includes(each)) &&
						(!isAnswered(one) || one.matchesFor === (one.query.trim() === "" ? "" : one.query)),
				),
			),
		),
		// A tap goes up through one section, however many show the thing.
		always(
			holds("the taps of a tracker's sections add up to what its things were logged", (root) =>
				every(root, trackerSpec).every(
					(one) =>
						sum(one.sections.map((each) => each.taps)) ===
						sum(one.things.map((each) => each.count)),
				),
			),
		),
	],
	// Exploring does nothing else while an order is under way: whoever goes on clicking
	// elsewhere never has it answered. Besides what can be done to what is shown, a search is
	// typed something there is to find, what is asked is answered, and time passes, to a
	// search's limit.
	moves: [
		weighted(
			[6, when(noOrderIsUnderWay, anyEvent())],
			[2, when(noOrderIsUnderWay, aDrinkIsSearched)],
			[2, aServerAnswers],
			[1, anyTimer()],
		),
	],
	// Exploring stops where there is more of something than tells anything new.
	bounds: holds("nothing holds more than tells something new", (root) =>
		componentPaths(root).every(
			([, component]) => SMALL[infoOf(component).spec.name]?.(component) ?? true,
		),
	),
	// Every message a component of the app takes is handled by some run.
	cover: "messages",
	stories: [
		app(
			"it starts on the todos, and what was kept is there",
			[
				shows(tabOn, { text: "Todos" }),
				has({ todos: SAVED }, todoAppPath),
				...lists(todoTitle, "milk", "eggs", "tea"),
				checks(toggle(0)),
				arrives("toggle", panel(1, index("todos", 0))),
				shows(byText("1 item left")),
				clicks(remove(1)),
				has({ todos: [{ title: "milk" }, { title: "tea" }] }, todoAppPath),
				types(newTodo, "new"),
				presses(newTodo, "Enter"),
				arrives("addTodo", panel(1)),
				has(
					{ todos: [{ title: "milk" }, { title: "tea" }, { title: "new", completed: false }] },
					todoAppPath,
				),
			],
			{ todos: SAVED },
		),
		app("a tab shows another panel, and what a panel held is there when it is shown again", [
			shows(newTodo),
			clicks(tab("Counters")),
			arrives("select", path()),
			shows(tabOn, { text: "Counters" }),
			showsNo(newTodo),
			shows(byText("Total: 5")),
			clicks(within(nth(counter, 1), byRole("button", "+"))),
			arrives("inc", panel(0, index("counters", 1))),
			shows(byText("Total: 6")),
			clicks(tab("Todos")),
			types(newTodo, "milk"),
			presses(newTodo, "Enter"),
			clicks(tab("Counters")),
			clicks(tab("Todos")),
			...lists(todoTitle, "milk"),
		]),
		app("a counter counts down, and removes itself from the list", [
			clicks(tab("Counters")),
			clicks(within(nth(counter, 1), byRole("button", "-"))),
			arrives("dec", panel(0, index("counters", 1))),
			shows(byText("Total: 4")),
			clicks(within(nth(counter, 0), byRole("button", "remove"))),
			arrives("removeCounter", panel(0)),
			shows(counter, { count: 1 }),
			shows(byText("Total: 4")),
		]),
		app(
			"in their tab the todos are edited where they are, as they are alone",
			[
				fires(byText("milk"), "dblclick"),
				arrives("startEdit", panel(1, index("todos", 0))),
				types(edit, " oat milk "),
				presses(edit, "Enter"),
				fires(byText("tea"), "dblclick"),
				types(edit, "no tea"),
				presses(edit, "Escape"),
				fires(byText("eggs"), "dblclick"),
				fires(edit, "blur", { value: "two eggs" }),
				arrives("finishEdit", panel(1, index("todos", 1))),
				showsNo(edit),
				has(
					{ todos: [{ title: "oat milk" }, { title: "two eggs" }, { title: "tea" }] },
					todoAppPath,
				),
			],
			{ todos: SAVED },
		),
		app(
			"in their tab the todos are all marked, filtered, moved and cleared",
			[
				// What the page's address says is a message to the todos, where they are.
				sends("setFilter", { filter: "active" }, todoAppPath),
				...lists(todoTitle, "milk", "tea"),
				sends("setFilter", { filter: "all" }, todoAppPath),
				// What is dragged is said by where it is in the whole app.
				fires(nth(todo, 0), "drop", { drag: new Drag(panel(1, index("todos", 2)), "todo", null) }),
				arrives("moveTodo", todoAppPath),
				...lists(todoTitle, "tea", "milk", "eggs"),
				checks(toggleAll),
				shows(byText("0 items left")),
				checks(toggleAll, false),
				checks(toggle(0)),
				clicks(byRole("button", "Clear completed")),
				has({ todos: [{ title: "milk" }, { title: "eggs" }] }, todoAppPath),
			],
			{ todos: SAVED },
		),

		app("the picker offers every example, and becomes the one that is picked", [
			clicks(tab("Picker")),
			...lists(
				option,
				"A list of counters",
				"A todo list",
				"Two shops",
				"Searches",
				"A list of books",
				"A JSON editor",
				"A tracker",
			),
			// What is offered is data: nothing is made until it is picked.
			has({ label: "A todo list", example: "todos" }, panel(2, index("options", 1))),
			clicks(byRole("button", "A todo list")),
			arrives("pick", panel(2)),
			showsNo(option),
			holds("a todo app is where the picker was", (root) =>
				infoOf(root.panels[2]).isOf(todoAppSpec),
			),
			// And it works where it now is.
			types(newTodo, "picked"),
			presses(newTodo, "Enter"),
			arrives("addTodo", panel(2)),
			...lists(todoTitle, "picked"),
			// The other todo app, in its own tab, is another one.
			clicks(tab("Todos")),
			showsNo(todo),
		]),
		app("picked, a list of counters is one, and counts where the picker was", [
			...picks("A list of counters"),
			holds("a list of counters is where the picker was", (root) =>
				infoOf(root.panels[2]).isOf(counterListSpec),
			),
			showsNo(counter),
			clicks(byRole("button", "Add a counter")),
			arrives("add", panel(2)),
			shows(counter, { count: 1 }),
		]),
		app("any example of the app is made when it is picked", [
			...picks("A list of books"),
			showsNo(option),
			shows(bookRow, { count: 5 }),
		]),

		app("a product's Add reaches the cart, and the cart's reply reaches the product", [
			clicks(tab("Shops")),
			inside(
				shop(0),
				shows(byText("Nothing yet.")),
				adds(1),
				...lists(line, "Coffee × 1"),
				...inCart(0, 1, 0),
				shows(byText("Total: $6")),
				adds(1),
				adds(0),
				...lists(line, "Coffee × 2", "Tea × 1"),
				...inCart(1, 2, 0),
				shows(byText("Total: $16")),
			),
			arrives("add", panel(3, "left", "catalog", index("products", 1))),
			// The other shop is another shop.
			inside(shop(1), showsNo(line), shows(byText("Nothing yet."))),
			nothingIsLeft,
		]),
		app("Add all is a message to each product, and each is in the cart once", [
			clicks(tab("Shops")),
			inside(
				shop(0),
				clicks(byRole("button", "Add all")),
				...lists(line, "Tea × 1", "Coffee × 1", "Mug × 1"),
				...inCart(1, 1, 1),
				shows(byText("Total: $19")),
			),
		]),
		app("checkout asks, waits, and then the order is placed", [
			clicks(tab("Shops")),
			inside(
				shop(0),
				shows(checkout, { text: "Checkout", attrs: { disabled: true } }),
				adds(2),
				shows(checkout, { attrs: { disabled: false } }),
				clicks(checkout),
				// Asked, not answered.
				shows(checkout, { text: "Placing…", attrs: { disabled: true } }),
				...lists(line, "Mug × 1"),
			),
			asks(ask.placeOrder, { total: 9, lines: [{ id: "mug", quantity: 1 }] }),
			hostGotNothing,
			answers(ask.placeOrder).ok({ number: "A-1" }),
			inside(
				shop(0),
				shows(checkout, { text: "Checkout" }),
				showsNo(line),
				...inCart(0, 0, 0),
				shows(classed(/^order\b/), { text: "Order A-1 placed at 12:00" }),
				showsNo(classed(/^error\b/)),
			),
			// The notification nobody in the tree handles got to the host.
			receives("orderPlaced", { number: "A-1" }),
			holds("the host got it once", (_root, driver) => driver.received.length === 1),
			nothingIsLeft,
		]),
		app("an order that fails says why, and the cart keeps what it had", [
			clicks(tab("Shops")),
			inside(shop(1), adds(0), clicks(checkout), shows(checkout, { text: "Placing…" })),
			answers(ask.placeOrder).error(new Error("Out of stock")),
			inside(
				shop(1),
				shows(classed(/^error\b/), { text: "Out of stock" }),
				...lists(line, "Tea × 1"),
				showsNo(classed(/^order\b/)),
				shows(checkout, { attrs: { disabled: false } }),
			),
			hostGotNothing,
		]),
		app("with nobody to place it, an order says so and is no longer under way", [
			clicks(tab("Shops")),
			inside(shop(0), adds(0), clicks(checkout)),
			answers(ask.placeOrder).unhandled(),
			inside(
				shop(0),
				shows(classed(/^error\b/), { text: "Nobody here places orders" }),
				...lists(line, "Tea × 1"),
				shows(checkout, { text: "Checkout", attrs: { disabled: false } }),
			),
		]),

		app("the pinned search is a default, and it asks where the board was made", [
			clicks(tab("Search")),
			holds(
				"the pinned search is made in the app's scope",
				(root) => infoOf(root.panels[4].pinned).scope.name === "app",
			),
			shows(search(0)),
			shows(classed(/^search border/), { count: 3 }),
			// Only the others can be removed.
			inside(search(0), showsNo(byRole("button", "×"))),
			inside(search(0), types(searchInput, "tea"), shows(byText("Searching…"))),
			asks(ask.search, { query: "tea" }),
			answers(ask.search).ok({ query: "tea", matches: ["Green tea", "Teacake"] }),
			inside(
				search(0),
				showsNo(byText("Searching…")),
				shows(byText("Matches for “tea”")),
				...lists(match, "Green tea", "Teacake"),
				shows(counts, { text: "asked 1 · gave up 0" }),
			),
		]),
		app("typing again gives up the search before, and an empty input asks nothing", [
			clicks(tab("Search")),
			inside(search(0), types(searchInput, "te"), types(searchInput, "tea")),
			// Only the last one waits.
			holds("one search waits", (_root, driver) => driver.asked.length === 1),
			asks(ask.search, { query: "tea" }),
			answers(ask.search).ok({ query: "tea", matches: ["Green tea"] }),
			inside(
				search(0),
				shows(byText("Matches for “tea”")),
				...lists(match, "Green tea"),
				shows(counts, { text: "asked 2 · gave up 1" }),
				types(searchInput, "tea!"),
				types(searchInput, ""),
				showsNo(match),
				shows(counts, { text: "asked 3 · gave up 2" }),
			),
			noSearchWaits,
		]),
		app("past the time limit a search says so", [
			clicks(tab("Search")),
			inside(search(0), types(searchInput, "slow")),
			holds(
				"its time limit is a second and a half",
				(_root, driver) => driver.timers.length === 1 && driver.timers[0].due === 1500,
			),
			elapses(1499),
			inside(search(0), shows(byText("Searching…"))),
			elapses(1),
			inside(search(0), shows(classed(/^error\b/), { text: "No answer in 1.5 s" }), showsNo(match)),
			noSearchWaits,
		]),
		app("an answer for a removed search doesn't land on the one in its place", [
			clicks(tab("Search")),
			inside(search(1), types(searchInput, "coffee")),
			clicks(byRole("button", "Remove the first of the others")),
			// The second is the first of the others now, at the path the answer was asked from.
			shows(classed(/^search border/), { count: 2 }),
			inside(search(1), shows(searchInput, { value: "" })),
			answers(ask.search).ok({ query: "coffee", matches: ["Turkish coffee"] }),
			inside(search(1), showsNo(match), shows(counts, { text: "asked 0 · gave up 0" })),
			nothingIsLeft,
		]),
		app("a search is removed by its own button, and one is added in the board's scope", [
			clicks(tab("Search")),
			inside(search(2), clicks(byRole("button", "×"))),
			shows(classed(/^search border/), { count: 2 }),
			clicks(byRole("button", "Add a search")),
			shows(classed(/^search border/), { count: 3 }),
			has({ removable: true }, panel(4, index("others", 1))),
			holds(
				"the one added is made in the app's scope",
				(root) => infoOf(board.getIn(root).others.at(-1)).scope.name === "app",
			),
		]),

		app("the first page of the books, in order, ranked, with a pager", [
			clicks(tab("Books")),
			...lists(
				bookTitle,
				"Anna Karenina",
				"Bleak House",
				"Crime and Punishment",
				"Dracula",
				"Emma",
			),
			...lists(rank, "1", "2", "3", "4", "5"),
			shows(summary, { text: "1–5 of 22" }),
			...lists(page, "1", "2", "3", "4", "5"),
			shows(pageOn, { text: "1" }),
			shows(byRole("button", "‹"), { attrs: { disabled: true } }),
		]),
		app("pages go on in the same order, and the last one is short", [
			clicks(tab("Books")),
			clicks(byRole("button", "›")),
			...lists(rank, "6", "7", "8", "9", "10"),
			shows(nth(bookTitle, 0), { text: "Frankenstein" }),
			shows(pageOn, { text: "2" }),
			clicks(nth(page, 4)),
			...lists(bookTitle, "War and Peace", "Wuthering Heights"),
			shows(summary, { text: "21–22 of 22" }),
			shows(byRole("button", "›"), { attrs: { disabled: true } }),
			clicks(byRole("button", "‹")),
			shows(pageOn, { text: "4" }),
			shows(nth(rank, 0), { text: "16" }),
		]),
		app("a row is where its book really is, whatever page it is on", [
			clicks(tab("Books")),
			clicks(nth(page, 2)),
			// The first row of page 3 is the eleventh in order: Middlemarch, the first of the list.
			shows(nth(bookTitle, 0), { text: "Middlemarch" }),
			clicks(within(nth(bookRow, 0), byRole("button", "☆"))),
			arrives("toggleFavorite", panel(5)),
			has({ title: "Middlemarch", favorite: true }, panel(5, index("books", 0))),
			shows(within(nth(bookRow, 0), byRole("button", "★"))),
			checks(byLabel("Favorites only")),
			...lists(bookTitle, "Middlemarch"),
			shows(summary, { text: "1–1 of 1" }),
		]),
		app("filtering marks what was typed, and starts from the first page again", [
			clicks(tab("Books")),
			clicks(byRole("button", "›")),
			types(booksQuery, "the"),
			shows(pageOn, { text: "1" }),
			...lists(
				bookTitle,
				"The Brothers Karamazov",
				"The Count of Monte Cristo",
				"The Portrait of a Lady",
				"Wuthering Heights",
			),
			...lists(byTag("mark"), "The", "The", "The", "the"),
			...lists(page, "1"),
			// By author too, with nothing to mark in the title.
			types(booksQuery, "austen"),
			...lists(bookTitle, "Emma", "Persuasion", "Pride and Prejudice"),
			showsNo(byTag("mark")),
			types(booksQuery, "nothing like it"),
			shows(summary, { text: "No book matches" }),
			shows(byText("No book matches.")),
		]),
		app("a new order of the books ranks them again", [
			clicks(tab("Books")),
			types(booksQuery, "austen"),
			fires(byTag("select"), "change", { value: "year" }),
			...lists(bookTitle, "Pride and Prejudice", "Emma", "Persuasion"),
			...lists(rank, "1", "2", "3"),
		]),

		app("viewed, every JSON value shows its main view, and the text is the value", [
			clicks(tab("JSON")),
			jsonIs(SAMPLE_JSON),
			showsNo(inputsOf(jsonTree)),
			shows(entry("name"), { text: '"name": "tutuca"' }),
			showsNo(jsonPreview),
			// Commas: after every row but the last.
			...lists(within(keyword, classed(/^json-punct\b/)), ",", ",", ""),
			// The text of it is shown while it is asked for.
			shows(jsonText),
			checks(within(classed(/^json-show-text\b/), byRole("checkbox")), false),
			showsNo(jsonText),
		]),
		app("edit is pushed for the whole tree, through arrays and objects, to every depth", [
			clicks(tab("JSON")),
			clicks(byRole("button", "Edit")),
			// Every key and every string and number, at any depth, is an input now.
			shows(within(jsonTree, within(classed(/^json-key\b/), byTag("input"))), { count: 12 }),
			shows(within(jsonTree, within(classed(/^json-string\b/), byTag("input"))), { count: 8 }),
			shows(within(jsonTree, classed(/^json-number json-edit\b/)), { count: 1 }),
			shows(within(jsonTree, classed(/^json-bool json-edit\b/)), { count: 1 }),
			// The preview pushes main over edit: the same values, read only.
			showsNo(inputsOf(jsonPreview)),
			shows(entry("name", jsonPreview), { text: '"name": "tutuca"' }),
			types(within(entry("name"), within(classed(/^json-string\b/), byTag("input"))), "tutu"),
			arrives("setValue", panel(6, "value", index("entries", 0), "value")),
			jsonIs({ ...SAMPLE_JSON, name: "tutu" }),
			shows(entry("name", jsonPreview), { text: '"name": "tutu"' }),
			clicks(within(entry("private"), classed(/^json-bool json-edit\b/))),
			jsonIs({ ...SAMPLE_JSON, name: "tutu", private: false }),
			// A number follows its text only while the text reads as one.
			types(within(entry("version"), classed(/^json-number\b/)), "2.5"),
			jsonIs({ ...SAMPLE_JSON, name: "tutu", private: false, version: 2.5 }),
			types(within(entry("version"), classed(/^json-number\b/)), "2.5x"),
			jsonIs({ ...SAMPLE_JSON, name: "tutu", private: false, version: 2.5 }),
			shows(within(entry("version"), classed(/^json-number json-edit invalid\b/)), {
				value: "2.5x",
			}),
			// Back to view: inputs gone, what was typed kept.
			clicks(byRole("button", "View")),
			showsNo(inputsOf(jsonTree)),
			shows(entry("name"), { text: '"name": "tutu"' }),
		]),
		app("an item added is chosen, then swapped for a value of that type", [
			clicks(tab("JSON")),
			clicks(byRole("button", "Edit")),
			clicks(within(entry("keywords"), byRole("button", "+ item"))),
			shows(keyword, { count: 4 }),
			jsonIs({ ...SAMPLE_JSON, keywords: [...SAMPLE_JSON.keywords, null] }),
			clicks(within(nth(keyword, 3), byAttr("title", "number"))),
			shows(within(nth(keyword, 3), classed(/^json-number json-edit\b/)), { value: "0" }),
			jsonIs({ ...SAMPLE_JSON, keywords: [...SAMPLE_JSON.keywords, 0] }),
			// A new key of an object starts the same way.
			clicks(within(entry("author"), byRole("button", "+ key"))),
			holds("the author has a third key, with nothing chosen for it yet", (root) => {
				const { author } = jsonOf(root);
				return Object.keys(author).join() === "name,url,key3" && author.key3 === null;
			}),
		]),
		app("rows move up and are removed", [
			clicks(tab("JSON")),
			clicks(byRole("button", "Edit")),
			clicks(within(nth(keyword, 1), byAttr("title", "Move up"))),
			jsonIs({ ...SAMPLE_JSON, keywords: ["paths", "components", "messages"] }),
			shows(within(nth(keyword, 0), byTag("input")), { value: "paths" }),
			clicks(within(nth(keyword, 2), byAttr("title", "Remove"))),
			jsonIs({ ...SAMPLE_JSON, keywords: ["paths", "components"] }),
			// The last row has no comma, now that it is last.
			...lists(within(keyword, classed(/^json-punct\b/)), ",", ""),
			// An entry's own buttons are the entry's.
			clicks(nth(within(entry("author"), byAttr("title", "Remove")), 2)),
			holds("the author is gone", (root) => !("author" in jsonOf(root))),
		]),
		app("an item moves up and is removed whatever it is, chosen or not", [
			clicks(tab("JSON")),
			clicks(byRole("button", "Edit")),
			...comesAndGoes(null, null),
			...comesAndGoes("null", null),
			...comesAndGoes("bool", false),
			...comesAndGoes("number", 0),
			...comesAndGoes("array", []),
			...comesAndGoes("object", {}),
		]),
		app("a key is typed where it is, and its entry moves up among the others", [
			clicks(tab("JSON")),
			clicks(byRole("button", "Edit")),
			types(within(entry("version"), within(classed(/^json-key\b/), byTag("input"))), "edition"),
			arrives("setKey", panel(6, "value", index("entries", 1))),
			clicks(within(entry("version"), byAttr("title", "Move up"))),
			arrives("moveItemUp", panel(6, "value")),
			holds("the edition is the first key, and the name the second", (root) =>
				Object.keys(jsonOf(root)).join().startsWith("edition,name,private"),
			),
			shows(entry("name", jsonPreview), { text: '"edition": 1' }),
		]),
		app("a collection closes to how many it holds", [
			clicks(tab("JSON")),
			clicks(within(entry("keywords"), byRole("button", "["))),
			shows(within(entry("keywords"), byRole("button", "[…]"))),
			shows(within(entry("keywords"), classed(/^json-summary\b/)), { text: "3 items" }),
			// An object too, by its keys.
			clicks(within(entry("author"), byRole("button", "{"))),
			shows(within(entry("author"), classed(/^json-summary\b/)), { text: "2 keys" }),
		]),

		app("each section shows its things from what the tracker provides, against its own goal", [
			clicks(tab("Tracker")),
			inside(
				section(0),
				...lists(thingTitle, "Drink water", "Take a walk", "Stretch"),
				// The goal of the nearest provider above where each is shown: its section.
				shows(thingCount("Drink water"), { text: "0 / 3" }),
			),
			inside(
				section(1),
				...lists(thingTitle, "Drink water", "Read a chapter"),
				shows(thingCount("Drink water"), { text: "0 / 8" }),
			),
		]),
		app("a tap reaches the thing in the tracker, and goes up through the section it was in", [
			clicks(tab("Tracker")),
			inside(section(1), clicks(thing("Drink water"))),
			has({ count: 1 }, panel(7, index("things", 0))),
			// Only the section it was tapped in heard of it; then the tracker, which stopped it.
			arrives("logged", panel(7, index("sections", 1))),
			arrives("logged", panel(7)),
			// One water, shown twice: both show the new count.
			inside(
				section(0),
				shows(thingCount("Drink water"), { text: "1 / 3" }),
				shows(sectionCounts, { text: "0 taps here · 0 logged in all" }),
			),
			inside(
				section(1),
				shows(thingCount("Drink water"), { text: "1 / 8" }),
				shows(sectionCounts, { text: "1 taps here · 1 logged in all" }),
			),
			shows(byText("Last logged: Drink water")),
			hostGotNothing,
			inside(section(0), clicks(thing("Take a walk")), clicks(thing("Drink water"))),
			inside(section(0), shows(sectionCounts, { text: "2 taps here · 3 logged in all" })),
			inside(section(1), shows(sectionCounts, { text: "1 taps here · 1 logged in all" })),
			// The time it asked for comes back the way the tap came, to the same thing.
			inside(section(0), shows(within(thing("Drink water"), byText("at 12:00")))),
			inside(
				section(1),
				shows(within(thing("Drink water"), byText("at 12:00"))),
				showsNo(within(thing("Read a chapter"), byText(/^at /))),
			),
		]),
	],
});

// The whole app as an example, as the test of the app reads it: its views and its stories.
export const appExample = { views: defineAppViews, book: appBook };

// The example a playground, and the test beside this, reads: the todos' views and their stories.
export default { views: defineTodoViews, book: todosBook };
