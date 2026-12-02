// The search of search.js, written with Effect: its model with Effect's schemas, and its ask
// with the shapes it is asked with and answered with. Who answers it is an Effect service: a
// function of the args that gives an `Effect`, which a `Layer` provides. The scope runs it
// with a runtime of that layer (`answererOf`), and to the search it is an answer like any
// other: as the ask is given up, or its time passes, the fiber is interrupted.
//
// On a page, `app({ layer })` of tutuca.effect.js does what makeScope does here.
import { Effect, ManagedRuntime, Schema } from "effect";
import { answer, answererOf, ask, component, messages } from "../../dist/tutuca.effect.js";
import { ComponentScope } from "../../dist/tutuca.full.js";

// An ask says what it is asked with, and what comes of it.
export const search = ask("search", {
	args: { query: Schema.String },
	success: Schema.Struct({ matches: Schema.Array(Schema.String) }),
});
// How long a search waits for its answer.
const PATIENCE = 1500;

const Msg = messages({ type: { text: Schema.String } });

export const searchSpec = component({
	name: "Search",
	model: Schema.Struct({
		query: Schema.String,
		matches: Schema.Array(Schema.String),
		status: Schema.String,
	}),
	messages: Msg,
}).make({
	on: {
		type: (draft, { text }, context) => {
			draft.query = text;
			draft.matches = [];
			// What was asked before is for a query that is no longer the one typed.
			context.cancelAsk(search);
			draft.status = text === "" ? "" : "Searching…";
			if (text !== "") context.ask(search, { query: text }, { timeout: PATIENCE });
		},
	},
	// An answer comes back as a message, by how it went.
	answers: {
		search: {
			ok: (draft, { matches }) => {
				draft.matches = matches;
				draft.status = matches.length === 0 ? "Nothing matches" : "";
			},
			error: (draft, error) => {
				draft.status = error.message;
			},
			timeout: (draft) => {
				draft.status = "No answer";
			},
		},
	},
	view: (h, m) =>
		h.section(
			h.input({
				placeholder: "Search the drinks",
				value: m.query,
				"on:input": Msg.type.with({ text: h.event.value }),
			}),
			h.if(m.status, h.p({ role: "status" }, m.status)),
			h.ul(m.matches.each((match) => h.li(match))),
		),
});

const DRINKS = ["Assam tea", "Earl Grey tea", "Green tea", "Espresso", "Flat white", "Cold brew"];

// Who answers the ask, as a layer that provides its service. "slow" takes longer than the
// search waits; "fail" is an error.
export const SearchLive = answer(search, ({ query }) => {
	const lower = query.toLowerCase();
	if (lower === "fail")
		return Effect.sleep(300).pipe(Effect.andThen(Effect.fail(new Error("The list is closed"))));
	const matches = DRINKS.filter((drink) => drink.toLowerCase().includes(lower));
	return Effect.sleep(lower === "slow" ? 3000 : 300).pipe(Effect.as({ matches }));
});

// The scope the search is made in, and who answers its ask there: the service, run.
export const makeScope = () => {
	const scope = new ComponentScope("search");
	scope.registerComponent(searchSpec);
	scope.registerAskHandler(search, answererOf(ManagedRuntime.make(SearchLive), search));
	return scope;
};

import {
	answers,
	asks,
	book,
	byPlaceholder,
	byRole,
	byText,
	elapses,
	shows,
	story,
	types,
} from "../../dist/tutuca.test.js";

const box = byPlaceholder("Search the drinks");

// The story holds the ask, and answers it itself.
export const searchBook = book("Search", {
	hold: [search],
	stories: [
		story("typing asks, and the answer is shown", {
			make: () => makeScope().make(searchSpec),
			acts: [
				types(box, "tea"),
				asks(search, { query: "tea" }),
				shows(byRole("status"), { text: "Searching…" }),
				answers(search).ok({ matches: ["Assam tea", "Green tea"] }),
				shows(byRole("listitem"), { count: 2 }),
			],
		}),
		story("an answer may be that it went wrong", {
			make: () => makeScope().make(searchSpec),
			acts: [
				types(box, "tea"),
				answers(search).error(new Error("The list is closed")),
				shows(byText("The list is closed")),
			],
		}),
		story("past its time limit a search stops waiting", {
			make: () => makeScope().make(searchSpec),
			acts: [types(box, "tea"), elapses(PATIENCE), shows(byText("No answer"))],
		}),
	],
});

export default {
	root: makeScope().make(searchSpec),
	specs: [searchSpec],
	book: searchBook,
	// How an ask's time limit passes is the page's to give.
	wait: (milliseconds, callback) => {
		const timer = setTimeout(callback, milliseconds);
		return () => clearTimeout(timer);
	},
	styles: `
		input { font: inherit; padding: 0.3rem 0.5rem; width: 100%; box-sizing: border-box; }
		[role=status] { opacity: 0.7; }
	`,
};
