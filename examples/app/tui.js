// The example in a terminal: node examples/app/tui.js
// As ./main.js: a host, a target and the lines that join them (runTerminal, as every example
// in a terminal joins them). What is outside is other things here: a terminal instead of a
// page, and no address bar. Nothing is kept unless --sync says where.
// Tab and Shift+Tab move, Enter presses, PageUp and PageDown scroll, Ctrl+C leaves. The mouse
// clicks, drags a todo onto another, and its wheel scrolls.
// With --sync relay [--doc automerge:…] it is the same as the page with ?sync=relay on that
// document; --sync local keeps it in a file (examples/sync/terminal.js).

import { runTerminal } from "../sync/terminal.js";
import { makeAnswers } from "./answers.js";
import { makeRoot, makeScopes } from "./app.js";
import { defineAppTuiViews } from "./tui-views.js";

const scopes = makeScopes(makeAnswers());
await runTerminal({
	key: "tutuca-app",
	scope: scopes.app,
	make: () => makeRoot(scopes),
	views: defineAppTuiViews,
	// A terminal has no title to change: an order placed is nobody's business here.
	on: { orderPlaced: () => {} },
});
