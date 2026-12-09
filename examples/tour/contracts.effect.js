// The jar of contracts.js, written with Effect's schemas. Only the first lines differ: what
// `Schema` is, and where `component` and `messages` come from. A schema is made the Tutuca type
// of the same kind, with its checks and what is said about it, so the component holds, checks
// and shows the same, and its stories are the same ones.
//
// With Effect, what a component asks may also be a service a `Layer` provides, and an app
// that mounts it doesn't compile until its layer provides every one (docs/effect-app.md).
import { Schema } from "effect";
import { component, messages } from "../../dist/tutuca.effect.js";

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

import {
	always,
	book,
	byRole,
	byText,
	clicks,
	holds,
	move,
	shows,
	story,
} from "../../dist/tutuca.test.js";

// What each button does to how many there are.
const BUTTONS = { "Take 1": -1, "Take 3": -3, "Bake 2": 2 };

export const jarBook = book("Jar", {
	// The invariant, said of every run.
	rules: [
		always(
			holds("it has some or none, and they fit", (jar) => jar.cookies >= 0 && jar.cookies <= FITS),
		),
	],
	// A click its contract refuses is a problem, which a run fails on: exploring clicks what
	// the jar allows.
	moves: [
		move("a click the jar allows", ({ root }, choices) => {
			const left = (button) => root.cookies + BUTTONS[button];
			const allowed = Object.keys(BUTTONS).filter(
				(button) => left(button) >= 0 && left(button) <= FITS,
			);
			return clicks(byRole("button", choices.of(allowed)));
		}),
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
	book: jarBook,
	styles: `
		.cookies { font-size: 1.4rem; margin: 0 0 0.75rem; }
		button { margin-right: 0.4rem; }
	`,
};
