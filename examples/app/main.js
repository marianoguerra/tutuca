// The example in a page: a host and a target joined, with the css margaui makes for the class
// names the views use (../margaui/page.js), and what is outside the component tree: time, the
// address bar, storage, the page title, whoever places orders, and whoever searches. With
// ?sync= (examples/sync) the root is kept and shared as that says, and not by hand.
import { message } from "../../dist/tutuca.full.js";
import { readSaved, styledPage, writeSaved } from "../margaui/page.js";
import { makeAnswers } from "./answers.js";
import {
	defineAppViews,
	makeRoot,
	makeScopes,
	SHOPS,
	shopsToSave,
	todoAppPath,
	todosToSave,
} from "./app.js";
import { filterOfHash } from "./todos.js";

const STORAGE_KEY = "tutuca-todos";
const SHOPS_KEY = "tutuca-shops";

const scopes = makeScopes(makeAnswers());

const savedTodos = readSaved(STORAGE_KEY, []);
// The shops are stored as refs: each is made again in the scope it was made in.
const savedShops = readSaved(SHOPS_KEY, SHOPS);
const { host, synced } = await styledPage({
	key: "tutuca-app",
	scope: scopes.app,
	make: () => makeRoot(scopes, savedTodos, filterOfHash(location.hash), savedShops),
	views: defineAppViews,
	// The class names the page itself uses, outside any view.
	extra: [document.body.className, document.querySelector(".note").className],
	// What the host itself does with a message: here, with a notification nobody stopped.
	on: {
		orderPlaced: (args) => {
			document.title = `Order ${args.number} placed`;
		},
	},
	// How an ask's time limit passes.
	wait: (milliseconds, callback) => {
		const timer = setTimeout(callback, milliseconds);
		return () => clearTimeout(timer);
	},
});

// The address bar: a change of hash is a message to the todo app, like any other.
addEventListener("hashchange", () => {
	host.send(todoAppPath, message("setFilter", { filter: filterOfHash(location.hash) }));
});

// Storage, when nothing else keeps the root: whoever wants to know of every change of the root
// subscribes to the state.
if (synced.mode === null)
	host.state.subscribe((root) => {
		writeSaved(STORAGE_KEY, todosToSave(root));
		writeSaved(SHOPS_KEY, shopsToSave(root));
	});
