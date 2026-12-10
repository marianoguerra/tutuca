// The board in a page: a host and a target joined, with the css margaui makes for the class
// names the views use (../margaui/page.js). The board is kept in the page's storage, as data;
// with ?sync= (examples/sync), as that says instead.
import { readSaved, styledPage, writeSaved } from "../margaui/page.js";
import { KANBAN_KEY, makeBoard, makeScope } from "./kanban.js";
import { defineKanbanViews } from "./web-views.js";

// What is kept of a board: each list's title, and each card's title and labels.
const toSave = (board) =>
	board.lists.map((list) => [list.title, list.cards.map((card) => [card.title, card.labels])]);

const scope = makeScope();
const { host, synced } = await styledPage({
	key: KANBAN_KEY,
	scope,
	make: () => makeBoard({ lists: readSaved(KANBAN_KEY, undefined) }, scope),
	views: defineKanbanViews,
});

// Kept by hand, as data, when nothing else keeps it.
if (synced.mode === null)
	host.state.subscribe((root) => {
		writeSaved(KANBAN_KEY, toSave(root));
	});
