// The list of counters in a terminal: node examples/counters/tui.js
// The same host and the same three lines as ./main.js, as runTerminal writes them for every
// example in a terminal; what differs is the target, and what it is joined to. Tab moves, Enter
// presses, Ctrl+C leaves.
// With --sync relay [--doc automerge:…] it is the same as the page with ?sync=relay on that
// document; --sync local keeps it in a file (examples/sync/terminal.js).

import { runTerminal } from "../sync/terminal.js";
import { makeRoot, makeScope } from "./counters.js";
import { defineTuiViews } from "./tui-views.js";

const scope = makeScope();
await runTerminal({
	key: "tutuca-counters",
	scope,
	make: () => makeRoot(scope),
	views: defineTuiViews,
});
