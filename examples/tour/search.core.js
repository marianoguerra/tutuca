// The search of search.js, written with the core alone. An ask is an `Ask`, a name; the scope
// the search is made in says who answers it, and an `AnswerHandler` says what the search does
// with each way an answer comes out.
import {
	AnswerHandler,
	ArrayType,
	Ask,
	ComponentScope,
	ComponentSpec,
	Each,
	Element,
	EventArg,
	Field,
	If,
	Local,
	MessageHandler,
	Send,
	StringType,
} from "../../dist/tutuca.core.js";

// What matches { query }: the answer is { matches }.
export const search = new Ask("search");
// How long a search waits for its answer.
const PATIENCE = 1500;

export const searchSpec = new ComponentSpec("Search", {
	fields: {
		query: new StringType(),
		matches: new ArrayType(new StringType()),
		status: new StringType(),
	},
	on: {
		type: new MessageHandler((draft, { text }, context) => {
			draft.query = text;
			draft.matches = [];
			// What was asked before is for a query that is no longer the one typed.
			context.cancelAsk(search);
			draft.status = text === "" ? "" : "Searching…";
			if (text !== "") context.ask(search, { query: text }, { timeout: PATIENCE });
		}),
	},
	// An answer comes back as a message, by how it went.
	answers: [
		new AnswerHandler(search, {
			ok: new MessageHandler((draft, { matches }) => {
				draft.matches = matches;
				draft.status = matches.length === 0 ? "Nothing matches" : "";
			}),
			error: new MessageHandler((draft, error) => {
				draft.status = error.message;
			}),
			timeout: new MessageHandler((draft) => {
				draft.status = "No answer";
			}),
		}),
	],
});

export const searchView = new Element("section", {}, {}, [
	new Element(
		"input",
		{ placeholder: "Search the drinks", value: new Field("query") },
		{ input: new Send("type", { text: new EventArg("value") }) },
	),
	new If(new Field("status"), new Element("p", { role: "status" }, {}, [new Field("status")])),
	new Element("ul", {}, {}, [new Each("matches", new Element("li", {}, {}, [new Local("value")]))]),
]);

const DRINKS = ["Assam tea", "Earl Grey tea", "Green tea", "Espresso", "Flat white", "Cold brew"];

// The scope the search is made in, and who answers its ask there. "slow" takes longer than
// the search waits; "fail" is an error.
export const makeScope = () => {
	const scope = new ComponentScope("search");
	scope.registerComponent(searchSpec);
	scope.registerAskHandler(
		search,
		({ query }, { signal }) =>
			new Promise((resolve, reject) => {
				const lower = query.toLowerCase();
				const found = { matches: DRINKS.filter((drink) => drink.toLowerCase().includes(lower)) };
				const timer =
					lower === "fail"
						? setTimeout(() => reject(new Error("The list is closed")), 300)
						: setTimeout(() => resolve(found), lower === "slow" ? 3000 : 300);
				// No longer wanted (given up, or out of time): nothing is left waiting.
				signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
			}),
	);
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
	views: (target) => target.define(searchSpec, { main: searchView }),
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
