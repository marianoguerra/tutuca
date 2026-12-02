// A list of counters: the components, and their views for a DOM target. No DOM is touched here.
import {
	$if,
	ComponentScope,
	component,
	field,
	html,
	message,
	renderEach,
	Schema,
	send,
} from "../../dist/tutuca.full.js";

export const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: Schema.Number }),
	messages: { inc: {}, dec: {}, remove: {} },
	notifies: { removeCounter: {} },
	queries: { isNegative: Schema.Boolean },
}).make({
	queries: {
		get isNegative() {
			return this.count < 0;
		},
	},
	on: {
		inc: (draft) => {
			draft.count += 1;
		},
		dec: (draft) => {
			draft.count -= 1;
		},
		// A counter can't remove itself: it isn't in itself. It says so upwards.
		remove: (_draft, _args, context) => {
			context.notify(message("removeCounter"));
		},
	},
});

export const counterListSpec = component({
	name: "CounterList",
	model: Schema.Struct({ counters: Schema.Array(Schema.Component(counterSpec)) }),
	messages: { add: {}, removeCounter: {} },
	queries: { total: Schema.Number },
}).make({
	queries: {
		get total() {
			return this.counters.reduce((sum, counter) => sum + counter.count, 0);
		},
	},
	on: {
		add: (draft, _args, context) => {
			draft.counters.push(context.make(counterSpec));
		},
		// context.sourceStep is the step to the child the notification came from.
		removeCounter: (draft, _args, context) => {
			draft.counters.splice(context.sourceStep.index, 1);
			context.stopNotification();
		},
	},
});

const { section, h1, p, ul, li, span, button } = html.tags;

export const defineViews = (target) => {
	target.define(counterSpec, {
		main: li(
			{ class: $if(field("isNegative"), "counter negative", "counter") },
			button({ on: { click: send("dec") } }, "-"),
			span({ class: "count" }, field("count")),
			button({ on: { click: send("inc") } }, "+"),
			button({ class: "remove", on: { click: send("remove") } }, "remove"),
		),
	});
	target.define(counterListSpec, {
		main: section(
			{},
			h1({}, "Counters"),
			p({ class: "total" }, "Total: ", field("total")),
			button({ class: "add", on: { click: send("add") } }, "Add a counter"),
			ul({}, renderEach("counters")),
		),
	});
};

// The scope the counters are made in: what makes them again from their refs, when they are
// kept somewhere (examples/sync).
export const makeScope = () => {
	const scope = new ComponentScope("counters");
	scope.registerComponent(counterSpec);
	scope.registerComponent(counterListSpec);
	return scope;
};

export const makeRoot = (scope = makeScope()) =>
	scope.make(counterListSpec, {
		counters: [scope.make(counterSpec), scope.make(counterSpec, { count: 5 })],
	});
