// The list of counters as a GPUI app, as gpui-shell loads it: the same components as
// ./main.js, ./tui.js and ./gtk.js, with the views of ./gpui-views.js. It runs in the shell
// and not in Node: ./gpui.js bundles it and runs the shell on it.
import { gpuiApp } from "../../gpui/src/shell.js";
import { makeRoot } from "./counters.js";
import { defineGpuiViews } from "./gpui-views.js";

export default gpuiApp({ root: makeRoot(), views: defineGpuiViews });
