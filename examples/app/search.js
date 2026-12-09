// Searches: each one asks, as you type, for what matches. Answers are slow, come back in any
// order, and may not come at all. Searches can be added and removed while they wait. No DOM is
// touched here, and nothing here knows who answers.
//
// What it is there to show:
//   - cancelAsk then ask: only the latest search is answered; the one it replaces is given up,
//     and whoever was answering it is told (its signal is aborted).
//   - a time limit: past it the answer is "timeout", and what comes later is dropped.
//   - answers checked by id: remove a search while it waits, and its answer doesn't land on the
//     search that moved into its place.
//   - a default made in a scope: the board's pinned search isn't given, it is the field's
//     default, and it still has someone to ask.
import {
	$if,
	abstractPath,
	component,
	each,
	eventValue,
	field,
	html,
	IndexStep,
	local,
	message,
	render,
	renderEach,
	Schema,
	send,
} from "../../dist/tutuca.full.js";
import * as asks from "./asks.js";

// How long a search waits for its answer.
export const SEARCH_TIMEOUT = 1500;

export const searchSpec = component({
	name: "Search",
	model: Schema.Struct({
		query: Schema.String.annotate({ "tutuca/sync": "local" }),
		// What the last answer said, and for which query: the two always go together.
		matches: Schema.Array(Schema.String).annotate({ "tutuca/sync": "none" }),
		matchesFor: Schema.String.annotate({ "tutuca/sync": "none" }),
		searching: Schema.Boolean.annotate({ "tutuca/sync": "none" }),
		status: Schema.String.annotate({ "tutuca/sync": "none" }),
		asked: Schema.Number.annotate({ "tutuca/sync": "none" }),
		gaveUp: Schema.Number.annotate({ "tutuca/sync": "none" }),
		removable: Schema.Boolean,
	}),
	messages: { type: { text: Schema.String }, remove: {} },
	notifies: { removeSearch: {} },
	// The ask it uses: what it is answered with is held to what the ask says comes of it.
	uses: { search: asks.search },
	queries: { hasMatches: Schema.Boolean, counts: Schema.String },
}).make({
	queries: {
		get hasMatches() {
			return this.matches.length > 0;
		},
		get counts() {
			return `asked ${this.asked} · gave up ${this.gaveUp}`;
		},
	},
	on: {
		type: (draft, args, context) => {
			draft.query = args.text;
			// Whatever is still waiting is for a query that is no longer the one typed.
			if (draft.searching) draft.gaveUp += 1;
			context.cancelAsk(asks.search);
			draft.status = "";
			if (args.text.trim() === "") {
				draft.searching = false;
				draft.matches = [];
				draft.matchesFor = "";
				return;
			}
			draft.searching = true;
			draft.asked += 1;
			context.ask(asks.search, { query: args.text }, { timeout: SEARCH_TIMEOUT });
		},
		remove: (_draft, _args, context) => {
			context.notify(message("removeSearch"));
		},
	},
	answers: {
		search: {
			// found: { query, matches }, the query it answers as well as what matched.
			ok: (draft, found) => {
				draft.searching = false;
				draft.matches = found.matches;
				draft.matchesFor = found.query;
				draft.status = found.matches.length === 0 ? `Nothing matches “${found.query}”` : "";
			},
			error: (draft, error) => {
				draft.searching = false;
				draft.status = error.message;
			},
			timeout: (draft, milliseconds) => {
				draft.searching = false;
				draft.status = `No answer in ${milliseconds / 1000} s`;
			},
			unhandled: (draft) => {
				draft.searching = false;
				draft.status = "Nobody here searches";
			},
		},
	},
});

export const searchBoardSpec = component({
	name: "SearchBoard",
	model: Schema.Struct({
		// Never given: the default, made in the scope the board is made in.
		pinned: Schema.Component(searchSpec),
		others: Schema.Array(Schema.Component(searchSpec)),
	}),
	messages: { add: {}, removeSearch: {}, removeFirst: {} },
}).make({
	on: {
		add: (draft, _args, context) => {
			draft.others.push(context.make(searchSpec, { removable: true }));
		},
		removeSearch: (draft, _args, context) => {
			const step = context.sourceStep;
			if (step instanceof IndexStep && step.field === "others") draft.others.splice(step.index, 1);
			context.stopNotification();
		},
		// Removes the first of the others: what the one after it moves into the place of.
		removeFirst: (draft) => {
			draft.others.shift();
		},
	},
});

export const searchSpecs = [searchSpec, searchBoardSpec];

// A board made in a scope, with two searches besides the pinned one.
export const makeSearchBoard = (scope) =>
	scope.make(searchBoardSpec, {
		others: [
			scope.make(searchSpec, { removable: true }),
			scope.make(searchSpec, { removable: true }),
		],
	});

const { section, div, h3, p, ul, li, span, input, button } = html.tags;
const H3 = "text-xs font-semibold uppercase tracking-wide opacity-60";

export const defineSearchViews = (target) => {
	target.define(searchSpec, {
		main: li(
			{ class: "search border-b border-base-300 py-2" },
			div(
				{ class: "search-row flex gap-2" },
				input({
					class: "search-input input input-sm flex-1",
					placeholder: "Search teas and coffees… (try “slow”)",
					value: field("query"),
					on: { input: send("type", { text: eventValue() }) },
				}),
				$if(
					field("removable"),
					button(
						{
							class: "remove btn btn-sm btn-ghost btn-square",
							title: "Remove",
							on: { click: send("remove") },
						},
						"×",
					),
				),
			),
			p(
				{ class: "search-status my-1 text-sm" },
				$if(field("searching"), span({ class: "searching text-warning" }, "Searching… ")),
				$if(field("status"), span({ class: "error text-error" }, field("status"), " ")),
				span({ class: "counts opacity-60" }, field("counts")),
			),
			$if(
				field("hasMatches"),
				div(
					{ class: "matches" },
					p(
						{ class: "matches-for my-1 text-sm opacity-60" },
						"Matches for “",
						field("matchesFor"),
						"”",
					),
					ul({}, each("matches", li({ class: "match py-0.5 pl-3" }, local("value")))),
				),
			),
		),
	});
	target.define(searchBoardSpec, {
		main: section(
			{ class: "search-board flex flex-col gap-2" },
			h3({ class: H3 }, "Pinned"),
			ul({ class: "searches" }, render(abstractPath("pinned"))),
			h3({ class: H3 }, "Others"),
			ul({ class: "searches" }, renderEach("others")),
			div(
				{ class: "search-actions mt-2 flex gap-2" },
				button(
					{ class: "add-search btn btn-sm btn-primary", on: { click: send("add") } },
					"Add a search",
				),
				button(
					{ class: "remove-first btn btn-sm", on: { click: send("removeFirst") } },
					"Remove the first of the others",
				),
			),
		),
	});
};
