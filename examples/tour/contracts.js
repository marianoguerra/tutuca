// A jar of cookies that says what it takes and what must hold. Its declaration says the
// messages it takes, each with the shape of its args. A handler written with its contract says
// what holds before it runs (`pre`) and why. An invariant holds of the component whenever
// nothing is under way. The core needs none of this: it is an extra, and a component without
// it is still a component.
//
// A message that breaks its contract changes nothing. Try "Take 3" twice, or "Bake 2" twice.
import { component, messages, Schema } from "../../dist/tutuca.full.js";

// One shape, the args of two messages.
const Count = Schema.Struct({ many: Schema.Int.check(Schema.isGreaterThan(0)) });
const Msg = messages({ take: Count, bake: Count });

// What fits in a jar.
const FITS = 6;

export const jarSpec = component({
	name: "Jar",
	model: Schema.Struct({ cookies: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)) }),
	messages: Msg,
}).make({
	invariants: {
		fits() {
			return this.cookies <= FITS;
		},
	},
	on: {
		take: {
			run: (draft, { many }) => {
				draft.cookies -= many;
			},
			pre: (jar, { many }) => jar.cookies >= many,
			why: "a jar gives no more cookies than it has",
		},
		bake: {
			run: (draft, { many }) => {
				draft.cookies += many;
			},
			pre: (jar, { many }) => jar.cookies + many <= FITS,
			why: "a jar holds no more cookies than fit",
		},
	},
	view: (h, m) =>
		h.section(
			h.p({ class: "cookies" }, m.cookies, " cookies"),
			h.button({ "on:click": Msg.take({ many: 1 }) }, "Take 1"),
			h.button({ "on:click": Msg.take({ many: 3 }) }, "Take 3"),
			h.button({ "on:click": Msg.bake({ many: 2 }) }, "Bake 2"),
		),
});

const makeRoot = () => jarSpec.make({ cookies: 4 });

import { book, byRole, byText, clicks, holds, shows, story } from "../../dist/tutuca.test.js";

export const jarBook = book("Jar", {
	stories: [
		story("cookies are taken and baked", {
			make: makeRoot,
			acts: [
				clicks(byRole("button", "Take 3")),
				shows(byText("1 cookies")),
				clicks(byRole("button", "Bake 2")),
				shows(byText("3 cookies")),
				holds("it fits", (jar) => jar.cookies <= FITS),
			],
		}),
		story("it is baked full", {
			make: makeRoot,
			acts: [clicks(byRole("button", "Bake 2")), shows(byText("6 cookies"))],
		}),
		story("the last one can be taken", {
			make: () => jarSpec.make({ cookies: 1 }),
			acts: [clicks(byRole("button", "Take 1")), shows(byText("0 cookies"))],
		}),
	],
});

export default {
	root: makeRoot(),
	specs: [jarSpec],
	book: jarBook,
	styles: `
		.cookies { font-size: 1.4rem; margin: 0 0 0.6rem; }
		button { font: inherit; padding: 0.3rem 0.6rem; margin-right: 0.4rem; cursor: pointer; }
	`,
};
