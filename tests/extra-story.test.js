import assert from "node:assert/strict";
import { test } from "node:test";
import { Ask } from "../src/ask.js";
import { ComponentScope } from "../src/component.js";
import { Driver } from "../src/extra/driver.js";
import { Dom, Memory, Tree } from "../src/extra/environment.js";
import { ActResult, Book, Run, STORY_KINDS, Story } from "../src/extra/story.js";
import {
	Act,
	Answers,
	Applies,
	Arrives,
	Asks,
	Changes,
	Claim,
	Elapses,
	Fires,
	Has,
	Holds,
	Inside,
	Makes,
	NamedStart,
	Names,
	Queries,
	Receives,
	Sends,
	Shows,
	ShowsNo,
} from "../src/extra/story-acts.js";
import {
	Agrees,
	Always,
	CanAlways,
	EndsClean,
	Handled,
	LeadsTo,
	Never,
	OnlyAfter,
} from "../src/extra/story-rules.js";
import { TextTarget } from "../src/extra/to-html.js";
import { Vocabulary } from "../src/extra/vocabulary.js";
import { Message } from "../src/message.js";
import { IndexStep, Path } from "../src/path.js";
import { component, defineViews } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { html } from "../src/porcelain/tags.js";
import { eventValue, field, on, renderEach, send } from "../src/porcelain/view.js";
import { ByAttr, ByPlaceholder, ByRole, ByTag, ByText } from "../src/util/find.js";

const { div, ul, li, span, button, input, p } = html.tags;

const placeOrder = new Ask("placeOrder");

const itemSpec = component({
	name: "Item",
	model: Schema.Struct({
		title: Schema.String,
		count: Schema.Number.check(Schema.isGreaterThanOrEqualTo(0)),
	}),
}).make({
	on: {
		more: {
			pure: true,
			run: (draft) => {
				draft.count += 1;
			},
		},
		less: (draft) => {
			draft.count -= 1;
		},
		empty: (draft) => {
			draft.count = -1;
		},
	},
	renders: {
		text: li(
			span({ class: "title" }, field("title")),
			span({ class: "count" }, field("count")),
			button({ on: { click: send("more") } }, "+"),
			button({ on: { click: send("less") } }, "-"),
		),
	},
});
const cartSpec = component({
	name: "Cart",
	model: Schema.Struct({ items: Schema.Array(Schema.Component(itemSpec)), status: Schema.String }),
}).make({
	on: {
		add: (draft, { title }) => {
			draft.items.push(itemSpec.make({ title, count: 1 }));
		},
		order: (draft, _args, context) => {
			draft.status = "ordering";
			context.ask(placeOrder, { lines: draft.items.length }, { timeout: 500 });
		},
		fail: () => {
			throw new Error("No");
		},
	},
	answers: {
		placeOrder: {
			ok: (draft, { number }, context) => {
				draft.status = `ordered ${number}`;
				context.notify(new Message("orderPlaced", { number }));
			},
			timeout: (draft) => {
				draft.status = "late";
			},
		},
	},
	renders: {
		text: div(
			input({
				placeholder: "Add one",
				value: "",
				on: { keydown: on(send("add", { title: eventValue() }), { key: "Enter" }) },
			}),
			ul(renderEach("items")),
			p({ class: "status", title: field("status") }, field("status")),
			button({ on: { click: send("order") } }, "Order"),
		),
	},
});

const makeCart = ({ titles = ["milk"] } = {}) =>
	cartSpec.make({ items: titles.map((title) => itemSpec.make({ title, count: 1 })) });
const makeTarget = () => defineViews(new TextTarget(), [itemSpec, cartSpec]);
const first = new Path([new IndexStep("items", 0)]);
const box = new ByPlaceholder("Add one");

const scope = new ComponentScope("app");
scope.registerComponent(itemSpec);
scope.registerComponent(cartSpec);
// The functions of the book: what its stories start from, and what holds.
const names = new Names({
	starts: { cart: makeCart },
	checks: {
		"the first has three": (root) => root.items[0].count === 3,
		"it is empty": (root) => root.items.length === 0,
		"it reads what isn't there": (root) => root.gone.length === 0,
		"no count is below zero": (root) => root.items.every((item) => item.count >= 0),
		"a count only grows": (before, after) =>
			after.items.every((item, i) => item.count >= (before.items[i]?.count ?? 0)),
	},
	views: { titles: (root) => root.items.map((item) => item.title) },
	target: makeTarget,
	scope,
});
const cart = new NamedStart("cart");

const ordering = new Story("an order is placed and the host is told", {
	start: cart,
	acts: [
		new Fires(box, "keydown", { key: "Enter", value: "eggs" }),
		new Shows(new ByTag("li"), { count: 2 }),
		new Inside(new ByTag("ul"), [new Shows(new ByText("milk")), new ShowsNo(new ByText("tea"))]),
		new Sends(new Message("more"), first),
		new Applies(first, "more"),
		new Holds("the first has three"),
		new Fires(new ByRole("button", { name: "Order" }), "click"),
		new Asks(placeOrder, { lines: 2 }),
		new Shows(new ByAttr("class", "status"), { text: "ordering", attrs: { title: "ordering" } }),
		new Elapses(100),
		new Answers(placeOrder, "ok", { number: "A-1" }),
		new Shows(new ByText(/^ordered/), { text: "ordered A-1" }),
		new Receives(new Message("orderPlaced", { number: "A-1" })),
		new Receives(new Message("orderPlaced")),
	],
});
const late = new Story("an order nobody answers in time is late", {
	start: cart,
	acts: [new Sends(new Message("order")), new Elapses(500), new Shows(new ByText("late"))],
});
const book = new Book("Cart", { hold: [placeOrder], stories: [ordering, late] }, names);
// A story of its own book, which holds the ask: what most of what follows is run as.
const told = (title, said, more = {}) => {
	const story = new Story(title, { start: cart, ...said });
	new Book("Cart", { hold: [placeOrder], stories: [story], ...more }, names);
	return story;
};

test("a story is run act by act, on a driver of what it starts from", () => {
	const run = ordering.run();
	assert.ok(run instanceof Run);
	assert.ok(run.driver instanceof Driver);
	assert.equal(run.ok, true);
	assert.equal(run.verdict, "ok");
	assert.equal(run.failure, null);
	assert.equal(run.level, "tree");
	assert.equal(run.results.length, ordering.acts.length);
	assert.ok(run.results[0] instanceof ActResult);
	assert.equal(run.driver.root.status, "ordered A-1");
	// What was done: the acts that aren't claims.
	assert.equal(run.actions.length, 6);
	assert.equal(
		String(run),
		[
			"Cart › an order is placed and the host is told",
			'  1. fires keydown {"key":"Enter","value":"eggs"} on the one with placeholder "Add one": ok',
			"  2. shows 2 of <li>: ok",
			'  3. in <ul>: shows the text "milk"; doesn\'t show the text "tea": ok',
			"  4. sends more at .items[0]: ok",
			"  5. applies more at .items[0]: ok",
			"  6. holds: the first has three: ok",
			'  7. fires click on the button "Order": ok',
			'  8. asks placeOrder {"lines":2}: ok',
			'  9. shows [class="status"] with the text "ordering" with {"title":"ordering"}: ok',
			"  10. 100 ms pass: ok",
			'  11. answers placeOrder: ok {"number":"A-1"}: ok',
			'  12. shows the text /^ordered/ with the text "ordered A-1": ok',
			'  13. the host receives orderPlaced {"number":"A-1"}: ok',
			"  14. the host receives orderPlaced: ok",
		].join("\n"),
	);
});

test("a book's stories are checked, each as a test would", () => {
	assert.equal(late.book, book);
	assert.equal(late.fullTitle, "Cart › an order nobody answers in time is late");
	assert.deepEqual(
		book.check().map((run) => run.ok),
		[true, true],
	);
	assert.equal(new Story("alone", { start: cart }).fullTitle, "alone");
	assert.throws(() => new Story("nothing"), /a story says where it starts/);
});

test("where a story starts: a named function, or a component of the scope made with values", () => {
	const run = ordering.run({ values: { titles: ["tea", "rice"] } });
	assert.equal(run.failure.number, 2);
	assert.equal(run.failure.why, "3 are shown, not 2");
	const made = new Story("made", {
		start: new Makes("Cart", { status: "new", items: [{ $: "Item", title: "tea", count: 2 }] }),
		acts: [
			new Has({ status: "new", items: [{ title: "tea", count: 2 }] }),
			new Shows(new ByText("tea")),
		],
	});
	assert.equal(made.run({ names }).ok, true);
	assert.equal(String(made.start), "a Cart");
	assert.throws(
		() => new Story("lost", { start: new NamedStart("gone") }).run({ names }),
		/Nothing is named "gone" among the starts/,
	);
});

test("a book says which names its stories use and it hasn't", () => {
	const story = () => new Story("asks", { start: cart, acts: [new Holds("it is so")] });
	assert.throws(
		() => new Book("Cart", { stories: [story()] }, names),
		/Cart: nothing is named "it is so" among the checks/,
	);
	// One read from data has no names until it is given them.
	const unnamed = new Book("Cart", { stories: [story()] });
	assert.equal(unnamed.names, null);
	assert.throws(() => unnamed.named(names), /nothing is named "it is so"/);
	assert.deepEqual(
		book
			.named(names)
			.check()
			.map((run) => run.ok),
		[true, true],
	);
});

test("what an act needs and the run has not is skipped alone, saying what it needs", () => {
	const blind = new Story("blind", {
		start: cart,
		acts: [
			new Sends(new Message("more"), first),
			new Shows(new ByTag("li")),
			new Has({ count: 2 }, first),
		],
	});
	const run = blind.run({ names, environment: new Memory() });
	assert.equal(run.level, "memory");
	assert.deepEqual(run.results.map(String), [
		"1. sends more at .items[0]: ok",
		"2. shows <li>: skipped: needs tree",
		'3. has {"count":2} at .items[0]: ok',
	]);
	assert.equal(run.ok, true);
	assert.equal(run.skipped.length, 1);
	assert.equal(blind.run({ names, environment: new Tree(makeTarget) }).skipped.length, 0);
	// An act of one's own says the least it needs.
	class Focused extends Claim {
		get needs() {
			return "dom";
		}
		check(driver) {
			return driver.environment.window.focused ? null : "nothing has the focus";
		}
		toString() {
			return "something has the focus";
		}
	}
	const focusing = new Story("focus", { start: cart, acts: [new Focused()] });
	assert.deepEqual(focusing.run({ names }).results.map(String), [
		"1. something has the focus: skipped: needs dom",
	]);
	const page = new Dom({ focused: true }, makeTarget);
	assert.equal(focusing.run({ names, environment: page }).ok, true);
});

// Each: an act that isn't as expected, what became of it, and why it says so.
const FAILURES = [
	[new Shows(new ByText("tea")), "failed", 'Nothing shown is the text "tea"'],
	[new Shows(new ByTag("li"), { text: "eggs" }), "failed", 'it shows "milk2+-", not "eggs"'],
	[new Shows(box, { value: "x" }), "failed", 'its value is "", not "x"'],
	[
		new Shows(new ByTag("li"), { attrs: { class: "done" } }),
		"failed",
		'its class is null, not "done"',
	],
	[new ShowsNo(new ByText("milk")), "failed", "1 shown"],
	[new Holds("it is empty"), "failed", "it doesn't hold"],
	[
		new Has({ count: 5 }, first),
		"failed",
		'it has {"title":"milk","count":2}, which doesn\'t say {"count":5}',
	],
	[new Queries("total", 3), "error", /total: unknown/],
	[new Arrives("less"), "failed", "what was handled last is more at .items[0]"],
	[new Receives(new Message("orderPlaced")), "failed", "the host got nothing"],
	[new Asks(placeOrder), "failed", "nothing is asked"],
	[new Answers(placeOrder), "failed", "No ask placeOrder is waiting for an answer"],
	[new Fires(new ByText("milk"), "click"), "failed", 'Nothing reacts to click at the text "milk"'],
	[
		new Inside(new ByTag("ul"), [new Shows(box)]),
		"failed",
		/^shows the one with placeholder "Add one": Nothing shown is/,
	],
	// What an act leaves wrong fails it, with nothing expected of it.
	[new Sends(new Message("fail")), "failed", "#2 send fail at ·: failed (No)"],
	[new Sends(new Message("empty"), first), "failed", "Item at .items[0] count: invalid"],
	[new Applies(first, "less"), "failed", /not-pure/],
	// What couldn't be told either way is an error, not something that doesn't hold.
	[new Holds("it reads what isn't there"), "error", /undefined/],
	[new Holds("nobody said it"), "error", 'Nothing is named "nobody said it" among the checks'],
	[new Changes("a count only grows"), "error", /is said of a step: it goes in a rule/],
	[new Act(), "error", "Act doesn't say what it does"],
];

for (const [act, outcome, why] of FAILURES)
	test(`an act that fails says why: ${act.constructor !== Act ? act : "an Act of no kind"}`, () => {
		const failing = new Story("fails", {
			start: cart,
			acts: [new Sends(new Message("more"), first), act, new Elapses(1)],
		});
		new Book("Cart", { hold: [placeOrder], stories: [failing] });
		const run = failing.run({ names });
		assert.deepEqual(
			run.results.map((result) => result.outcome),
			["ok", outcome, "skipped"],
		);
		assert.equal(run.verdict, outcome === "error" ? "error" : "broken");
		if (typeof why === "string") assert.equal(run.failure.why, why);
		else assert.match(run.failure.why, why);
		assert.throws(() => failing.check({ names }), /^Error: Cart › fails › 2\. /);
	});

test("expected with more said: an ask's args, a message's, a query's, and what arrived where", () => {
	const story = told("ordering", {
		acts: [new Sends(new Message("order")), new Asks("placeOrder", { lines: 5 })],
	});
	assert.equal(story.run().failure.why, 'it is asked with {"lines":1}');
	const heard = told("told", {
		acts: [
			new Sends(new Message("order")),
			new Answers(placeOrder, "ok", { number: "A-1" }),
			new Receives(new Message("orderPlaced", { number: "B-2" })),
		],
	});
	assert.equal(heard.run().failure.why, 'the host got it with {"number":"A-1"}');
	const other = told("other", {
		acts: [new Sends(new Message("order")), new Asks("now")],
	});
	assert.equal(other.run().failure.why, "placeOrder is asked");
	const arriving = told("arriving", {
		acts: [
			new Fires(new ByText("+"), "click"),
			new Arrives("more", first),
			new Arrives("more"),
			new Arrives("more", new Path()),
		],
	});
	assert.deepEqual(
		arriving.run().results.map((result) => result.outcome),
		["ok", "ok", "ok", "failed"],
	);
	assert.equal(String(new Arrives("more", first)), "more arrives at .items[0]");
	assert.equal(String(new Has({ count: 2 })), 'has {"count":2}');
});

test("what is wrong before any act fails the story at the start", () => {
	const badSpec = component({ name: "Bad" }).make({
		renders: { text: div({ on: { click: send("gone") } }) },
	});
	const story = new Story("bad", { start: new NamedStart("bad"), acts: [new Elapses(1)] });
	const bad = new Names({
		starts: { bad: () => badSpec.make() },
		target: () => defineViews(new TextTarget(), [badSpec]),
	});
	assert.deepEqual(story.run({ names: bad }).results.map(String), [
		"at the start: failed: error unknown-handler Bad.main > div > [on:click] > Send(gone): Bad doesn't handle gone",
		"1. 1 ms pass: skipped",
	]);
	assert.throws(
		() => story.check({ names: bad }),
		/^Error: bad › at the start: failed: error unknown-handler/,
	);
});

test("a rule holds over the run: always, never, and of each step", () => {
	const less = new Sends(new Message("less"), first);
	const more = new Sends(new Message("more"), first);
	const positive = new Always(new Holds("no count is below zero"));
	const story = told("below zero", { acts: [less, less, more], rules: [positive] });
	const run = story.run();
	assert.deepEqual(run.results.map(String), [
		"1. sends less at .items[0]: ok",
		"2. sends less at .items[0]: failed: Item at .items[0] count: invalid",
		"3. sends more at .items[0]: skipped",
	]);
	// A rule of the book holds over each of its stories.
	const grows = new Always(new Changes("a count only grows"));
	const shrinking = told("shrinking", { acts: [more, less] }, { rules: [grows] });
	const shrunk = shrinking.run();
	assert.equal(shrunk.failure.number, 2);
	assert.equal(shrunk.failure.why, "always each step: a count only grows: it doesn't hold");
	assert.equal(shrunk.failure.rule, String(grows));
	const never = told("never", { acts: [more], rules: [new Never(new Has({ count: 2 }, first))] });
	assert.equal(never.run().failure.why, 'never has {"count":2} at .items[0]: it does');
	// What a rule's claim needs and the run has not says nothing.
	const shown = told("shown", {
		acts: [more],
		rules: [new Always(new Shows(new ByText("nothing")))],
	});
	assert.equal(shown.run({ environment: new Memory() }).ok, true);
	assert.equal(shown.run().failure.at, "start");
});

test("a story that expects a rule to be broken is ok only when it is", () => {
	const never = new Never(new Has({ count: 3 }, first));
	const more = new Sends(new Message("more"), first);
	const breaking = told("breaks it", { acts: [more, more], expect: never });
	assert.equal(breaking.run().ok, true);
	assert.equal(breaking.run().verdict, "ok");
	const keeping = told("keeps it", { acts: [more], expect: never });
	assert.equal(keeping.run().ok, false);
	assert.equal(keeping.run().verdict, "broken");
	assert.throws(() => keeping.check(), /nothing broke the rule it expects: never has/);
	// Something else failing isn't what it expects.
	const other = told("fails first", {
		acts: [new Sends(new Message("fail")), more, more],
		expect: never,
	});
	assert.equal(other.run().ok, false);
});

test("one thing leads to another: in steps, in time, and by the end", () => {
	const ordered = new Shows(new ByText(/^ordered/));
	const asked = new Asks(placeOrder);
	const order = new Sends(new Message("order"));
	const more = new Sends(new Message("more"), first);
	const answer = new Answers(placeOrder, "ok", { number: "A-1" });
	const inSteps = (steps, acts) =>
		told("steps", { acts, rules: [new LeadsTo(asked, ordered, { steps })] }).run();
	assert.equal(inSteps(2, [order, more, answer]).ok, true);
	const slow = inSteps(2, [order, more, more, answer]);
	assert.equal(slow.failure.number, 3);
	assert.match(slow.failure.why, /leads to .* within 2 steps: 2 steps later it hasn't$/);
	// A step that changes nothing isn't counted.
	const idle = new Sends(new Message("nobody handles this"));
	assert.equal(inSteps(1, [order, idle, idle, answer]).failure?.number ?? null, null);
	const inTime = told("time", {
		acts: [order, new Elapses(100), new Elapses(300)],
		rules: [new LeadsTo(asked, ordered, { ms: 300 })],
	}).run();
	assert.equal(inTime.failure.number, 3);
	assert.match(inTime.failure.why, /within 300 ms: 400 ms later it hasn't$/);
	// With no time said, it is judged at the end, once what waits for time has run.
	const status = (text) => new Has({ status: text });
	const lateOne = told("late", {
		acts: [order],
		rules: [new LeadsTo(status("ordering"), status("late"))],
	}).run();
	assert.equal(lateOne.ok, true);
	const never = told("never", {
		acts: [order, new Elapses(500)],
		rules: [new LeadsTo(status("late"), status("ordered"))],
	}).run();
	assert.equal(never.failure.at, "end");
	assert.match(String(never.failure), /^at the end: failed: .* leads to .*: it never did$/);
});

test("one thing only after another, nothing left unhandled, and nothing left waiting", () => {
	const order = new Sends(new Message("order"));
	const answer = new Answers(placeOrder, "ok", { number: "A-1" });
	const ordered = new Shows(new ByText(/^ordered/));
	const rule = new OnlyAfter(ordered, new Asks(placeOrder));
	assert.equal(told("after", { acts: [order, answer], rules: [rule] }).run().ok, true);
	const before = told("before", {
		acts: [order, answer],
		rules: [new OnlyAfter(new Asks(placeOrder), ordered)],
	});
	assert.match(before.run().failure.why, /only after .*: nothing came before it$/);
	const unhandled = told("unhandled", {
		acts: [new Sends(new Message("gone"))],
		rules: [new Handled()],
	});
	assert.match(unhandled.run().failure.why, /^nothing is left unhandled: .*gone.*unhandled/);
	const waiting = told("waiting", { acts: [order], rules: [new EndsClean()] });
	assert.equal(
		waiting.run().failure.why,
		"it ends with nothing waiting: the ask placeOrder, 1 waiting for time still waits",
	);
	assert.equal(told("clean", { acts: [order, answer], rules: [new EndsClean()] }).run().ok, true);
});

test("the same done to another leaves both the same", () => {
	const more = new Sends(new Message("more"), first);
	// Done twice from the same start: the same.
	assert.equal(told("twice", { acts: [more, more], rules: [new Agrees()] }).run().ok, true);
	// Another start, compared by what a view says of each.
	const other = new NamedStart("cart", { titles: ["milk"] });
	assert.equal(
		told("same titles", { acts: [more], rules: [new Agrees(other, "titles")] }).run().ok,
		true,
	);
	const differs = told("other titles", {
		acts: [more],
		rules: [new Agrees(new NamedStart("cart", { titles: ["tea"] }), "titles")],
	}).run();
	assert.equal(differs.failure.at, "start");
	assert.equal(
		differs.failure.why,
		'agrees with the start "cart" by titles: here it is ["milk"], there ["tea"]',
	);
	// A handler that reads the world itself gives another root each time.
	const diceSpec = component({ name: "Dice", model: Schema.Struct({ value: Schema.Number }) }).make(
		{
			on: {
				roll: (draft) => {
					draft.value = Math.random();
				},
				seeded: (draft, _args, context) => {
					draft.value = context.random();
				},
			},
		},
	);
	const dice = new Names({ starts: { dice: () => diceSpec.make() } });
	const rolling = (name) =>
		new Story(name, {
			start: new NamedStart("dice"),
			acts: [new Sends(new Message(name))],
			rules: [new Agrees()],
		}).run({ names: dice });
	assert.equal(rolling("seeded").ok, true);
	assert.match(rolling("roll").failure.why, /^agrees with itself, done again: here it is/);
	assert.equal(
		String(new CanAlways(new Holds("it is empty"))),
		"can always get to: holds: it is empty",
	);
});

test("everything a story is made of is a kind: it goes to plain data and back", () => {
	const vocabulary = new Vocabulary(STORY_KINDS);
	const ruled = new Book("Cart", {
		hold: [placeOrder],
		stories: [
			new Story("an order", {
				start: cart,
				acts: ordering.acts,
				expect: new Never(new Asks("now")),
			}),
			new Story("made", {
				start: new Makes("Cart", { status: "new" }),
				acts: [new Queries("total", 3, { path: first, args: [1] })],
			}),
		],
		rules: [
			new Always(new Holds("no count is below zero")),
			new LeadsTo(new Asks(placeOrder), new Shows(new ByText(/^ordered/)), { steps: 3 }),
			new OnlyAfter(new Arrives("more", first), new Arrives("add")),
			new CanAlways(new Holds("it is empty")),
			new Agrees(new NamedStart("cart"), "titles"),
			new Handled(),
			new EndsClean(),
		],
		bounds: new Has({ status: "" }),
		cover: "messages",
	});
	const said = vocabulary.said(ruled);
	assert.deepEqual(said, JSON.parse(JSON.stringify(said)));
	assert.equal(said.$, "Book");
	assert.deepEqual(said.stories[0].acts[0], {
		$: "Fires",
		locator: { $: "ByPlaceholder", name: "placeholder", value: "Add one" },
		type: "keydown",
		event: { key: "Enter", value: "eggs" },
	});
	assert.deepEqual(said.stories[0].acts[11].locator, {
		$: "ByText",
		text: { $: "RegExp", source: "^ordered", flags: "" },
	});
	const back = vocabulary.read(said);
	assert.ok(back instanceof Book);
	assert.deepEqual(vocabulary.said(back), said);
	assert.equal(back.stories[0].book, back);
	// What was read runs as what was written did, once it is given the names.
	assert.equal(back.named(names).stories[0].acts.length, ordering.acts.length);
	const again = new Book(
		"Cart",
		{ hold: back.hold, stories: [vocabulary.read(vocabulary.said(ordering))] },
		names,
	);
	assert.equal(again.stories[0].run().ok, true);
	// A run is data too: what a page shows of it, and what is kept.
	const run = vocabulary.read(JSON.parse(JSON.stringify(vocabulary.said(late.run()))));
	assert.ok(run instanceof Run);
	assert.equal(run.ok, true);
	assert.deepEqual(run.results.map(String), late.run().results.map(String));
	// And each is a component, which gives the same data back.
	assert.deepEqual(vocabulary.said(vocabulary.fromComponent(vocabulary.toComponent(ruled))), said);
});

// A component that asks, and is done once its ask's time has passed.
const slow = new Ask("slow");
const waiterSpec = component({
	name: "Waiter",
	model: Schema.Struct({ busy: Schema.Boolean, done: Schema.Boolean, found: Schema.Any }),
}).make({
	on: {
		go: (draft, { timeout }, context) => {
			draft.busy = true;
			context.ask(slow, {}, { timeout });
		},
	},
	answers: {
		slow: {
			ok: (draft, value) => {
				draft.found = { value };
			},
			timeout: (draft) => {
				draft.done = true;
			},
		},
	},
});
const waits = (rules, acts, timeout = 5000) =>
	new Story("waits", {
		start: new NamedStart("waiter"),
		acts: [new Sends(new Message("go", { timeout })), ...acts],
		rules,
		names: new Names({
			starts: { waiter: () => waiterSpec.make({ busy: false, done: false, found: null }) },
		}),
	});
const held = (story) => new Book("held", { stories: [story], hold: [slow] }).stories[0].run();
const inTime = (ms) => new LeadsTo(new Has({ busy: true }), new Has({ done: true }), { ms });

test("what comes after its time is late, however far time is let pass at once", () => {
	const late = held(waits([inTime(100)], [new Elapses(5000)]));
	assert.match(late.failure.why, /within 100 ms: it did only 5000 ms later$/);
	assert.equal(held(waits([inTime(100)], [new Elapses(5000)], 100)).ok, true);
	assert.equal(held(waits([inTime(100)], [new Elapses(5000)], 60)).ok, true);
	assert.equal(held(waits([inTime(100)], [], 60)).ok, true);
});

test("what a rule lets pass at the end changes nothing for the others", () => {
	const leads = new LeadsTo(new Has({ busy: true }), new Has({ done: true }));
	for (const rules of [
		[new EndsClean(), leads],
		[leads, new EndsClean()],
	])
		assert.match(held(waits(rules, [])).failure.why, /still waits$/);
	// One waiting for longer than another lets pass is judged by its own time.
	assert.equal(held(waits([leads, inTime(6000)], [])).ok, true);
});

test("an answer of null is null", () => {
	const run = held(waits([], [new Answers(slow, "ok", null)]));
	assert.deepEqual(run.driver.root.found, { value: null });
});
