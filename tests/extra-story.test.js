import assert from "node:assert/strict";
import { test } from "node:test";
import { Ask } from "../src/ask.js";
import { Driver } from "../src/extra/driver.js";
import {
	Act,
	ActResult,
	Answers,
	Applies,
	Asks,
	Book,
	Elapses,
	Fires,
	Holds,
	Inside,
	Receives,
	Sends,
	Shows,
	ShowsNo,
	Story,
	StoryRun,
} from "../src/extra/story.js";
import { TextTarget } from "../src/extra/to-html.js";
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

const ordering = new Story("an order is placed and the host is told", {
	make: makeCart,
	acts: [
		new Fires(box, "keydown", { key: "Enter", value: "eggs" }),
		new Shows(new ByTag("li"), { count: 2 }),
		new Inside(new ByTag("ul"), [new Shows(new ByText("milk")), new ShowsNo(new ByText("tea"))]),
		new Sends(new Message("more"), first),
		new Applies(first, "more"),
		new Holds("the first has three", (root) => root.items[0].count === 3),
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
	make: makeCart,
	acts: [new Sends(new Message("order")), new Elapses(500), new Shows(new ByText("late"))],
});
const book = new Book("Cart", {
	target: makeTarget,
	hold: [placeOrder],
	stories: [ordering, late],
});

test("a story is run act by act, on a driver of what it makes", () => {
	const run = ordering.run();
	assert.ok(run instanceof StoryRun);
	assert.ok(run.driver instanceof Driver);
	assert.equal(run.ok, true);
	assert.equal(run.failure, null);
	assert.equal(run.results.length, ordering.acts.length);
	assert.ok(run.results[0] instanceof ActResult);
	assert.equal(run.driver.root.status, "ordered A-1");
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
			"  11. answers placeOrder: ok: ok",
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
	assert.equal(new Story("alone", { make: makeCart }).fullTitle, "alone");
	assert.throws(() => new Story("nothing"), /a story says what it makes/);
});

test("a run may give other values, and another target", () => {
	const run = ordering.run({ values: { titles: ["tea", "rice"] } });
	assert.equal(run.failure.number, 2);
	assert.equal(run.failure.why, "3 are shown, not 2");
	// With no target nothing is shown: an act that looks fails, one that doesn't runs.
	const blind = new Story("blind", {
		make: makeCart,
		acts: [new Sends(new Message("more"), first), new Shows(new ByTag("li"))],
	});
	assert.deepEqual(blind.run().results.map(String), [
		"1. sends more at .items[0]: ok",
		"2. shows <li>: failed: This driver has no target: nothing is shown",
	]);
	assert.equal(blind.run({ target: makeTarget }).ok, true);
});

// Each: an act that isn't as expected, and why it says it isn't.
const FAILURES = [
	[new Shows(new ByText("tea")), 'Nothing shown is the text "tea"'],
	[new Shows(new ByTag("li"), { text: "eggs" }), 'it shows "milk2+-", not "eggs"'],
	[new Shows(box, { value: "x" }), 'its value is "", not "x"'],
	[new Shows(new ByTag("li"), { attrs: { class: "done" } }), 'its class is null, not "done"'],
	[new ShowsNo(new ByText("milk")), "1 shown"],
	[new Holds("it is empty", (root) => root.items.length === 0), "it doesn't hold"],
	[new Holds("it reads what isn't there", (root) => root.gone.length === 0), /undefined/],
	[new Receives(new Message("orderPlaced")), "the host got nothing"],
	[new Asks(placeOrder), "nothing is asked"],
	[new Answers(placeOrder), "No ask placeOrder is waiting for an answer"],
	[new Fires(new ByText("milk"), "click"), 'Nothing reacts to click at the text "milk"'],
	[
		new Inside(new ByTag("ul"), [new Shows(box)]),
		/^shows the one with placeholder "Add one": Nothing shown is/,
	],
	// What an act leaves wrong fails it, with nothing expected of it.
	[new Sends(new Message("fail")), "#2 send fail at ·: failed (No)"],
	[new Sends(new Message("empty"), first), "Item at .items[0] count: invalid"],
	[new Applies(first, "less"), /not-pure/],
	[new Act(), "Act doesn't say what it does"],
];

for (const [act, why] of FAILURES)
	test(`an act that fails says why: ${act instanceof Act && act.constructor !== Act ? act : "an Act of no kind"}`, () => {
		const failing = new Story("fails", {
			make: makeCart,
			target: makeTarget,
			hold: [placeOrder],
			acts: [new Sends(new Message("more"), first), act, new Elapses(1)],
		});
		const run = failing.run();
		assert.deepEqual(
			run.results.map((result) => result.outcome),
			["ok", "failed", "skipped"],
		);
		if (typeof why === "string") assert.equal(run.failure.why, why);
		else assert.match(run.failure.why, why);
		assert.throws(() => failing.check(), /^Error: fails › 2\. /);
	});

test("expected with more said: an ask's args, a message's, and what a wrong one got", () => {
	const story = new Story("ordering", {
		make: makeCart,
		target: makeTarget,
		hold: [placeOrder],
		acts: [new Sends(new Message("order")), new Asks("placeOrder", { lines: 5 })],
	});
	assert.equal(story.run().failure.why, 'it is asked with {"lines":1}');
	const told = new Story("told", {
		make: makeCart,
		hold: [placeOrder],
		acts: [
			new Sends(new Message("order")),
			new Answers(placeOrder, "ok", { number: "A-1" }),
			new Receives(new Message("orderPlaced", { number: "B-2" })),
		],
	});
	assert.equal(told.run().failure.why, 'the host got it with {"number":"A-1"}');
	const other = new Story("other", {
		make: makeCart,
		hold: [placeOrder],
		acts: [
			new Sends(new Message("order")),
			new Asks("now"),
			new Answers(placeOrder, "ok", { number: "A-1" }),
			new Receives(new Message("saved")),
		],
	});
	assert.equal(other.run().failure.why, "placeOrder is asked");
});

test("what is wrong before any act fails the story at the start", () => {
	const badSpec = component({ name: "Bad" }).make({
		renders: { text: div({ on: { click: send("gone") } }) },
	});
	const story = new Story("bad", {
		make: () => badSpec.make(),
		target: () => defineViews(new TextTarget(), [badSpec]),
		acts: [new Elapses(1)],
	});
	assert.deepEqual(story.run().results.map(String), [
		"at the start: failed: error unknown-handler Bad.main > div > [on:click] > Send(gone): Bad doesn't handle gone",
		"1. 1 ms pass: skipped",
	]);
	assert.throws(() => story.check(), /^Error: bad › at the start: failed: error unknown-handler/);
});
