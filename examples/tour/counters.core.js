// The counters of counters.js, written with the core alone. A counter says it wants out with
// a notification, a `Message` sent up; the list, which holds it, takes it out. A getter is
// read in a view as a field is, with `new Field`.
import {
	ArrayType,
	ComponentSpec,
	ComponentType,
	Element,
	Field,
	If,
	Message,
	MessageHandler,
	NumberType,
	RenderEach,
	Send,
} from "../../dist/tutuca.core.js";

export const counterSpec = new ComponentSpec("Counter", {
	fields: { count: new NumberType() },
	methods: {
		get isNegative() {
			return this.count < 0;
		},
	},
	on: {
		inc: new MessageHandler((draft) => {
			draft.count += 1;
		}),
		dec: new MessageHandler((draft) => {
			draft.count -= 1;
		}),
		remove: new MessageHandler((_draft, _args, context) => {
			context.notify(new Message("removeCounter"));
		}),
	},
});

export const counterView = new Element(
	"li",
	{ class: new If(new Field("isNegative"), "counter negative", "counter") },
	{},
	[
		new Element("button", {}, { click: new Send("dec") }, ["-"]),
		new Element("span", { class: "count" }, {}, [new Field("count")]),
		new Element("button", {}, { click: new Send("inc") }, ["+"]),
		new Element("button", { class: "remove" }, { click: new Send("remove") }, ["remove"]),
	],
);

export const counterListSpec = new ComponentSpec("CounterList", {
	fields: { counters: new ArrayType(new ComponentType(counterSpec)) },
	methods: {
		get total() {
			return this.counters.reduce((sum, counter) => sum + counter.count, 0);
		},
	},
	on: {
		add: new MessageHandler((draft) => {
			draft.counters.push(counterSpec.make());
		}),
		// context.sourceStep is the step to the counter the notification came from.
		removeCounter: new MessageHandler((draft, _args, context) => {
			draft.counters.splice(context.sourceStep.index, 1);
			context.stopNotification();
		}),
	},
});

// Each counter is shown with the view its target holds for it.
export const counterListView = new Element("section", {}, {}, [
	new Element("p", { class: "total" }, {}, ["Total: ", new Field("total")]),
	new Element("button", {}, { click: new Send("add") }, ["Add a counter"]),
	new Element("ul", {}, {}, [new RenderEach("counters")]),
]);

const makeRoot = () =>
	counterListSpec.make({ counters: [counterSpec.make(), counterSpec.make({ count: 5 })] });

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

const counter = byAttr("class", /^counter/);
const inCounter = (index, name) => within(nth(counter, index), byRole("button", name));

export const countersBook = book("Counters", {
	stories: [
		story("starts with two, and says their total", {
			make: makeRoot,
			acts: [shows(counter, { count: 2 }), shows(byText("Total: 5"))],
		}),
		story("a counter counts up and down, and the total follows", {
			make: makeRoot,
			acts: [
				clicks(inCounter(0, "+")),
				clicks(inCounter(0, "+")),
				clicks(inCounter(1, "-")),
				shows(byText("Total: 6")),
				holds("the first is at two", (root) => root.counters[0].count === 2),
			],
		}),
		story("below zero a counter is negative", {
			make: makeRoot,
			acts: [clicks(inCounter(0, "-")), shows(byAttr("class", "counter negative"), { count: 1 })],
		}),
		story("one is added at the end, and one removes itself", {
			make: makeRoot,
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

export default {
	root: makeRoot(),
	specs: [counterSpec, counterListSpec],
	views: (target) => {
		target.define(counterSpec, { main: counterView });
		target.define(counterListSpec, { main: counterListView });
	},
	book: countersBook,
	styles: `
		ul { list-style: none; padding: 0; }
		.counter { display: flex; gap: 0.5rem; align-items: center; padding: 0.4rem 0; border-bottom: 1px solid var(--line-strong, color-mix(in srgb, currentColor 22%, transparent)); }
		.count { min-width: 3ch; text-align: center; font-variant-numeric: tabular-nums; }
		.negative .count { color: var(--bad, light-dark(#d93036, #ff6166)); }
		.remove { margin-left: auto; }
	`,
};
