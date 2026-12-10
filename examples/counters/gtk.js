// The list of counters as a GTK app: the same components as ./main.js and ./tui.js, with the
// views of ./gtk-views.js. Run it with Node 26.7 or later, from gtk/ (whose dependencies,
// gtkx's included, are there), once `npm run codegen` has made the bindings:
//   cd gtk && node ../examples/counters/gtk.js
import { runGtk } from "../../gtk/src/run.js";
import { makeRoot } from "./counters.js";
import { defineGtkViews } from "./gtk-views.js";

process.exitCode = await runGtk({
	applicationId: "dev.tutuca.Counters",
	title: "Counters",
	root: makeRoot(),
	views: defineGtkViews,
});
