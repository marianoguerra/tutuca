// The board in a GTK window: node examples/kanban/gtk.js (Node 26.7 or later, once
// `cd gtk && npm run codegen` has made the bindings). As ./tui.js, with the views of
// ./gtk-views.js; nothing is kept unless --sync says where. With --sync relay --doc automerge:…
// it is the same board as the page with ?sync=relay on that document, and the terminal.
import { runGtkSynced } from "../sync/gtk.js";
import { defineKanbanGtkViews } from "./gtk-views.js";
import { KANBAN_KEY, makeBoard, makeScope } from "./kanban.js";

const scope = makeScope();
await runGtkSynced({
	key: KANBAN_KEY,
	scope,
	make: () => makeBoard({}, scope),
	views: defineKanbanGtkViews,
	applicationId: "dev.tutuca.Kanban",
	title: "Kanban",
	width: 960,
	height: 640,
});
