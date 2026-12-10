// An example in a GTK window, as ./terminal.js runs one in a terminal: its root kept as its
// arguments say (./node.js: --sync relay --doc automerge:… joins a page or a terminal on that
// document), and shown with the views `views(target)` gives a GTK target (gtk/). Run with
// Node 26.7 or later, once gtk/ has its bindings (cd gtk && npm run codegen).
import process from "node:process";
import { runGtk } from "../../gtk/src/run.js";
import { nodeSync } from "./node.js";

export const runGtkSynced = async ({
	key,
	scope,
	make,
	argv = process.argv.slice(2),
	...gtkOptions
}) => {
	const synced = await nodeSync({ argv, key, scope, make }).catch((error) => {
		console.error(error.message);
		process.exit(2);
	});
	const status = await runGtk({
		...gtkOptions,
		root: synced.root,
		// What was asked of sync is taken: GTK is given no arguments of its own.
		argv: [],
		onStart: ({ host }) => {
			synced.attach(host);
		},
	});
	await synced.leave();
	process.exit(status);
};
