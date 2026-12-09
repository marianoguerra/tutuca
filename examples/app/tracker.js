// A tracker: things to log with a tap, shown in sections. The tracker holds the things; a
// section only says which of them it shows. No DOM is touched here.
//
// What it is there to show, provided values:
//   - The tracker provides its things and a goal; each section provides a goal of its own.
//     A section renders the things from what is provided (RenderEach(provided("things"))),
//     and a thing reads the goal of the nearest provider above where it is shown.
//   - Water is in both sections: the same thing, shown twice. Logging it in one shows the new
//     count in both, since there is one water, in the tracker.
//   - A tap reaches the thing where it really is, and the notification it sends goes up the
//     way it was reached: the section it was tapped in counts it, the other doesn't, and then
//     the tracker. The section reads the provided things from its handler, to total them.
//   - A thing asks what time it is; the answer comes back the way the tap came.
import {
	$if,
	abstractPath,
	component,
	field,
	html,
	loopOf,
	message,
	provided,
	renderEach,
	Schema,
	send,
} from "../../dist/tutuca.full.js";
import * as asks from "./asks.js";

// What a thing says when it is logged, to the section it was tapped in and to the tracker.
const Logged = { title: Schema.String };

export const thingSpec = component({
	name: "Thing",
	model: Schema.Struct({
		id: Schema.String,
		emoji: Schema.String,
		title: Schema.String,
		count: Schema.Number,
		last: Schema.String,
	}),
	messages: { log: {} },
	notifies: { logged: Logged },
	// The ask it uses: the time it is answered with is text.
	uses: { now: asks.now },
}).make({
	on: {
		log: (draft, _args, context) => {
			draft.count += 1;
			context.ask(asks.now);
			context.notify(message("logged", { title: draft.title }));
		},
	},
	answers: {
		now: {
			ok: (draft, time) => {
				draft.last = String(time);
			},
		},
	},
});

export const sectionSpec = component({
	name: "TrackerSection",
	model: Schema.Struct({
		title: Schema.String,
		ids: Schema.Array(Schema.String),
		goal: Schema.Number,
		// Taps made in this section, and how many times its things were logged in all.
		taps: Schema.Number,
		total: Schema.Number,
	}),
	provides: { goal: abstractPath("goal") },
	messages: { logged: Logged },
}).make({
	// The things the tracker provides that are this section's.
	loops: {
		mine: {
			of: provided("things"),
			filter: (section, thing) => section.ids.includes(thing.id),
		},
	},
	on: {
		// Heard on its way up from a thing tapped here; it goes on to the tracker.
		logged: (draft, _args, context) => {
			draft.taps += 1;
			draft.total = context
				.provided("things")
				.filter((thing) => draft.ids.includes(thing.id))
				.reduce((sum, thing) => sum + thing.count, 0);
		},
	},
});

export const trackerSpec = component({
	name: "Tracker",
	model: Schema.Struct({
		things: Schema.Array(Schema.Component(thingSpec)),
		sections: Schema.Array(Schema.Component(sectionSpec)),
		goal: Schema.Number,
		last: Schema.String,
	}),
	provides: {
		things: abstractPath("things"),
		goal: abstractPath("goal"),
	},
	messages: { logged: Logged },
}).make({
	on: {
		logged: (draft, args, context) => {
			draft.last = args.title;
			context.stopNotification();
		},
	},
});

export const trackerSpecs = [thingSpec, sectionSpec, trackerSpec];

const THINGS = [
	["water", "💧", "Drink water"],
	["walk", "🚶", "Take a walk"],
	["stretch", "🧘", "Stretch"],
	["read", "📖", "Read a chapter"],
];

// Made in a scope, so a thing has someone to ask the time.
export const makeTracker = (scope) =>
	scope.make(trackerSpec, {
		goal: 5,
		things: THINGS.map(([id, emoji, title]) => scope.make(thingSpec, { id, emoji, title })),
		sections: [
			scope.make(sectionSpec, { title: "Body", ids: ["water", "walk", "stretch"], goal: 3 }),
			scope.make(sectionSpec, { title: "Mind", ids: ["water", "read"], goal: 8 }),
		],
	});

const { section, div, h3, p, span, button } = html.tags;

export const defineTrackerViews = (target) => {
	target.define(thingSpec, {
		main: button(
			{
				class:
					"thing grid cursor-pointer grid-cols-[1.5rem_1fr_auto] items-baseline gap-x-2 gap-y-1 rounded-box border border-base-300 bg-base-100 px-3 py-2 text-left hover:border-base-content/40",
				on: { click: send("log") },
			},
			span({ class: "emoji" }, field("emoji")),
			span({ class: "thing-title" }, field("title")),
			// The goal of the nearest provider above where it is shown.
			span(
				{ class: "thing-count tabular-nums opacity-70" },
				field("count"),
				" / ",
				provided("goal"),
			),
			$if(
				field("last"),
				span(
					{ class: "thing-last col-span-2 col-start-2 text-xs opacity-60" },
					"at ",
					field("last"),
				),
			),
		),
	});
	target.define(sectionSpec, {
		main: section(
			{ class: "tracker-section flex flex-col gap-2" },
			h3({ class: "font-semibold" }, field("title"), " · goal ", field("goal")),
			div({ class: "things flex flex-col gap-2" }, renderEach(loopOf("mine"))),
			p(
				{ class: "section-counts text-sm opacity-60" },
				field("taps"),
				" taps here · ",
				field("total"),
				" logged in all",
			),
		),
	});
	target.define(trackerSpec, {
		main: div(
			{ class: "tracker flex flex-col gap-4" },
			p(
				{ class: "tracker-last text-sm opacity-60" },
				$if(field("last"), span({}, "Last logged: ", field("last")), "Nothing logged yet."),
			),
			div({ class: "tracker-sections grid gap-6 sm:grid-cols-2" }, renderEach("sections")),
		),
	});
};
