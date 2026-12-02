// The counters of ../counters, shown with margaui: the same components, with views whose
// elements name the margaui classes they want. No DOM is touched here, and no stylesheet is
// written: util/margaui reads these views and has the css made for the names it finds.
import { $if, field, html, renderEach, send } from "../../dist/tutuca.full.js";
import { counterListSpec, counterSpec } from "../counters/counters.js";

const { section, h1, p, ul, li, span, button } = html.tags;

export const defineViews = (target) => {
	target.define(counterSpec, {
		main: li(
			{ class: "counter flex items-center gap-2 py-2" },
			button({ class: "btn btn-sm btn-circle", on: { click: send("dec") } }, "-"),
			span(
				// Both branches are read: an If in a class attr gives every name it may give.
				{
					class: $if(
						field("isNegative"),
						"count badge badge-lg badge-error",
						"count badge badge-lg badge-neutral",
					),
				},
				field("count"),
			),
			button({ class: "btn btn-sm btn-circle", on: { click: send("inc") } }, "+"),
			button(
				{ class: "remove btn btn-sm btn-ghost ml-auto", on: { click: send("remove") } },
				"remove",
			),
		),
	});
	target.define(counterListSpec, {
		main: section(
			{ class: "card bg-base-100 shadow-md max-w-md mx-auto my-8" },
			section(
				{ class: "card-body" },
				h1({ class: "card-title" }, "Counters"),
				p({ class: "total text-sm opacity-70" }, "Total: ", field("total")),
				ul({}, renderEach("counters")),
				button({ class: "add btn btn-primary", on: { click: send("add") } }, "Add a counter"),
			),
		),
	});
};
