import assert from "node:assert/strict";
import { test } from "node:test";
import { AnswerHandler, Ask } from "../src/ask.js";
import { ComponentScope } from "../src/component.js";
import {
	apply,
	Change,
	ComponentSpec,
	Contract,
	canApply,
	PureChange,
	query,
	Replace,
	watch,
} from "../src/extra/component.js";
import { NumberType, StructType } from "../src/extra/schema.js";
import { TextTarget } from "../src/extra/to-html.js";
import { Host } from "../src/host.js";
import { Loop } from "../src/loop.js";
import { Message } from "../src/message.js";
import { AbstractPath, FieldStep, IndexStep, Path } from "../src/path.js";
import {
	component,
	Declaration,
	declarationOf,
	defineViews,
	viewsOf,
} from "../src/porcelain/component.js";
import { messages } from "../src/porcelain/message.js";
import { Schema } from "../src/porcelain/schema.js";
import { dialectOf, html, tui } from "../src/porcelain/tags.js";
import { Field } from "../src/view.js";

const { span } = html.tags;

test("a component written short is the complete spec, of what it says and how it is written", () => {
	const first = component({
		name: "Counter",
		model: Schema.Struct({ count: new NumberType() }),
	}).make();
	const second = component({
		name: "Counter",
		model: Schema.Struct({ count: new NumberType() }),
	}).make();
	assert.ok(first instanceof ComponentSpec);
	assert.deepEqual([first.name, second.name], ["Counter", "Counter"]);
	assert.equal(second.make({ count: 2 }).count, 2);
	assert.equal(component({ name: "Bare" }).make().make().constructor, Object);
});

test("on: a function is a Change, an entry the kind it says, a handler itself", () => {
	const done = component({ name: "Done" }).make();
	const kept = new Replace(() => done.make());
	const spec = component({
		name: "Counter",
		model: Schema.Struct({ count: new NumberType() }),
		messages: {
			inc: null,
			set: null,
			add: new StructType({ by: new NumberType() }),
			reset: null,
			finish: null,
			kept: null,
		},
	}).make({
		on: {
			// What a Change's function returns is nothing to it.
			inc: (draft) => draft.count++,
			set: {
				run: (draft, args) => {
					draft.count = args.to;
				},
			},
			add: {
				run: (draft, args) => {
					draft.count += args.by;
				},
				pure: true,
				pre: (counter, args) => counter.count + args.by >= 0,
				why: "never negative",
			},
			reset: {
				run: (draft) => {
					draft.count = 0;
				},
				pure: true,
			},
			finish: { run: () => done.make(), replace: true },
			kept,
		},
	});
	assert.ok(spec.handlerFor("inc") instanceof Change);
	assert.ok(spec.handlerFor("set") instanceof Change);
	assert.ok(spec.handlerFor("add") instanceof Contract);
	assert.ok(spec.handlerFor("add").handler instanceof PureChange);
	assert.ok(spec.handlerFor("reset") instanceof PureChange);
	assert.ok(spec.handlerFor("finish") instanceof Replace);
	assert.equal(spec.handlerFor("kept"), kept);
	const counter = spec.make({ count: 1 });
	assert.equal(apply(counter, "add", { by: 2 }).count, 3);
	assert.throws(() => apply(counter, "add", { by: -5 }), /Counter\.add: pre \(never negative\)/);
	assert.equal(canApply(counter, "inc"), false);
	assert.throws(() => component({ name: "X" }).make({ on: { a: 3 } }), /A handler is a function/);
	assert.throws(
		() => component({ name: "X" }).make({ on: { a: { run() {}, pure: true, replace: true } } }),
		/pure or replaces, not both/,
	);
});

test("answers: a list of Answers, or by the ask's name", () => {
	const now = new Ask("now");
	const listed = component({ name: "Clock", model: Schema.Struct({ at: new NumberType() }) }).make({
		answers: [
			new AnswerHandler(now, {
				ok: (draft, value) => {
					draft.at = value;
				},
			}),
		],
	});
	const named = component({ name: "Clock", model: Schema.Struct({ at: new NumberType() }) }).make({
		answers: {
			now: {
				ok: (draft, value) => {
					draft.at = value;
				},
				error: { run() {}, pure: true },
			},
		},
	});
	for (const spec of [listed, named])
		assert.ok(spec.answerHandlerFor("now", "ok") instanceof Change);
	assert.ok(named.answerHandlerFor("now", "error") instanceof PureChange);
	// An ask of the same name is the same ask: a scope answers it.
	const scope = new ComponentScope("app");
	scope.registerAskHandler(now, () => 7);
	assert.equal(scope.askHandlerFor(new Ask("now"))(), 7);
});

test("loops as what a Loop is made from, and provides as names and steps", () => {
	const made = new Loop({ of: "items" });
	const spec = component({
		name: "List",
		provides: {
			items: "items",
			first: [new IndexStep("items", 0)],
			deep: ["cart", new IndexStep("lines", 2)],
			kept: new AbstractPath([new FieldStep("items")]),
		},
	}).make({
		loops: { all: made, some: { of: "items", filter: (_list, item) => item > 1 } },
	});
	assert.equal(spec.loopFor("all"), made);
	assert.ok(spec.loopFor("some") instanceof Loop);
	assert.deepEqual(
		spec
			.loopFor("some")
			.entries({}, [1, 2, 3])
			.map((entry) => entry.value),
		[2, 3],
	);
	assert.deepEqual(
		["items", "first", "deep", "kept"].map((name) => String(spec.providesFor(name))),
		[".items", ".items[0]", ".cart.lines[2]", ".items"],
	);
});

test("views are written beside the spec, and a target is given those for its name", () => {
	const main = span(new Field("count"));
	const big = span({ class: "big" }, new Field("count"));
	const row = tui.tags.text(new Field("count"));
	const spec = component({
		name: "Counter",
		model: Schema.Struct({ count: new NumberType() }),
	}).make({
		view: main,
		views: { big },
		renders: { tui: row, print: { main: big, small: main } },
	});
	assert.deepEqual(viewsOf(spec, "dom"), { big, main });
	assert.deepEqual(viewsOf(spec, "tui"), { main: row });
	assert.deepEqual(viewsOf(spec, "print"), { main: big, small: main });
	assert.equal(viewsOf(spec, "pdf"), null);
	// The spec itself has none: views belong to a target.
	assert.equal("view" in spec, false);
	const silent = component({ name: "Silent" }).make();
	const target = defineViews(new TextTarget("dom"), spec, [silent]);
	target.render(spec.make({ count: 3 }));
	assert.equal(target.text, "<span>3</span>");
	assert.equal(target.treeOf(spec.make({ count: 4 }), "big").attrs.class, "big");
	assert.throws(() => target.render(silent.make()));
	// A target of another name gets what was written for that name.
	const printed = defineViews(new TextTarget("print"), spec);
	printed.render(spec.make({ count: 5 }));
	assert.equal(printed.text, '<span class="big">5</span>');
});

test("a declaration says what a component is: its model, and the messages it takes", () => {
	const Count = Schema.Struct({ many: Schema.Int });
	const Msg = messages({ Took: Count, Baked: Count, Reset: {} });
	const Jar = component({
		name: "Jar",
		model: Schema.Struct({ cookies: Schema.Int.annotate({ default: 3 }) }),
		messages: Msg,
		annotations: { title: "A jar", description: "It holds cookies" },
	});
	assert.ok(Jar instanceof Declaration);
	assert.equal(Jar.name, "Jar");
	assert.deepEqual(Object.keys(Jar.model.fields), ["cookies"]);
	// The shapes, as data: what `messages` gave says each.
	assert.equal(Jar.messages.Took, Count);
	const jarSpec = Jar.make({
		on: {
			Took: (draft, { many }) => {
				draft.cookies -= many;
			},
			Baked: (draft, { many }) => {
				draft.cookies += many;
			},
			Reset: (draft) => {
				draft.cookies = 0;
			},
		},
	});
	assert.ok(jarSpec instanceof ComponentSpec);
	assert.equal(declarationOf(jarSpec), Jar);
	assert.equal(declarationOf(new ComponentSpec("Bare", {})), null);
	assert.equal(jarSpec.messages.Took, Count);
	assert.deepEqual(jarSpec.annotations, { title: "A jar", description: "It holds cookies" });
	assert.equal(jarSpec.make().cookies, 3);
	// Its args are checked as the spec says, with no contract written.
	const host = new Host(jarSpec.make());
	const told = [];
	watch(host, { broken: (error) => told.push(error.message) });
	host.send(new Path(), Msg.Took({ many: 1 }));
	host.send(new Path(), new Message("Took", { many: "all" }));
	host.turn();
	assert.equal(host.root.cookies, 2);
	assert.deepEqual(told, ["Jar.Took: args"]);
});

test("the messages a declaration says are exactly those written, and its queries too", () => {
	const Jar = component({
		name: "Jar",
		model: Schema.Struct({ cookies: Schema.Int }),
		messages: { Took: { many: Schema.Int }, Reset: {} },
		queries: { isEmpty: Schema.Boolean, plus: { args: [Schema.Number], returns: Schema.Number } },
	});
	const queries = {
		get isEmpty() {
			return this.cookies === 0;
		},
		plus(n) {
			return this.cookies + n;
		},
	};
	const on = { Took: () => {}, Reset: () => {} };
	const withSize = Object.defineProperties(
		{ size() {} },
		Object.getOwnPropertyDescriptors(queries),
	);
	assert.throws(
		() => Jar.make({ queries, on: { Took: () => {} } }),
		/Jar: it says it takes Reset and doesn't handle it/,
	);
	assert.throws(
		() => Jar.make({ queries, on: { ...on, Baked: () => {} } }),
		/Jar: it handles Baked, which isn't among the messages it says it takes/,
	);
	assert.throws(
		() => Jar.make({ on, queries: { plus: queries.plus } }),
		/Jar: it says it has the query isEmpty and doesn't/,
	);
	assert.throws(() => Jar.make({ on, queries: withSize }), /Jar: it has the query/);
	const jarSpec = Jar.make({ queries, on });
	const jar = jarSpec.make({ cookies: 2 });
	// A query written as a getter is still read as a field is, and each has its types.
	assert.equal(jar.isEmpty, false);
	assert.equal(jar.plus(3), 5);
	assert.equal(query(jar, "plus", 3), 5);
	assert.throws(() => query(jar, "plus", "3"), /Jar\.plus: arg:0/);
	assert.equal(jarSpec.queryTypes.isEmpty.returns, Schema.Boolean);
	// One that says neither takes whatever is written.
	const loose = component({ name: "Loose" }).make({ on, queries });
	assert.deepEqual(loose.messages, { Took: null, Reset: null });
	assert.deepEqual(loose.queryTypes, {});
});

test("a declaration is an interface: another component says it implements it", () => {
	const Countable = component({
		name: "Countable",
		messages: { add: { amount: Schema.Number } },
		notifies: { changed: {} },
		queries: { total: Schema.Number },
	});
	const written = {
		queries: {
			get total() {
				return this.count;
			},
		},
		on: {
			add: (draft, { amount }) => {
				draft.count += amount;
			},
		},
	};
	const says = (messages) =>
		component({
			name: "Counter",
			model: Schema.Struct({ count: Schema.Number }),
			implements: [Countable],
			messages,
			notifies: { changed: {} },
			queries: { total: Schema.Number },
		}).make(written);
	const counterSpec = says({ add: { amount: Schema.Number } });
	assert.deepEqual(Countable.problems(counterSpec), []);
	assert.equal(Countable.isImplementedBy(counterSpec.make()), true);
	assert.throws(
		() => says({ add: { amount: Schema.String } }),
		/Counter: its message add takes Struct\(amount:String\), Countable's takes Struct\(amount:Number\)/,
	);
});

test("what isn't a declaration's to say, or make's, is refused", () => {
	assert.throws(() => component({ model: Schema.Struct({}) }), /A component has a name/);
	assert.throws(
		() => component({ name: "X", fields: {} }),
		/X: a declaration takes no fields \(it takes name, model/,
	);
	assert.throws(
		() => component({ name: "X", model: { count: Schema.Number } }),
		/its model is a struct/,
	);
	assert.throws(
		() => component({ name: "X" }).make({ model: Schema.Struct({}) }),
		/X: make takes no model/,
	);
	// The type of a message's args is the declaration's to say.
	assert.throws(
		() => component({ name: "X" }).make({ on: { add: { run() {}, args: Schema.Struct({}) } } }),
		/add: the type of its args is said in the declaration's messages/,
	);
});

test("a target is given its views in the tags of its namespace, one this module doesn't know of too", () => {
	const Lamp = component({ name: "Lamp", model: Schema.Struct({ on: Schema.Boolean }) });
	const spec = Lamp.make({
		view: (h) => h.span("lamp"),
		renders: { gtk: (h) => h.GtkSwitch({ active: true }) },
	});
	class GtkLike extends TextTarget {
		constructor() {
			super("gtk");
			this.ns = "gtk";
		}
	}
	const target = defineViews(new GtkLike(), spec);
	const tree = target.treeOf(spec.make({ on: true }));
	assert.equal(tree.tag, "GtkSwitch");
	assert.equal(tree.ns, "gtk");
	assert.equal(dialectOf("gtk"), dialectOf("gtk"));
	assert.equal(dialectOf(null), html);
	assert.equal(dialectOf("tui"), tui);
	// What the page is given is HTML's, and made once.
	assert.equal(viewsOf(spec, "dom"), viewsOf(spec, "dom"));
	assert.equal(viewsOf(spec, "dom").main.ns, null);
});

test("what is wrong in a view for another target is said as the spec is made", () => {
	const Lamp = component({ name: "Lamp", model: Schema.Struct({ on: Schema.Boolean }) });
	assert.throws(() => Lamp.make({ renders: { gtk: (_h, m) => m.off } }), /off/);
});
