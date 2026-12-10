// The board in a terminal: node examples/kanban/tui.js
// As ./main.js: a host, a target and the lines that join them (runTerminal, as every example
// in a terminal joins them). Nothing is kept unless --sync says where.
// Tab and Shift+Tab move, Enter presses (on a card's title it edits the card, on a list's it
// renames the list), Ctrl+C leaves. The mouse clicks, and drags a card onto a list, where it
// goes among its cards, or a list by its header onto another.
// With --sync relay [--doc automerge:…] it is the same as the page with ?sync=relay on that
// document; --sync local keeps it in a file (examples/sync/terminal.js).

import { runTerminal } from "../sync/terminal.js";
import { KANBAN_KEY, makeBoard, makeScope } from "./kanban.js";
import { defineKanbanTuiViews } from "./tui-views.js";

const scope = makeScope();
await runTerminal({
	key: KANBAN_KEY,
	scope,
	make: () => makeBoard({}, scope),
	views: defineKanbanTuiViews,
});
