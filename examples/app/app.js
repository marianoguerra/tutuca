// The whole example: tabs holding a list of counters, TodoMVC, a picker, two shops, some
// searches, a list of books, a JSON editor and a tracker. No DOM.
import { ComponentScope, index, path } from "../../dist/tutuca.full.js";
import { counterListSpec, counterSpec } from "../counters/counters.js";
// The counters' views with margaui, as the margaui example has them.
import { defineViews as defineCounterViews } from "../margaui/views.js";
import * as asks from "./asks.js";
import { bookListSpec, defineBookViews, makeBookList } from "./books.js";
import { defineJsonViews, jsonSpecs, makeJsonEditor } from "./json.js";
import { definePickerViews, pickerSpec } from "./picker.js";
import { defineSearchViews, makeSearchBoard, searchSpecs } from "./search.js";
import { defineShopViews, shopFromSaved, shopSpecs, shopToSave } from "./shop.js";
import { defineTabsViews, tabsSpec } from "./tabs.js";
import { defineTodoViews, todoAppSpec, todoSpec } from "./todos.js";
import { defineTrackerViews, makeTracker, trackerSpecs } from "./tracker.js";

export const defineAppViews = (target) => {
	defineCounterViews(target);
	defineTodoViews(target);
	defineTabsViews(target);
	definePickerViews(target);
	defineShopViews(target);
	defineSearchViews(target);
	defineBookViews(target);
	defineJsonViews(target);
	defineTrackerViews(target);
};

// The scopes the shops are made in, and who answers what a shop asks.
//
//   app        the shop's, the searches', the JSON editor's and the tracker's components;
//              now, placeOrder, search
//   app/demo   its own placeOrder; now is found in app
//
// now(): the time, as text. placeOrder(order): a promise of { number }. failOrder(order): what
// the demo scope does instead: a promise that rejects. search({ query }, { signal }): a promise
// of { query, matches }, which may give up when signal is aborted.
export const makeScopes = ({ now, placeOrder, failOrder, search }) => {
	const app = new ComponentScope("app");
	const specs = [
		tabsSpec,
		counterListSpec,
		counterSpec,
		todoAppSpec,
		todoSpec,
		bookListSpec,
		pickerSpec,
		...shopSpecs,
		...searchSpecs,
		...jsonSpecs,
		...trackerSpecs,
	];
	for (const spec of specs) app.registerComponent(spec);
	app.registerAskHandler(asks.now, now);
	app.registerAskHandler(asks.placeOrder, placeOrder);
	app.registerAskHandler(asks.search, search);
	// What the picker asks for: a new one of an example, made in this scope.
	app.registerAskHandler(asks.makeExample, ({ example }) => {
		const found = EXAMPLES.find((one) => one.example === example);
		if (found === undefined) throw new Error(`There is no example ${example}`);
		return found.make(app);
	});
	const demo = app.child("demo");
	demo.registerAskHandler(asks.placeOrder, failOrder);
	return { app, demo };
};

// What the JSON editor starts with.
export const SAMPLE_JSON = {
	name: "tutuca",
	version: 1,
	private: true,
	keywords: ["components", "paths", "messages"],
	author: { name: "someone", url: null },
	modules: [
		{ name: "schema", imports: [] },
		{ name: "record", imports: ["schema"] },
	],
};

// Every example the picker offers, by name: what it is called, and how a new one is made in
// a scope. Each is made when it is picked, not before.
export const EXAMPLES = [
	{
		example: "counters",
		label: "A list of counters",
		make: (scope) => scope.make(counterListSpec),
	},
	{ example: "todos", label: "A todo list", make: (scope) => scope.make(todoAppSpec) },
	{
		example: "shops",
		label: "Two shops",
		make: (scope) =>
			scope.make("ShopPair", {
				left: shopFromSaved(scope, SHOPS[0]),
				right: shopFromSaved(scope, SHOPS[1]),
			}),
	},
	{ example: "search", label: "Searches", make: (scope) => makeSearchBoard(scope) },
	{ example: "books", label: "A list of books", make: (scope) => makeBookList(scope) },
	{ example: "json", label: "A JSON editor", make: (scope) => makeJsonEditor(scope, SAMPLE_JSON) },
	{ example: "tracker", label: "A tracker", make: (scope) => makeTracker(scope) },
];

// The two shops, as they are stored: the same component, made in two scopes.
export const SHOPS = [
	{ ref: "Shop", title: "Shop" },
	{ ref: "demo/Shop", title: "Shop out of stock" },
];

// savedTodos: [{ title, completed }], and savedShops: [{ ref, title }], the left and the right:
// what was stored before.
export const makeRoot = (scopes, savedTodos = [], filter = "all", savedShops = SHOPS) =>
	scopes.app.make(tabsSpec, {
		titles: ["Counters", "Todos", "Picker", "Shops", "Search", "Books", "JSON", "Tracker"],
		current: 1,
		panels: [
			scopes.app.make(counterListSpec, {
				counters: [scopes.app.make(counterSpec), scopes.app.make(counterSpec, { count: 5 })],
			}),
			scopes.app.make(todoAppSpec, {
				filter,
				todos: savedTodos.map((saved) => scopes.app.make(todoSpec, saved)),
			}),
			// Made in the app's scope, where who makes examples is said.
			scopes.app.make(pickerSpec, {
				options: EXAMPLES.map(({ label, example }) => ({ label, example })),
			}),
			// The same shop twice, made in two scopes: what differs is who answers. Each is made
			// from its ref, which says the scope.
			scopes.app.make("ShopPair", {
				left: shopFromSaved(scopes.app, savedShops[0]),
				right: shopFromSaved(scopes.app, savedShops[1]),
			}),
			makeSearchBoard(scopes.app),
			makeBookList(scopes.app),
			makeJsonEditor(scopes.app, SAMPLE_JSON),
			makeTracker(scopes.app),
		],
	});

// Where the todo app is in the root.
export const todoAppPath = path(index("panels", 1));

// What of the todo app is worth storing.
export const todosToSave = (root) =>
	todoAppPath.getIn(root).todos.map((todo) => ({ title: todo.title, completed: todo.completed }));

// Where the shops are in the root, and what of them is worth storing.
export const shopPairPath = path(index("panels", 3));
export const shopsToSave = (root) => {
	const { left, right } = shopPairPath.getIn(root);
	return [shopToSave(left), shopToSave(right)];
};
