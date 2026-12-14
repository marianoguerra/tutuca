// The board in a GPUI window: node examples/kanban/gpui.js, once gpui/ has its dependencies
// (cd gpui && npm install; the shell is downloaded the first time). As ./gtk.js, with the
// views of ./gpui-views.js; nothing is kept unless --sync says where. With --sync relay
// --doc automerge:… it is the same board as the page with ?sync=relay on that document, the
// terminal and the GTK window.
import { fileURLToPath } from "node:url";
import { runGpuiSynced } from "../sync/gpui.js";
import { KANBAN_KEY, makeBoard, makeScope } from "./kanban.js";

const scope = makeScope();
await runGpuiSynced({
	key: KANBAN_KEY,
	scope,
	make: () => makeBoard({}, scope),
	entry: fileURLToPath(new URL("./gpui-app.js", import.meta.url)),
	name: "kanban",
	window: { width: 960, height: 640 },
});
