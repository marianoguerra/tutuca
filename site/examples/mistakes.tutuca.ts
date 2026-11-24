// The mistakes example as a pure-tutuca module, mistakes kept: three that tutuca's lint
// reports, and a story's rename(42) that the message's type turns away.
import { button, div, field, h3, p, send } from "tutuca/view";

export type Greeting = { name: string; greetings: number };

export const Greeting = {
	defaults: { name: "World", greetings: 0 },
	constraints: { greetings: { int: true, min: 0 } },
	view: div(
		{ class: "flex flex-col gap-2" },
		// Mistake 1: the field is name, not nmae.
		h3({ class: "text-xl" }, "Hello, ", field("nmae"), "!"),
		p({}, "Greeted ", field("greetings"), " times."),
		div(
			{ class: "flex gap-2" },
			button({ class: "btn btn-primary", "on:click": send("greet") }, "Greet"),
			// Mistake 2: rename takes one string, this sends none.
			button({ class: "btn", "on:click": send("rename") }, "Rename"),
			// Mistake 3: there is no reset handler.
			button({ class: "btn btn-ghost", "on:click": send("reset") }, "Reset"),
		),
	),
	on: {
		greet: {
			run(next, []: []) {
				next.greetings += 1;
			},
		},
		rename: {
			run(next, [name]: [string]) {
				next.name = name;
			},
		},
	},
};
