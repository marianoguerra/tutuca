// The jar of contracts.js, written with the core alone. The core has no contracts, no
// invariants and no shapes of args: what they say beside a handler, as data, the handler says
// here in its code. It holds the same, and its stories pass, but nothing outside it can read
// why: lint can't check what is sent against what is taken, property tests can't make args,
// and a message that changes nothing says nothing of why.
import {
	ComponentSpec,
	Element,
	Field,
	MessageHandler,
	NumberType,
	Send,
} from "../../dist/tutuca.core.js";

// What fits in a jar.
const FITS = 6;

export const jarSpec = new ComponentSpec("Jar", {
	fields: { cookies: new NumberType() },
	on: {
		// A jar gives no more cookies than it has.
		take: new MessageHandler((draft, { many }) => {
			if (draft.cookies >= many) draft.cookies -= many;
		}),
		// And holds no more than fit.
		bake: new MessageHandler((draft, { many }) => {
			if (draft.cookies + many <= FITS) draft.cookies += many;
		}),
	},
});

export const jarView = new Element("section", {}, {}, [
	new Element("p", { class: "cookies" }, {}, [new Field("cookies"), " cookies"]),
	new Element("button", {}, { click: new Send("take", { many: 1 }) }, ["Take 1"]),
	new Element("button", {}, { click: new Send("take", { many: 3 }) }, ["Take 3"]),
	new Element("button", {}, { click: new Send("bake", { many: 2 }) }, ["Bake 2"]),
]);

const makeRoot = () => jarSpec.make({ cookies: 4 });

import {
	always,
	book,
	byRole,
	byText,
	clicks,
	holds,
	shows,
	story,
} from "../../dist/tutuca.test.js";

export const jarBook = book("Jar", {
	// What the handlers hold to, said of every run. A click that would break it changes nothing,
	// so exploring clicks whatever is shown.
	rules: [
		always(
			holds("it has some or none, and they fit", (jar) => jar.cookies >= 0 && jar.cookies <= FITS),
		),
	],
	cover: "messages",
	stories: [
		story("cookies are taken and baked", {
			make: makeRoot,
			acts: [
				clicks(byRole("button", "Take 3")),
				shows(byText("1 cookies")),
				clicks(byRole("button", "Bake 2")),
				shows(byText("3 cookies")),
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
	views: (target) => target.define(jarSpec, { main: jarView }),
	book: jarBook,
	styles: `
		.cookies { font-size: 1.4rem; margin: 0 0 0.75rem; }
		button { margin-right: 0.4rem; }
	`,
};
