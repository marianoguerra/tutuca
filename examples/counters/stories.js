// The counters, as stories: where they start and what is done to them. They name what is
// shown as whoever uses it would, so the same ones run with the page's views and the terminal's.
import {
	book,
	byAttr,
	byRole,
	byText,
	clicks,
	holds,
	nth,
	shows,
	story,
	within,
} from "../../dist/tutuca.test.js";
import { defineViews, makeRoot } from "./counters.js";

const counter = byAttr("class", /^counter/);
const inCounter = (index, name) => within(nth(counter, index), byRole("button", name));

export const countersBook = book("Counters", {
	stories: [
		story("starts with two, and says their total", {
			make: () => makeRoot(),
			acts: [shows(counter, { count: 2 }), shows(byText("Total: 5"))],
		}),
		story("a counter counts up and down, and the total follows", {
			make: () => makeRoot(),
			acts: [
				clicks(inCounter(0, "+")),
				clicks(inCounter(0, "+")),
				clicks(inCounter(1, "-")),
				shows(byText("Total: 6")),
				holds("the first is at two", (root) => root.counters[0].count === 2),
			],
		}),
		story("below zero a counter is negative", {
			make: () => makeRoot(),
			acts: [
				clicks(inCounter(0, "-")),
				holds("the first is negative", (root) => root.counters[0].isNegative),
				shows(byText("Total: 4")),
			],
		}),
		story("one is added at the end, and one removes itself", {
			make: () => makeRoot(),
			acts: [
				clicks(byRole("button", "Add a counter")),
				shows(counter, { count: 3 }),
				clicks(inCounter(0, "remove")),
				shows(counter, { count: 2 }),
				holds("the one at five is first now", (root) => root.counters[0].count === 5),
			],
		}),
	],
});

// The example a playground, and the test beside this, reads: the counters' views for a page and
// their stories.
export default { views: defineViews, book: countersBook };
