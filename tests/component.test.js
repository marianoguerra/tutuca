import assert from "node:assert/strict";
import { test } from "node:test";
import { AnswerHandler, Ask } from "../src/ask.js";
import {
	AnyComponentType,
	ComponentScope,
	ComponentSpec,
	ComponentType,
	canQuery,
	isComponent,
	query,
} from "../src/component.js";
import { StructType } from "../src/extra/schema.js";
import { MessageHandler } from "../src/handler.js";
import { Loop } from "../src/loop.js";
import { FieldStep, Path } from "../src/path.js";
import { infoOf, RecordSpec, update } from "../src/record.js";
import { ArrayType, NumberType, StringType } from "../src/schema.js";

// The specs of these tests are `component`'s own, their handlers written short: each function
// is wrapped in a `MessageHandler`, as whoever writes one out would.
const toHandlers = (handlers) =>
	Object.fromEntries(
		Object.entries(handlers).map(([name, handler]) => [
			name,
			typeof handler === "function" ? new MessageHandler(handler) : handler,
		]),
	);
const coreSpec = (name, { on = {}, answers = [], ...sections } = {}) =>
	new ComponentSpec(name, {
		...sections,
		on: toHandlers(on),
		answers: answers.map(({ ask, handlers }) => new AnswerHandler(ask, toHandlers(handlers))),
	});

const counterSpec = coreSpec("Counter", {
	fields: { count: new NumberType() },
	methods: {
		get isZero() {
			return this.count === 0;
		},
	},
	on: {
		inc: (draft) => {
			draft.count += 1;
		},
		add: new MessageHandler((draft, args) => {
			draft.count += args.amount;
		}),
	},
});

test("a component spec is a record spec with handlers", () => {
	assert.ok(counterSpec instanceof RecordSpec);
	const counter = counterSpec.make({ count: 2 });
	assert.equal(counter.count, 2);
	assert.equal(counter.isZero, false);
	assert.deepEqual(Object.keys(counter), ["count"]);
});

test("handlerFor finds a handler by the message's name", () => {
	assert.ok(counterSpec.handlerFor("inc") instanceof MessageHandler);
	assert.equal(counterSpec.handlerFor("nope"), null);
	assert.equal(counterSpec.handlerFor("toString"), null);
});

test("a function given as a handler is wrapped in a MessageHandler", () => {
	assert.ok(counterSpec.handlerFor("inc") instanceof MessageHandler);
	assert.ok(counterSpec.handlerFor("add") instanceof MessageHandler);
});

test("a handler handles a message by changing a draft of the component", () => {
	const counter = counterSpec.make({ count: 2 });
	const after = counterSpec.handlerFor("add").handle(counter, new Path(), { amount: 5 }, null);
	assert.equal(after.count, 7);
	assert.equal(counter.count, 2);
	assert.equal(infoOf(after), infoOf(counter));
});

test("a handler changes or replaces: what it changes is kept, what it returns takes the place", () => {
	const doneSpec = coreSpec("Done", { fields: { final: new NumberType() } });
	const spec = coreSpec("Running", {
		fields: { count: new NumberType() },
		on: {
			// Changes, as an update does.
			inc(draft) {
				draft.count += 1;
			},
			// Returns what takes its place, as a swap does.
			finish: (draft) => doneSpec.make({ final: draft.count }),
			// Both: the change is of what is replaced, so only what is returned is left.
			both(draft) {
				draft.count += 100;
				return doneSpec.make({ final: draft.count });
			},
			nothing() {},
			itself: (draft) => draft,
			// What is returned is a component: anything else was never meant to take its place.
			broken: () => 42,
			slip: (draft) => draft.count++,
			// The context is the one it is handed.
			tell(_draft, _args, context) {
				context.told = true;
			},
		},
	});
	const holderSpec = coreSpec("Holder", {
		fields: { held: new AnyComponentType(), other: new ComponentType(spec) },
	});
	const running = spec.make({ count: 3 });
	const holder = holderSpec.make({ held: running });
	const atHeld = new Path([new FieldStep("held")]);
	const handle = (name, root, path, context = null) =>
		spec.handlerFor(name).handle(root, path, {}, context);

	assert.equal(handle("inc", running, new Path()).count, 4);
	assert.equal(handle("inc", holder, atHeld).held.count, 4);
	assert.equal(handle("inc", holder, atHeld).other, holder.other);
	assert.equal(running.count, 3);

	// At the root, and deeper.
	const done = handle("finish", running, new Path());
	assert.equal(infoOf(done).isOf(doneSpec), true);
	assert.equal(done.final, 3);
	const held = handle("finish", holder, atHeld);
	assert.equal(infoOf(held.held).isOf(doneSpec), true);
	assert.ok(infoOf(held).sameAs(infoOf(holder)));
	assert.ok(Object.isFrozen(held.held));

	assert.equal(handle("both", running, new Path()).final, 103);
	assert.equal(handle("both", holder, atHeld).held.final, 103);

	// Nothing, or the draft itself: the very same root.
	assert.equal(handle("nothing", running, new Path()), running);
	assert.equal(handle("nothing", holder, atHeld), holder);
	assert.equal(handle("itself", running, new Path()), running);
	assert.equal(handle("itself", holder, atHeld), holder);

	const notAComponent = /A handler returns the component that takes this one's place, or nothing/;
	assert.throws(() => handle("broken", running, new Path()), notAComponent);
	assert.throws(() => handle("broken", holder, atHeld), notAComponent);
	// An arrow with no braces returns what its expression gives: nothing is changed.
	assert.throws(() => handle("slip", holder, atHeld), notAComponent);
	assert.equal(holder.held.count, 3);

	const context = { told: false };
	assert.equal(handle("tell", holder, atHeld, context), holder);
	assert.equal(context.told, true);
});

test("what a handler returns can be part of what it was handed", () => {
	const leafSpec = coreSpec("Leaf", { fields: { n: new NumberType() } });
	const pickerSpec = coreSpec("Picker", {
		fields: { options: new ArrayType(new ComponentType(leafSpec)) },
		on: {
			pick: (draft, args) => draft.options[args.index],
			bump(draft, args) {
				draft.options[args.index].n += 1;
				return draft.options[args.index];
			},
		},
	});
	const picker = pickerSpec.make({ options: [leafSpec.make({ n: 1 }), leafSpec.make({ n: 2 })] });
	const picked = pickerSpec.handlerFor("pick").handle(picker, new Path(), { index: 1 }, null);
	assert.equal(picked, picker.options[1]);
	const bumped = pickerSpec.handlerFor("bump").handle(picker, new Path(), { index: 1 }, null);
	assert.equal(bumped.n, 3);
	assert.ok(Object.isFrozen(bumped));
	assert.equal(picker.options[1].n, 2);
});

test("isComponent tells components from records and from data", () => {
	const pointSpec = new RecordSpec("Point", { x: new NumberType() });
	assert.equal(isComponent(counterSpec.make()), true);
	assert.equal(isComponent(pointSpec.make()), false);
	assert.equal(isComponent({ count: 0 }), false);
	assert.equal(isComponent(undefined), false);
});

test("a field can hold a component, or a list of them", () => {
	const otherSpec = coreSpec("Other", {});
	const type = new ComponentType(counterSpec);
	assert.equal(type.is(counterSpec.make()), true);
	assert.equal(type.is(otherSpec.make()), false);
	assert.equal(type.is({ count: 0 }), false);
	assert.equal(infoOf(type.makeDefault()).isOf(counterSpec), true);

	const boardSpec = coreSpec("Board", {
		fields: {
			main: new ComponentType(counterSpec),
			counters: new ArrayType(new ComponentType(counterSpec)),
		},
	});
	const board = boardSpec.make({ counters: [counterSpec.make({ count: 1 })] });
	assert.equal(board.main.count, 0);
	assert.equal(board.counters[0].count, 1);
	assert.deepEqual(boardSpec.make({ counters: [{ count: 1 }] }).counters, []);
});

test("a field can hold a component of any spec, and must be given one", () => {
	const otherSpec = coreSpec("Other", {});
	const type = new AnyComponentType();
	assert.equal(type.is(counterSpec.make()), true);
	assert.equal(type.is(otherSpec.make()), true);
	assert.equal(type.is(new RecordSpec("Point", {}).make()), false);
	assert.equal(type.is({}), false);
	const slotSpec = coreSpec("Slot", {
		fields: { content: new AnyComponentType() },
	});
	assert.equal(slotSpec.make({ content: otherSpec.make() }).content !== undefined, true);
	assert.throws(() => slotSpec.make(), /no default/);
});

test("loops are a section of the spec, apart from fields and methods", () => {
	const listSpec = coreSpec("List", {
		fields: { minimum: new NumberType(), counters: new ArrayType(new ComponentType(counterSpec)) },
		loops: {
			big: new Loop({ filter: (list, counter) => counter.count >= list.minimum }),
			all: new Loop(),
		},
	});
	const list = listSpec.make({ minimum: 5 });
	const big = listSpec.loopFor("big");
	const counters = [counterSpec.make({ count: 7 }), counterSpec.make({ count: 2 })];
	assert.deepEqual(
		big.entries(list, counters).map((entry) => entry.key),
		[0],
	);
	assert.equal(listSpec.loopFor("all").entries(list, counters).length, 2);
	assert.throws(() => listSpec.loopFor("nope"), /List has no loop named nope/);
	assert.deepEqual(Object.keys(list), ["minimum", "counters"]);
	assert.equal("big" in list, false);
});

test("answers: a handler for each way an ask may come out", () => {
	const spec = coreSpec("Asker", {
		fields: { got: new NumberType() },
		answers: [
			new AnswerHandler(new Ask("price"), {
				ok: (draft, value) => {
					draft.got = value;
				},
				error: (draft) => {
					draft.got = -1;
				},
			}),
		],
	});
	assert.ok(spec.answerHandlerFor("price", "ok") instanceof MessageHandler);
	assert.ok(spec.answerHandlerFor("price", "error") instanceof MessageHandler);
	assert.equal(spec.answerHandlerFor("price", "unhandled"), null);
	assert.equal(spec.answerHandlerFor("other", "ok"), null);
	const after = spec.answerHandlerFor("price", "ok").handle(spec.make(), new Path(), 12, null);
	assert.equal(after.got, 12);
});

test("a component scope makes by spec too: the instance is of that very spec", () => {
	const app = new ComponentScope("app");
	app.registerComponent(counterSpec);
	const inner = app.child("inner");
	const made = inner.make(counterSpec, { count: 3 });
	assert.equal(made.count, 3);
	assert.equal(infoOf(made).isOf(counterSpec), true);
	assert.equal(infoOf(made).scope, inner);
	// A spec the scope doesn't find isn't made there, whatever its name.
	const stranger = coreSpec("Stranger");
	assert.throws(() => inner.make(stranger), /Stranger isn't registered in app\/inner/);
	// Nor one whose name means another spec there: by name, inner makes its own Counter.
	const otherCounter = coreSpec("Counter", { fields: { count: new NumberType() } });
	inner.registerComponent(otherCounter);
	assert.throws(() => inner.make(counterSpec), /Counter isn't registered in app\/inner/);
	assert.equal(infoOf(inner.make("Counter")).isOf(otherCounter), true);
	assert.equal(infoOf(app.make(counterSpec)).isOf(counterSpec), true);
});

test("a component scope makes components by name, and they remember it", () => {
	const app = new ComponentScope("app");
	app.registerComponent(counterSpec);
	const inner = app.child("inner");
	assert.ok(inner instanceof ComponentScope);
	const made = inner.make("Counter", { count: 3 });
	assert.equal(made.count, 3);
	assert.equal(infoOf(made).isOf(counterSpec), true);
	assert.equal(infoOf(made).scope, inner);
	assert.equal(infoOf(app.make("Counter")).scope, app);
	assert.throws(() => inner.make("Nope"), /No component named Nope in app\/inner/);
	// An update keeps the scope, since it keeps the info.
	const later = counterSpec.handlerFor("inc").handle(made, new Path(), {}, null);
	assert.equal(infoOf(later).scope, inner);
});

test("a component field's default is made in the scope its holder is made in", () => {
	const holderSpec = coreSpec("Holder", {
		fields: {
			one: new ComponentType(counterSpec),
			pair: new StructType({ left: new ComponentType(counterSpec) }),
		},
	});
	const app = new ComponentScope("app");
	app.registerComponent(holderSpec);
	const inner = app.child("inner");
	const holder = inner.make("Holder");
	assert.equal(infoOf(holder.one).scope, inner);
	assert.equal(infoOf(holder.pair.left).scope, inner);
	// Made in no scope, its defaults are made in none.
	assert.equal(infoOf(holderSpec.make().one).scope, null);
});

test("a component scope says who answers an ask, the nearest first", () => {
	const app = new ComponentScope("app");
	const demo = app.child("demo");
	const now = new Ask("now");
	const price = new Ask("price");
	app.registerAskHandler(now, () => 100);
	app.registerAskHandler(price, () => 5);
	demo.registerAskHandler(now, () => 7);
	assert.equal(demo.askHandlerFor(now)(), 7);
	assert.equal(demo.askHandlerFor(price)(), 5);
	assert.equal(app.askHandlerFor(now)(), 100);
	assert.equal(demo.askHandlerFor(new Ask("nope")), null);
	// An ask is found by its name: another Ask of the same name is the same ask.
	assert.equal(demo.askHandlerFor(new Ask("now"))(), 7);
	assert.throws(() => app.registerAskHandler("now", () => 1), /registerAskHandler takes an Ask/);
	assert.throws(() => new AnswerHandler("now", {}), /An AnswerHandler is for an Ask/);
	// What an instance's info looks up is the same thing.
	app.registerComponent(counterSpec);
	assert.equal(infoOf(demo.make("Counter")).lookup("asks", "now")(), 7);
});

test("init finishes a new instance, which is the one that was made", () => {
	const spec = coreSpec("Named", {
		fields: { first: new NumberType(), double: new NumberType() },
		init: (draft) => {
			draft.double = draft.first * 2;
		},
	});
	const made = spec.make({ first: 4 });
	assert.equal(made.double, 8);
	assert.ok(Object.isFrozen(made));
	assert.equal(infoOf(made).isOf(spec), true);
	// An update after it is still the same one.
	const later = new MessageHandler((draft) => {
		draft.first = 5;
	}).handle(made, new Path(), {}, null);
	assert.equal(infoOf(later).id, infoOf(made).id);
});

test("init is given the scope, to make what the instance holds in it", () => {
	const holderSpec = coreSpec("Holder", {
		fields: { items: new ArrayType(new ComponentType(counterSpec)) },
		init: (draft, scope) => {
			draft.items.push(scope.make("Counter", { count: 1 }));
		},
	});
	const app = new ComponentScope("app");
	app.registerComponent(counterSpec);
	app.registerComponent(holderSpec);
	const inner = app.child("inner");
	const holder = inner.make("Holder");
	assert.equal(holder.items[0].count, 1);
	assert.equal(infoOf(holder.items[0]).scope, inner);
	// Made in no scope, init gets null.
	let seen;
	coreSpec("Alone", { init: (_draft, scope) => (seen = scope) }).make();
	assert.equal(seen, null);
});

test("locals: a spec says them by name", () => {
	const spec = coreSpec("Sum", {
		fields: { count: new NumberType() },
		locals: { stats: (sum) => ({ double: sum.count * 2 }) },
	});
	assert.deepEqual(spec.localsFor("stats")(spec.make({ count: 3 })), { double: 6 });
	assert.throws(() => spec.localsFor("nope"), /Sum has no locals named nope/);
});

test("a ref says a component and the scope it is made in, and makes it there again", () => {
	const app = new ComponentScope("app");
	app.registerComponent(counterSpec);
	const editor = app.child("editor");
	const toolbar = editor.child("toolbar");
	assert.equal(app.refFor(counterSpec), "Counter");
	assert.equal(toolbar.refFor(counterSpec), "editor/toolbar/Counter");
	// From any scope: a ref is read from the root.
	const made = editor.makeRef("editor/toolbar/Counter", { count: 2 });
	assert.equal(made.count, 2);
	assert.equal(infoOf(made).scope, toolbar);
	assert.equal(infoOf(toolbar.makeRef("Counter")).scope, app);
	// A spec hidden by another of its name isn't what the name makes here.
	const otherSpec = coreSpec("Counter", {});
	editor.registerComponent(otherSpec);
	assert.equal(toolbar.refFor(counterSpec), null);
	assert.equal(toolbar.refFor(otherSpec), "editor/toolbar/Counter");
	assert.equal(app.refFor(coreSpec("Unknown", {})), null);
});

test("remakeRef makes it again as it was: init doesn't run", () => {
	const app = new ComponentScope("app");
	app.registerComponent(counterSpec);
	const pairSpec = app.registerComponent(
		coreSpec("Pair", {
			fields: { first: new ComponentType(counterSpec), note: new StringType() },
			init: (draft, scope) => {
				draft.first = scope.make("Counter", { count: 1 });
			},
		}),
	);
	const editor = app.child("editor");
	const first = app.make("Counter", { count: 9 });
	assert.equal(app.makeRef("editor/Pair", { first }).first.count, 1);
	const again = app.remakeRef("editor/Pair", { first, note: 3 });
	assert.equal(again.first, first);
	assert.equal(again.note, "");
	assert.equal(infoOf(again).scope, editor);
	assert.ok(infoOf(again).isOf(pairSpec));
	assert.throws(() => app.remakeRef("editor/Nope"), /No component named Nope in app\/editor/);
});

test("a ref that names a scope there isn't is refused, and no scope is made of it", () => {
	const app = new ComponentScope("app");
	app.registerComponent(counterSpec);
	const editor = app.child("editor");
	assert.deepEqual(app.findRef("editor/Counter"), { scope: editor, spec: counterSpec });
	assert.throws(() => app.makeRef("typo/deep/Counter"), /No scope named typo in app/);
	assert.throws(() => app.remakeRef("editor/typo/Counter"), /No scope named typo in app\/editor/);
	assert.deepEqual([...app.children.keys()], ["editor"]);
	assert.equal(editor.children.size, 0);
});

test("a query is called the same whether it takes something or nothing", () => {
	const spec = coreSpec("Jar", {
		fields: { count: new NumberType() },
		queries: {
			get double() {
				return this.count * 2;
			},
			isEmpty() {
				return this.count === 0;
			},
			plus(n) {
				return this.count + n;
			},
		},
	});
	const jar = spec.make({ count: 2 });
	assert.equal(query(jar, "double"), 4);
	assert.equal(query(jar, "isEmpty"), false);
	assert.equal(query(jar, "plus", 3), 5);
});

const tallySpec = coreSpec("Tally", {
	fields: { count: new NumberType() },
	methods: {
		times(n) {
			return this.count * n;
		},
	},
	queries: {
		// Takes nothing: read as a field is.
		double() {
			return this.times(2);
		},
		get isZero() {
			return this.count === 0;
		},
		// Takes something: called.
		plus(n) {
			return this.count + n;
		},
	},
	on: {
		add: (draft, args) => {
			draft.count += args.amount;
		},
	},
	meta: { "https://example.com/card": { title: "Tally", width: 2 } },
});

test("queries: a component's public reads, read as fields or called", () => {
	const tally = tallySpec.make({ count: 3 });
	assert.equal(tally.double, 6);
	assert.equal(tally.isZero, false);
	assert.equal(tally.plus(4), 7);
	assert.deepEqual(Object.keys(tally), ["count"]);
	assert.equal(query(tally, "double"), 6);
	assert.equal(query(tally, "isZero"), false);
	assert.equal(query(tally, "plus", 4), 7);
	assert.equal(typeof tallySpec.queryFor("double"), "function");
	assert.equal(tallySpec.queryFor("times"), null);
	assert.equal(canQuery(tally, "plus"), true);
	// A method is the component's own: not something to ask it for.
	assert.equal(canQuery(tally, "times"), false);
	assert.throws(() => query(tally, "times", 2), /Tally has no query times/);
	assert.throws(() => query({ count: 3 }, "double"), /query takes a component/);
});

test("a name is one thing: a query isn't also a field or a method", () => {
	const fields = { count: new NumberType() };
	assert.throws(
		() => coreSpec("Clash", { fields, queries: { count: () => 0 } }),
		/Clash: count is a query and also a field or a method/,
	);
	const methods = { size: () => 0 };
	assert.throws(() => coreSpec("Clash", { methods, queries: { size: () => 0 } }));
});

test("update of a draft changes it in place", () => {
	const tally = tallySpec.make({ count: 1 });
	const after = update(tally, (draft) => {
		const same = update(draft, (inner) => {
			inner.count += 1;
		});
		assert.equal(same, draft);
		assert.equal(draft.count, 2);
	});
	assert.equal(after.count, 2);
});

test("meta: what a component says about itself, kept as given", () => {
	assert.deepEqual(tallySpec.metaFor("https://example.com/card"), { title: "Tally", width: 2 });
	assert.equal(tallySpec.metaFor("https://example.com/other"), null);
	assert.equal(tallySpec.metaFor("toString"), null);
	assert.equal(Object.isFrozen(tallySpec.meta), true);
	assert.deepEqual(counterSpec.meta, {});
});
