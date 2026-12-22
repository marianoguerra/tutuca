import assert from "node:assert/strict";
import { test } from "node:test";
import { Ask } from "../src/ask.js";
import { ComponentScope } from "../src/component.js";
import { Issue } from "../src/extra/checks.js";
import { DrivenHost, Driver, HeldAskTask } from "../src/extra/driver.js";
import { Tree } from "../src/extra/environment.js";
import { Transition } from "../src/extra/host.js";
import { LintIssue } from "../src/extra/lint.js";
import { Seeded } from "../src/extra/seeded.js";
import { TextTarget } from "../src/extra/to-html.js";
import { Message } from "../src/message.js";
import { FieldStep, IndexStep, Path } from "../src/path.js";
import { component, defineViews } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { html } from "../src/porcelain/tags.js";
import { eventKey, eventValue, field, on, renderEach, send } from "../src/porcelain/view.js";
import { ByPlaceholder, ByRole, ByTag, ByText, Within } from "../src/util/find.js";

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
		remove: (_draft, _args, context) => context.notify(new Message("removeItem")),
	},
	renders: {
		text: li(
			span(field("title")),
			span({ class: "count" }, field("count")),
			button({ on: { click: send("more") } }, "+"),
			button({ on: { click: send("less") } }, "-"),
			button({ on: { click: send("remove") } }, "Remove"),
		),
	},
});

const cartSpec = component({
	name: "Cart",
	model: Schema.Struct({
		items: Schema.Array(Schema.Component(itemSpec)),
		status: Schema.String,
		stamp: Schema.Number,
	}),
}).make({
	queries: {
		get total() {
			return this.items.reduce((sum, item) => sum + item.count, 0);
		},
	},
	on: {
		add: (draft, { title }, context) => {
			draft.items.push(itemSpec.make({ title, count: 1 }));
			draft.stamp = context.now();
		},
		typed: (draft, { text }) => {
			draft.status = `typing ${text}`;
		},
		removeItem: (draft, _args, context) => {
			draft.items.splice(context.sourceStep.index, 1);
			context.stopNotification();
		},
		order: (draft, _args, context) => {
			draft.status = "ordering";
			context.ask(placeOrder, { total: draft.items.length }, { timeout: 500 });
		},
		meddle: (draft) => {
			draft.items[0].count = 9;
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
			error: (draft, error) => {
				draft.status = `failed: ${error.message}`;
			},
			timeout: (draft) => {
				draft.status = "late";
			},
			unhandled: (draft, name) => {
				draft.status = `nobody answers ${name}`;
			},
		},
	},
	renders: {
		text: div(
			{ on: { click: send("typed", { text: "around" }) } },
			input({
				placeholder: "Add one",
				on: {
					input: send("typed", { text: eventValue() }),
					keydown: on(send("add", { title: eventValue() }), { key: "Enter" }),
				},
			}),
			ul(renderEach("items")),
			p({ class: "status" }, field("status")),
			p({ class: "total" }, "Total: ", field("total")),
			button({ on: { click: send("order") } }, "Order"),
			span({ class: "key", on: { keydown: send("typed", { text: eventKey() }) } }, "keys"),
		),
	},
});

const makeCart = () => {
	const scope = new ComponentScope("shop");
	scope.registerComponent(itemSpec);
	scope.registerComponent(cartSpec);
	return scope.make(cartSpec, { items: [itemSpec.make({ title: "milk", count: 2 })] });
};
const makeTarget = () => defineViews(new TextTarget(), [itemSpec, cartSpec]);
const drive = (options = {}) =>
	new Driver(makeCart(), { environment: new Tree(makeTarget), ...options });

test("with no target: messages are sent and run, pure ones applied, queries read", () => {
	const driver = new Driver(makeCart());
	const first = new Path([new IndexStep("items", 0)]);
	driver.send(new Message("add", { title: "eggs" }));
	driver.send(new Message("more"), first);
	driver.apply(first, "more");
	assert.deepEqual(
		driver.root.items.map((item) => [item.title, item.count]),
		[
			["milk", 4],
			["eggs", 1],
		],
	);
	assert.equal(driver.query(new Path(), "total"), 5);
	assert.deepEqual(driver.problems, []);
	assert.deepEqual(driver.lint, []);
	assert.throws(() => driver.tree, /no target/);
	assert.ok(driver.host instanceof DrivenHost);
});

test("nothing is read from the world: the clock, ids and chance are the seeded ones", () => {
	const driver = drive({ seeded: new Seeded({ start: 1000 }) });
	driver.send(new Message("add", { title: "eggs" }));
	assert.equal(driver.root.stamp, 1000);
	driver.elapse(250);
	driver.send(new Message("add", { title: "tea" }));
	assert.equal(driver.root.stamp, 1250);
	assert.equal(driver.seeded.now(), 1250);
});

test("with a target: the root is shown after each change, and an event is fired through the tree", () => {
	const driver = drive();
	assert.equal(new ByText("Total: 2").all(driver.tree).length, 1);
	const milk = new ByTag("li");
	const message = driver.fire(new Within(milk, new ByRole("button", { name: "+" })), "click");
	assert.deepEqual(message, new Message("more"));
	assert.equal(driver.root.items[0].count, 3);
	assert.equal(new ByText("Total: 3").all(driver.tree).length, 1);
	assert.equal(driver.target.text.includes('<span class="count">3</span>'), true);
	// Already found, it is fired where it was found.
	driver.fire(new Within(milk, new ByRole("button", { name: "-" })).one(driver.tree), "click");
	assert.equal(driver.root.items[0].count, 2);
	assert.deepEqual(driver.problems, []);
});

test("fire: what the event carries, the reactions that take it, and who reacts", () => {
	const driver = drive();
	const box = new ByPlaceholder("Add one");
	driver.fire(box, "input", { value: "eg" });
	assert.equal(driver.root.status, "typing eg");
	// A reaction for one key takes only that key.
	assert.throws(() => driver.fire(box, "keydown", { key: "a", value: "eggs" }), {
		message: 'Nothing reacts to keydown at the one with placeholder "Add one"',
	});
	driver.fire(box, "keydown", { key: "Enter", value: "eggs" });
	assert.deepEqual(
		driver.root.items.map((item) => item.title),
		["milk", "eggs"],
	);
	driver.fire(new ByText("keys"), "keydown", { key: "x" });
	assert.equal(driver.root.status, "typing x");
	// Nothing reacts there: the nearest around it that does, as on a page.
	driver.fire(new ByText("Total: 3"), "click");
	assert.equal(driver.root.status, "typing around");
	assert.throws(() => driver.fire(new ByText("keys"), "dblclick"), /Nothing reacts to dblclick/);
	assert.throws(() => driver.fire(new ByRole("button", { name: "+" }), "click"), /2 things shown/);
});

test("an event is delivered where it happened: a notification goes up from there", () => {
	const driver = drive();
	driver.send(new Message("add", { title: "eggs" }));
	const eggs = new Within(new ByTag("ul"), new ByTag("li")).all(driver.tree)[1];
	driver.fire(
		new Within(new ByTag("li"), new ByRole("button", { name: "Remove" })).all(driver.tree)[1],
		"click",
	);
	assert.equal(eggs.location.length > 0, true);
	assert.deepEqual(
		driver.root.items.map((item) => item.title),
		["milk"],
	);
	// It was stopped by the cart: the host got nothing.
	assert.deepEqual(driver.received, []);
});

test("an ask the driver holds waits until the test answers it", () => {
	const received = [];
	const driver = drive({ hold: [placeOrder], on: { orderPlaced: (args) => received.push(args) } });
	driver.fire(new ByRole("button", { name: "Order" }), "click");
	assert.equal(driver.root.status, "ordering");
	assert.deepEqual(driver.asked, [{ ask: "placeOrder", args: { total: 1 }, path: new Path() }]);
	driver.answer(placeOrder, "ok", { number: "A-1" });
	assert.equal(driver.root.status, "ordered A-1");
	assert.deepEqual(driver.asked, []);
	// What the root notified reached the host.
	assert.deepEqual(driver.received, [new Message("orderPlaced", { number: "A-1" })]);
	assert.deepEqual(received, [{ number: "A-1" }]);
	driver.send(new Message("order"));
	driver.answer("placeOrder", "error", new Error("Out of stock"));
	assert.equal(driver.root.status, "failed: Out of stock");
	assert.throws(() => driver.answer(placeOrder), /No ask placeOrder is waiting/);
	// Unhandled says the ask's name, as it does when nobody answers.
	driver.send(new Message("order"));
	driver.answer(placeOrder, "unhandled");
	assert.equal(driver.root.status, "nobody answers placeOrder");
	assert.ok(driver.host.held.length === 3);
	assert.deepEqual(driver.problems, []);
});

test("time passes when the driver says: an ask's time limit, the earliest first", () => {
	const driver = drive({ hold: [placeOrder] });
	driver.send(new Message("order"));
	driver.elapse(499);
	assert.equal(driver.root.status, "ordering");
	const order = [];
	driver.wait(10, () => order.push("later"));
	driver.wait(1, () => order.push("sooner"));
	const cancel = driver.wait(5, () => order.push("never"));
	cancel();
	driver.elapse(20);
	assert.equal(driver.root.status, "late");
	assert.deepEqual(order, ["sooner", "later"]);
	assert.deepEqual(driver.asked, []);
});

test("time passes when the driver says: each waits from when what scheduled it ran", () => {
	const driver = drive({ hold: [placeOrder] });
	const seen = [];
	driver.wait(100, () => {
		seen.push(["first", driver.seeded.now()]);
		driver.wait(50, () => seen.push(["follow-up", driver.seeded.now()]));
	});
	driver.elapse(1000);
	assert.deepEqual(seen, [
		["first", 100],
		["follow-up", 150],
	]);
	assert.equal(driver.seeded.now(), 1000);
	assert.deepEqual(driver.timers, []);
});

test("an ask it doesn't hold goes to whoever answers", () => {
	const root = makeCart();
	root[Object.getOwnPropertySymbols(root)[0]].scope.registerAskHandler(placeOrder, () => ({
		number: "B-2",
	}));
	const driver = new Driver(root);
	driver.send(new Message("order"));
	assert.equal(driver.root.status, "ordered B-2");
	assert.deepEqual(driver.asked, []);
});

test("problems: a task that failed, what the checks found, and lint's errors", () => {
	const driver = drive();
	driver.send(new Message("fail"));
	driver.send(new Message("less"), new Path([new IndexStep("items", 0)]));
	driver.send(new Message("less"), new Path([new IndexStep("items", 0)]));
	driver.send(new Message("less"), new Path([new IndexStep("items", 0)]));
	driver.send(new Message("meddle"));
	assert.deepEqual(driver.problems.map(String), [
		"#1 send fail at ·: failed (No)",
		"Item at .items[0] count: invalid",
		"Item at .items[0] count: foreign-write",
	]);
	assert.ok(driver.problems[0] instanceof Transition);
	assert.ok(driver.problems[1] instanceof Issue);
	assert.deepEqual(driver.problems.slice(2).map(String), [
		"Item at .items[0] count: foreign-write",
	]);
	assert.equal(driver.records.length > driver.problems.length, true);

	const badSpec = component({ name: "Bad", model: Schema.Struct({ kind: Schema.String }) }).make({
		renders: { text: div({ class: field("kind"), on: { click: send("gone") } }) },
	});
	const linted = new Driver(badSpec.make(), {
		environment: new Tree(() => defineViews(new TextTarget(), [badSpec])),
	});
	assert.equal(linted.lint.length, 2);
	assert.deepEqual(linted.problems.map(String), [
		"error unknown-handler Bad.main > div > [on:click] > Send(gone): Bad doesn't handle gone",
	]);
	assert.ok(linted.problems[0] instanceof LintIssue);
});

test("what happens on the target itself is driven the same, and a stopped driver does nothing", () => {
	const driver = drive();
	driver.target.emit(new Path([new FieldStep("items")]), new Message("add", { title: "tea" }));
	assert.equal(driver.root.items.length, 2);
	assert.equal(new ByText("Total: 3").all(driver.tree).length, 1);
	driver.stop();
	driver.send(new Message("add", { title: "more" }));
	assert.equal(driver.root.items.length, 2);
	assert.equal(HeldAskTask.name, "HeldAskTask");
});

test("a disabled control takes no event, and what an event doesn't say is null", () => {
	const spec = component({
		name: "Pad",
		model: Schema.Struct({ off: Schema.Boolean, at: Schema.NullOr(Schema.String) }),
	}).make({
		on: {
			press: (draft, { at }) => {
				draft.at = at === null ? "nowhere" : "somewhere";
			},
		},
		renders: {
			text: button(
				{ disabled: field("off"), on: { click: send("press", { at: eventValue() }) } },
				span("go"),
			),
		},
	});
	const driven = (off) =>
		new Driver(spec.make({ off, at: null }), {
			environment: new Tree(() => {
				const target = new TextTarget();
				defineViews(target, [spec]);
				return target;
			}),
		});
	const on = driven(false);
	on.fire(new ByText("go"), "click");
	assert.equal(on.root.at, "nowhere");
	assert.throws(() => driven(true).fire(new ByText("go"), "click"), /<button> is disabled/);
});

test("ids given are the same ids as a map's keys: two ways to one state say the same", () => {
	const spec = component({
		name: "Keyed",
		model: Schema.Struct({ held: Schema.Record(Schema.String, Schema.Number) }),
	}).make({
		on: {
			add: (draft, _args, context) => {
				draft.held[context.uuid()] = 1;
			},
			waste: (_draft, _args, context) => {
				context.uuid();
			},
		},
	});
	const after = (...names) => {
		const driver = new Driver(spec.make({ held: {} }));
		for (const name of names) driver.send(new Message(name));
		return driver.signature();
	};
	assert.equal(after("add"), after("waste", "add"));
	assert.notEqual(after("add"), after("add", "add"));
});

test("onTime calls after each thing that waited, at when it was due; stop lets the target go", () => {
	const driver = new Driver(itemSpec.make({ title: "a", count: 1 }), {
		environment: new Tree(() => {
			const target = new TextTarget();
			defineViews(target, [itemSpec]);
			return target;
		}),
	});
	const at = [];
	driver.wait(10, () => {});
	driver.wait(30, () => {});
	const forget = driver.onTime(() => at.push(driver.seeded.now()));
	driver.elapse(20);
	assert.deepEqual(at, [10]);
	forget();
	driver.elapse(20);
	assert.deepEqual(at, [10]);
	driver.stop();
	assert.equal(driver.target.onMessage, null);
});
