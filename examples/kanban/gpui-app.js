// The board as a GPUI app, as gpui-shell loads it: the components of ./kanban.js with the
// views of ./gpui-views.js. It runs in the shell and not in Node: ./gpui.js bundles it, runs
// the shell on it, and keeps its root when --sync says where.
import { gpuiSyncedApp } from "../sync/gpui-app.js";
import { defineKanbanGpuiViews } from "./gpui-views.js";
import { makeBoard, makeScope } from "./kanban.js";

const scope = makeScope();
export default gpuiSyncedApp({
	scope,
	make: () => makeBoard({}, scope),
	views: defineKanbanGpuiViews,
});
