// The counters in a terminal: the components of ./counters.js, with views for a terminal
// target. Nothing here is the DOM's, and nothing in the components changed.
import { $if, field, renderEach, send, tui } from "../../dist/tutuca.tui.js";
import { counterListSpec, counterSpec } from "./counters.js";

const { box, text, button } = tui.tags;

export const defineTuiViews = (target) => {
	target.define(counterSpec, {
		main: box(
			{ class: "counter", direction: "row", gap: 1 },
			button({ on: { click: send("dec") } }, "-"),
			// A text is as wide as what it says: a box gives the count a column of its own.
			box({ width: 5 }, text({ color: $if(field("isNegative"), "red", null) }, field("count"))),
			button({ on: { click: send("inc") } }, "+"),
			button({ on: { click: send("remove") } }, "remove"),
		),
	});
	target.define(counterListSpec, {
		main: box(
			{ border: true, title: "Counters", padding: 1, gap: 1 },
			text({}, "Total: ", field("total")),
			box({}, renderEach("counters")),
			button({ on: { click: send("add") } }, "Add a counter"),
		),
	});
};
