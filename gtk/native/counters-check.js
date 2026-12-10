// The counters on real widgets: clicks as a user would (a signal emitted on the button), and
// reads back what GTK shows. node native/counters-check.js [out.png]
import process from "node:process";
import { makeRoot } from "../../examples/counters/counters.js";
import { defineGtkViews } from "../../examples/counters/gtk-views.js";
import { runGtk } from "../src/run.js";
import { byAttr, checker, screenshot, turn, widgets } from "./check.js";

const { check, failures } = checker();

await runGtk({
	applicationId: "dev.tutuca.CountersCheck",
	root: makeRoot(),
	views: defineGtkViews,
	width: 480,
	height: 400,
	argv: [],
	onStart: async ({ app, window, target }) => {
		const button = (tooltip, index = 0) => byAttr(target, "tooltipText", tooltip)[index];
		const countLabels = () =>
			widgets(
				target,
				(node) => node.tag === "AdwActionRow" && node.element.attrs.title === "Count",
			).map((row) => target.shownOf.get(row).children[0].widget);
		const counts = () => countLabels().map((label) => label.label);
		const total = () =>
			widgets(target, (node) => node.element.attrs.title === "Total").map(
				(row) => target.shownOf.get(row).children[0].widget.label,
			)[0];
		check("window content is the toolbar view", window.content?.constructor.name, "ToolbarView");
		check("counts at start", counts(), ["0", "5"]);
		button("Increase").emit("clicked");
		await turn();
		check("after +", counts(), ["1", "5"]);
		check("total", total(), "6");
		button("Decrease").emit("clicked");
		button("Decrease").emit("clicked");
		await turn();
		check("a negative count says so", [...countLabels()[0].cssClasses].sort(), [
			"error",
			"numeric",
		]);
		if (process.argv[2]) {
			await turn(400);
			screenshot(window, process.argv[2]);
		}
		const second = countLabels()[1];
		button("Remove").emit("clicked");
		await turn();
		check("after remove", counts(), ["5"]);
		check("the kept counter's label is the same widget", countLabels()[0] === second, true);
		button("Add a counter").emit("clicked");
		await turn();
		check("after add", counts(), ["5", "0"]);
		app.quit();
	},
});
console.log(failures.length === 0 ? "all good" : `${failures.length} failed`);
process.exitCode = failures.length === 0 ? 0 : 1;
