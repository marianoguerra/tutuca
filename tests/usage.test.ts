// The library, used from TypeScript: the list of counters (examples/counters), written with
// types, and what the types say of it. tsc checks this file against each module's .d.ts
// (npm run check:ts), where a `@ts-expect-error` is what the types refuse; node runs it against
// the modules themselves.
import assert from "node:assert/strict";
import { test } from "node:test";
import { AnswerHandler, Ask } from "../src/ask.js";
import { ComponentScope, ComponentType, type MessageOf, query } from "../src/component.js";
import { apply, Change, PureChange, Replace } from "../src/extra/component.js";
import { StructType } from "../src/extra/schema.js";
import { TextTarget } from "../src/extra/to-html.js";
import type { UsedComponent } from "../src/extra/uses.js";
import { type Handles, MessageHandler } from "../src/handler.js";
import { Host } from "../src/host.js";
import { Loop } from "../src/loop.js";
import { EventArg, Message } from "../src/message.js";
import {
	AbstractPath,
	FieldStep,
	IndexStep,
	KeyStep,
	Path,
	SelectedItemStep,
} from "../src/path.js";
import { component, defineViews } from "../src/porcelain/component.js";
import { ask, messages } from "../src/porcelain/message.js";
import { Schema } from "../src/porcelain/schema.js";
import { html, svg, tui } from "../src/porcelain/tags.js";
import { uses } from "../src/porcelain/uses.js";
import { Provided } from "../src/provide.js";
import { type InstanceOf, infoOf, RecordSpec, update } from "../src/record.js";
import { ArrayType, NumberType, RecordType, StringType } from "../src/schema.js";
import { Render, RenderEach } from "../src/target.js";
import { Call, Each, Field, If, Local, On, Send, type ViewProblem } from "../src/view.js";

// Whether two types are the same one: same<A, B>(true) compiles only when they are.
type Equal<A, B> =
	(<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const same = <A, B>(_proof: Equal<A, B>): void => {};

const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: new NumberType() }),
}).make({
	methods: {
		get isNegative(): boolean {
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
		add: (draft, args: { by: number }) => {
			draft.count += args.by;
		},
		remove: (_draft, _args, context) => {
			context.notify(new Message("removeCounter"));
		},
	},
});

const counterListSpec = component({
	name: "CounterList",
	model: Schema.Struct({
		counters: new ArrayType(new ComponentType(counterSpec)),
		labels: new RecordType(new StringType()),
		last: new StructType({ at: new NumberType(), by: new StringType() }),
	}),
}).make({
	methods: {
		get total(): number {
			return this.counters.reduce((sum, counter) => sum + counter.count, 0);
		},
	},
	loops: {
		// The component is read from where the loop is; its items are said by the hooks.
		negative: new Loop({
			of: "counters",
			filter: (list, counter: Counter) => list.total > 0 && counter.isNegative,
		}),
		// What prepare gives is what the other hooks get as prepared.
		byLabel: new Loop({
			of: "labels",
			prepare: (list) => ({ shown: Object.keys(list.labels).length }),
			enrich: (_list, _label: string, _key: string, prepared) => {
				same<typeof prepared, { shown: number }>(true);
				return { isOnly: prepared.shown === 1 };
			},
		}),
	},
	on: {
		add: (draft) => {
			draft.counters.push(counterSpec.make());
		},
		removeCounter: (draft, _args, context) => {
			const step = context.sourceStep;
			if (step instanceof IndexStep) draft.counters.splice(step.index, 1);
			context.stopNotification();
		},
	},
});

type Counter = InstanceOf<typeof counterSpec>;
type CounterList = InstanceOf<typeof counterListSpec>;

const makeRoot = (): CounterList =>
	counterListSpec.make({ counters: [counterSpec.make(), counterSpec.make({ count: 5 })] });

test("a spec's fields and methods are its instances' types", () => {
	const root = makeRoot();
	same<Counter["count"], number>(true);
	same<Counter["isNegative"], boolean>(true);
	same<CounterList["counters"], Counter[]>(true);
	same<CounterList["labels"], Record<string, string>>(true);
	same<CounterList["last"], { at: number; by: string }>(true);
	const total: number = root.total;
	assert.equal(total, 5);
	assert.equal(root.counters[1].isNegative, false);
	assert.deepEqual(root.last, { at: 0, by: "" });
	// An instance is read-only, and make takes only values of the fields' types.
	// @ts-expect-error
	assert.throws(() => (root.counters[0].count = 2));
	// @ts-expect-error
	assert.equal(counterSpec.make({ count: "5" }).count, 0);
	// @ts-expect-error
	counterSpec.make({ cuont: 5 });
});

test("an instance knows its spec, and update's draft is the instance's, writable", () => {
	const counter = counterSpec.make({ count: 2 });
	const spec: typeof counterSpec = infoOf(counter).spec;
	assert.equal(spec, counterSpec);
	const next = update(counter, (draft) => {
		draft.count -= 5;
		// @ts-expect-error
		draft.cuont = 1;
	});
	same<typeof next, typeof counter>(true);
	assert.equal(next.isNegative, true);
});

test("a record spec alone: `this` in a method is the instance", () => {
	const pointSpec = new RecordSpec(
		"Point",
		{ x: new NumberType(), y: new NumberType() },
		{
			plus(other: { x: number; y: number }): { x: number; y: number } {
				return { x: this.x + other.x, y: this.y + other.y };
			},
		},
	);
	assert.deepEqual(pointSpec.make({ x: 1 }).plus({ x: 1, y: 1 }), { x: 2, y: 1 });
});

test("the counters, with a host and a target", () => {
	const { section, p, ul, li, span, button, input } = html.tags;
	const target = new TextTarget();
	target.define(counterSpec, {
		main: li(
			{ class: new If(new Field("isNegative"), "counter negative", "counter") },
			button({ on: { click: new Send("dec") } }, "-"),
			span({ class: "count" }, new Field("count")),
			input({ on: { input: new Send("add", { by: new EventArg("value") }) } }),
		),
	});
	target.define(counterListSpec, {
		main: section(
			{},
			p({ class: "total" }, "Total: ", new Field("total")),
			ul({}, new RenderEach("counters")),
			ul({}, new Each("labels", li({}, new Local("key"), ": ", new Local("value")))),
		),
	});

	const host = new Host(makeRoot());
	const seen: number[] = [];
	host.afterTurn((root) => seen.push(root.total));
	target.render(host.root);
	assert.match(target.text, /Total: 5/);

	const second = new Path([new IndexStep("counters", 1)]);
	host.send(second, new Message("add", { by: 2 }));
	host.send(new Path([new IndexStep("counters", 0)]), new Message("remove"));
	host.turn();
	assert.equal(host.root.counters.length, 1);
	assert.deepEqual(seen, [7]);
	assert.equal(
		new AbstractPath([new FieldStep("counters")]).resolve(host.root).getIn(host.root),
		host.root.counters,
	);
});

test("a scope makes by name or by spec: by spec, what it makes is the spec's", () => {
	const scope = new ComponentScope("app");
	scope.registerComponent(counterSpec);
	const named = scope.make("Counter", { count: 3 });
	// By name, the scope can't say of which spec: the instance has to be told.
	// @ts-expect-error
	named.count;
	assert.equal((named as Counter).count, 3);
	const made = scope.make(counterSpec, { count: 4 });
	same<typeof made, Counter>(true);
	assert.equal(made.count, 4);
	// @ts-expect-error
	scope.make(counterSpec, { count: "4" });
	assert.equal(scope.refFor(counterSpec), "Counter");
});

test("an ask says what it is asked with and what answers it", async () => {
	const priceOf = new Ask<{ item: string }, number>("priceOf");
	const now = new Ask<void, string>("now");
	const shopperSpec = component({
		name: "Shopper",
		model: Schema.Struct({ price: new NumberType(), at: new StringType(), note: new StringType() }),
	}).make({
		on: {
			look: (_draft, args: { item: string }, context) => {
				context.ask(priceOf, { item: args.item });
				context.ask(now);
				// What the types refuse, where it doesn't run.
				if (args.item === "") {
					// @ts-expect-error
					context.ask(priceOf, { item: 5 });
					// @ts-expect-error
					context.ask(priceOf);
				}
			},
		},
		answers: [
			new AnswerHandler(priceOf, {
				ok: (draft, price) => {
					same<typeof price, number>(true);
					draft.price = price;
				},
				error: (draft, error) => {
					draft.note = error instanceof Error ? error.message : "failed";
				},
				timeout: (draft, milliseconds) => {
					same<typeof milliseconds, number>(true);
					draft.note = `no answer in ${milliseconds} ms`;
				},
			}),
			new AnswerHandler(now, {
				ok: (draft, time) => {
					same<typeof time, string>(true);
					draft.at = time;
				},
			}),
		],
	});
	const scope = new ComponentScope("app");
	scope.registerComponent(shopperSpec);
	scope.registerAskHandler(priceOf, ({ item }) => item.length);
	scope.registerAskHandler(now, () => Promise.resolve("noon"));
	// @ts-expect-error
	assert.throws(() => scope.registerAskHandler(now, () => 12), /already registered/);
	const host = new Host(scope.make(shopperSpec));
	host.send(new Path(), new Message("look", { item: "pear" }));
	host.turn();
	await Promise.resolve();
	host.turn();
	assert.equal(host.root.price, 4);
	assert.equal(host.root.at, "noon");
});

test("a spec's handlers say its messages", () => {
	type ToCounter = MessageOf<typeof counterSpec>;
	const send = (_message: ToCounter): void => {};
	send(new Message("inc"));
	send(new Message("add", { by: 2 }));
	send(new Message("remove"));
	// @ts-expect-error no such message
	send(new Message("reset"));
	// @ts-expect-error by is a number
	send(new Message("add", { by: "2" }));
	// @ts-expect-error add takes args
	send(new Message("add"));
	same<ToCounter["name"], "inc" | "dec" | "add" | "remove">(true);
});

test("a path says what it leads to, and what may be sent there", () => {
	const root = makeRoot();
	const second = new Path([new IndexStep("counters", 1)]);
	const count = new Path([new IndexStep("counters", 1), new FieldStep("count")]);
	const counter = second.getIn(root);
	same<typeof counter, Counter | undefined>(true);
	const found = count.getIn(root);
	same<typeof found, number | undefined>(true);
	assert.equal(found, 5);
	const at = new Path([new FieldStep("last"), new FieldStep("at")]).getIn(root);
	same<typeof at, number>(true);
	const label = new Path([new KeyStep("labels", "a")]).getIn(root);
	same<typeof label, string | undefined>(true);
	// A field the value doesn't have leads nowhere, and its type says so.
	const nowhere = new Path([new FieldStep("cuonters")]).getIn(root);
	same<typeof nowhere, { noSuchField: "cuonters" }>(true);
	assert.equal(nowhere, undefined);
	// Steps not written out one by one say nothing.
	const steps: FieldStep[] = [new FieldStep("counters")];
	const unknownValue = new Path(steps).getIn(root);
	same<typeof unknownValue, unknown>(true);
	assert.equal(new Path([]).getIn(root), root);

	const host = new Host(root);
	host.send(second, new Message("add", { by: 1 }));
	host.send(new Path([]), new Message("add"));
	// What the types refuse, where it doesn't run.
	if (root.counters.length === 0) {
		// @ts-expect-error a counter has no such message
		host.send(second, new Message("ad", { by: 1 }));
		// @ts-expect-error by is a number
		host.send(second, new Message("add", { by: "1" }));
		// @ts-expect-error the list's add isn't the counter's: it has nothing called inc
		host.send(new Path([]), new Message("inc"));
	}
	// A path that doesn't say where it leads takes any message.
	host.send(new Path(steps), new Message("whatever"));
	host.turn();
	assert.equal(host.root.counters.length, 3);
	assert.equal(host.root.counters[1].count, 6);
});

test("an abstract path is checked against the component it is written for", () => {
	const listPath = new AbstractPath([new FieldStep("counters")]);
	const first = new AbstractPath([new IndexStep("counters", 0)]);
	const boardSpec = component({
		name: "Board",
		model: Schema.Struct({
			counters: new ArrayType(new ComponentType(counterSpec)),
			current: new NumberType(),
		}),
		provides: {
			counters: listPath,
			current: new AbstractPath([new SelectedItemStep("counters", "current")]),
			// @ts-expect-error a board has no such field
			typo: new AbstractPath([new FieldStep("cuonters")]),
			// @ts-expect-error current isn't a collection
			wrong: new AbstractPath([new IndexStep("current", 0)]),
		},
	}).make({
		on: {
			bump: (draft, _args, context) => {
				context.sendAt(first, new Message("add", { by: 1 }));
				context.forwardAt(first, new Message("inc"));
				// What the types refuse, where it doesn't run.
				if (draft.current === -1) {
					// @ts-expect-error a counter has no such message
					context.sendAt(first, new Message("ad"));
					// @ts-expect-error a board has no such field
					context.sendAt(new AbstractPath([new IndexStep("cuonters", 0)]), new Message("inc"));
				}
			},
		},
	});
	const host = new Host(boardSpec.make({ counters: [counterSpec.make()] }));
	host.send(new Path([]), new Message("bump"));
	host.turn();
	assert.equal(host.root.counters[0].count, 2);
});

test("a view is checked against the component it is defined for", () => {
	const { div, ul, li, span, button } = html.tags;
	const target = new TextTarget();
	// What a view reads, anywhere in it (a child, an attr, an argument of a message), is a field
	// or a getter of the component, and what it sends is a message the component handles.
	target.define(counterSpec, {
		main: li(
			{ class: new If(new Field("isNegative"), "negative", "positive") },
			span({}, new Field("count")),
			button({ on: { click: new Send("add", { by: new Field("count") }) } }, "double"),
			button({ on: { keydown: [new On(new Send("inc"), { key: "+" })] } }, "+"),
		),
	});
	target.define(counterListSpec, {
		main: div(
			{},
			ul({}, new RenderEach("counters")),
			ul({}, new Each("labels", li({}, new Local("key"), new Field("total")))),
			new Render(new AbstractPath([new IndexStep("counters", 0)])),
		),
	});
	target.define(counterSpec, {
		// @ts-expect-error a counter has no field called cuont
		main: li({ class: "counter" }, "Count: ", span({}, new Field("cuont")), span({}, "!")),
	});
	target.define(counterSpec, {
		// @ts-expect-error nor one called isNegatvie, in an attr
		main: li({ class: new If(new Field("isNegatvie"), "negative", "positive") }),
	});
	target.define(counterSpec, {
		// @ts-expect-error nor, deep in an Each's body, one called totl
		main: ul({}, new Each(new Provided("labels"), li({}, span({}, new Field("totl"))))),
	});
	target.define(counterListSpec, {
		// @ts-expect-error total isn't a collection to go over
		main: ul({}, new Each("total", li({}, "x"))),
	});
	target.define(counterListSpec, {
		// @ts-expect-error nor is there a field called cuonters to render each of
		main: ul({}, new RenderEach("cuonters")),
	});
	target.define(counterListSpec, {
		// @ts-expect-error an abstract path that leads nowhere in the list
		main: div({}, new Render(new AbstractPath([new IndexStep("cuonters", 0)]))),
	});
	target.define(counterSpec, {
		// @ts-expect-error a counter handles no message called ad
		main: button({ on: { click: new Send("ad", { by: 1 }) } }, "+"),
	});
	target.define(counterSpec, {
		// @ts-expect-error nor one called reset, under an On
		main: button({ on: { keydown: [new On(new Send("reset"), { key: "0" })] } }, "0"),
	});
	// What a problem says: the field, or the message.
	const view = li({ class: "counter" }, "Count: ", new Field("cuont"), new Field("count"));
	same<ViewProblem<typeof view, Counter>, { noSuchField: "cuont" }>(true);
	const sending = button({ on: { click: new Send("ad") } });
	same<ViewProblem<typeof sending, Counter, "inc" | "add">, { noSuchMessage: "ad" }>(true);
	assert.equal(target.views.size, 2);
});

test("a dialect knows its tags, and the terminal's the attrs of each", () => {
	const { box, text, button } = tui.tags;
	const tree = box(
		{ direction: "row", gap: 1, border: true, title: "Counters" },
		text({ bold: true, color: "red" }, "5"),
		button({ disabled: new Field("isNegative"), on: { click: new Send("inc") } }, "+"),
	);
	assert.equal(tree.children.length, 2);
	assert.equal(tree.ns, "tui");
	// @ts-expect-error a box's direction is "row" or "column"
	box({ direction: "rwo" });
	// @ts-expect-error a box has no attr called direcion
	box({ direcion: "row" });
	// @ts-expect-error a text has no title
	text({ title: "x" }, "5");
	// What scrolls, wraps, is dragged, and colors beyond the eight.
	box({ overflow: "scroll", height: 4, draggable: true, dragtype: "todo", background: 208 });
	text({ wrap: true, color: "#ff8000", italic: true }, "long");
	// @ts-expect-error a box's overflow is "visible" or "scroll"
	box({ overflow: "hidden" });
	// @ts-expect-error the terminal has no tag called buton
	assert.equal(typeof tui.tags.buton, "function");
	// @ts-expect-error nor HTML one called buton
	assert.equal(typeof html.tags.buton, "function");
	// HTML's tags take any attr, and a tag it doesn't name is made by name.
	const custom = html.tagFunction("my-widget")({ "data-anything": 1 }, html.tags.b({}, "x"));
	assert.equal(custom.tag, "my-widget");
	assert.equal(svg.tags.circle({ r: 2 }).ns, "http://www.w3.org/2000/svg");
});

test("a watched send gives an id, and its reports are typed", () => {
	const host = new Host(makeRoot(), { session: "typed" });
	const outcomes: string[] = [];
	const id = host.send(new Path([new IndexStep("counters", 0)]), new Message("remove"), {
		settled: (report) => {
			same<typeof report.outcome, "ok" | "cancelled" | "timeout">(true);
			outcomes.push(`${report.outcome} ${report.tasks}`);
		},
		progress: (report) => {
			same<typeof report.open, number>(true);
		},
	});
	same<typeof id, string | null>(true);
	assert.equal(id, "typed:1");
	host.turn();
	// The remove, its hop to the list, which stops it, and the hop to the host, not run.
	assert.deepEqual(outcomes, ["ok 3"]);
	assert.equal(host.cancelGroup("typed:1"), false);
});

test("queries are on the instance, and query and apply are typed by the spec", () => {
	const tallySpec = component({
		name: "Tally",
		model: Schema.Struct({ count: new NumberType() }),
		meta: { "https://example.com/card": { title: "Tally" } },
	}).make({
		queries: {
			double(): number {
				return this.count * 2;
			},
			plus(n: number): number {
				return this.count + n;
			},
		},
		on: {
			add: new PureChange<unknown, { amount: number }>((draft, args) => {
				(draft as { count: number }).count += args.amount;
			}),
		},
	});
	const tally = tallySpec.make({ count: 3 });
	// One that takes nothing is read; one that takes something is called.
	same<(typeof tally)["double"], number>(true);
	same<(typeof tally)["plus"], (n: number) => number>(true);
	const doubled: number = query(tally, "double");
	const more: number = query(tally, "plus", 4);
	assert.deepEqual([doubled, more, tally.double], [6, 7, 6]);
	const after = apply(tally, "add", { amount: 4 });
	same<typeof after, typeof tally>(true);
	assert.equal(after.count, 7);
	// @ts-expect-error: Tally handles no "remove".
	assert.throws(() => apply(tally, "remove"));
	// @ts-expect-error: add takes an amount, a number.
	apply(tally, "add", { amount: "4" });
	assert.deepEqual(tallySpec.metaFor("https://example.com/card"), { title: "Tally" });
});

test("a handler does anything, and each kind says what its function takes", () => {
	const doneSpec = component({
		name: "Done",
		model: Schema.Struct({ final: new NumberType() }),
	}).make();
	const spec = component({
		name: "Running",
		model: Schema.Struct({ count: new NumberType() }),
	}).make({
		on: {
			// A MessageHandler may do anything: what its function returns takes the component's place.
			finish: new MessageHandler<{ count: number }>((draft) =>
				doneSpec.make({ final: draft.count }),
			),
			add: new MessageHandler<{ count: number }, { amount: number }>((draft, args) => {
				draft.count += args.amount;
			}),
			set: new Change<{ count: number }, { to: number }>((draft, args) => {
				draft.count = args.to;
			}),
			swap: new Replace<{ readonly count: number }>((instance) =>
				instance.count === 0 ? undefined : doneSpec.make({ final: instance.count }),
			),
		},
	});
	// The args of each are the ones its handler says.
	const set: Extract<MessageOf<typeof spec>, { name: "set" }>["args"] = { to: 2 };
	const add: Extract<MessageOf<typeof spec>, { name: "add" }>["args"] = { amount: 2 };
	const running = spec.make({ count: 1 });
	const handle = (name: string, args: unknown): unknown =>
		spec.handlerFor(name)?.handle(running, new Path(), args, null as never);
	assert.equal((handle("set", set) as typeof running).count, 2);
	assert.equal((handle("add", add) as typeof running).count, 3);
	assert.equal(infoOf(handle("finish", {}))?.isOf(doneSpec), true);
	assert.equal(infoOf(handle("swap", {}))?.isOf(doneSpec), true);
	const kinds: Handles[] = [new Change(() => {}), new Replace(() => {}), new PureChange(() => {})];
	assert.ok(kinds.every((kind) => kind instanceof MessageHandler));
});

test("a call in a view is checked: the component has a function of that name", () => {
	const { div, span } = html.tags;
	const priceSpec = component({
		name: "Price",
		model: Schema.Struct({ amount: new NumberType(), rate: new NumberType() }),
	}).make({
		queries: {
			withTax(): number {
				return this.amount * (1 + this.rate);
			},
			times(quantity: number): number {
				return this.amount * quantity;
			},
		},
	});
	const target = new TextTarget();
	target.define(priceSpec, {
		main: div({}, span({}, new Field("withTax")), span({}, new Call("times", new Field("rate")))),
	});
	target.render(priceSpec.make({ amount: 10, rate: 0.5 }));
	assert.equal(target.text, "<div><span>15</span><span>5</span></div>");
	target.define(priceSpec, {
		// @ts-expect-error a price has nothing called tiems to call
		main: div({}, new Call("tiems", 2)),
	});
	target.define(priceSpec, {
		// @ts-expect-error amount is a field, not something to call
		main: div({}, new Call("amount")),
	});
	target.define(priceSpec, {
		// @ts-expect-error what a call is given is read from the component too
		main: div({}, new Call("times", new Field("rat"))),
	});
});

test("the messages a declaration says type the handlers, every one and no other", () => {
	const Count = Schema.Struct({ many: Schema.Int });
	const Msg = messages({ Took: Count, Baked: Count, Typed: { text: Schema.String }, Reset: {} });
	const Jar = component({
		name: "Jar",
		model: Schema.Struct({ cookies: Schema.Int, note: Schema.String }),
		messages: Msg,
	});
	const jarSpec = Jar.make({
		on: {
			Took: (draft, args) => {
				same<typeof args, { many: number }>(true);
				draft.cookies -= args.many;
			},
			Baked: {
				run: (draft, { many }) => {
					draft.cookies += many;
				},
				pre: (jar, { many }) => jar.cookies + many <= 6,
			},
			Typed: (draft, { text }) => {
				same<typeof text, string>(true);
				draft.note = text;
			},
			Reset: (draft) => {
				draft.cookies = 0;
			},
		},
	});
	// What the spec handles is what the declaration said, each with its args.
	type JarMessage = MessageOf<typeof jarSpec>;
	same<Extract<JarMessage, { name: "Took" }>["args"], { many: number }>(true);
	same<Extract<JarMessage, { name: "Typed" }>["args"], { text: string }>(true);
	same<JarMessage["name"], "Took" | "Baked" | "Typed" | "Reset">(true);
	const host = new Host(jarSpec.make({ cookies: 3 }));
	host.send(new Path(), Msg.Took({ many: 1 }));
	host.send(new Path(), Msg.Typed({ text: "one less" }));
	host.turn();
	assert.deepEqual([host.root.cookies, host.root.note], [2, "one less"]);

	// How far a field goes is said on its type: a level that isn't one doesn't compile.
	Schema.String.annotate({ "tutuca/sync": "local" });
	// @ts-expect-error no such level
	Schema.String.annotate({ "tutuca/sync": "locl" });
	// A message's args are those of its shape.
	same<ReturnType<typeof Msg.Took>["args"], { many: number }>(true);
	same<ReturnType<typeof Msg.Took>["name"], "Took">(true);
	assert.deepEqual(Msg.Reset().args, {});
	// @ts-expect-error many is a number
	assert.throws(() => Msg.Took({ many: "1" }));
	// @ts-expect-error Took takes its args
	assert.throws(() => Msg.Took());
	// @ts-expect-error Typed takes a text, not a many
	assert.throws(() => Msg.Typed({ many: 1 }));
	// A send for a view takes each arg as its shape says, or something read later.
	assert.equal(Msg.Typed.with({ text: new EventArg("value") }).name, "Typed");
	// @ts-expect-error text is a string, or read later
	Msg.Typed.with({ text: 3 });

	assert.throws(() =>
		// @ts-expect-error Reset isn't handled: every message the declaration says is
		Jar.make({ on: { Took: () => {}, Baked: () => {}, Typed: () => {} } }),
	);
	assert.throws(() =>
		Jar.make({
			on: {
				Took: () => {},
				Baked: () => {},
				Typed: () => {},
				Reset: () => {},
				// @ts-expect-error the declaration says no Stole
				Stole: () => {},
			},
		}),
	);
	Jar.make({
		on: {
			// @ts-expect-error many is a number: it has no length
			Took: (_draft, { many }) => String(many.length),
			Baked: () => {},
			Typed: () => {},
			Reset: () => {},
		},
	});
	// One that says no messages takes what is written, as each handler says it.
	const looseSpec = component({ name: "Loose", model: Schema.Struct({ count: Schema.Int }) }).make({
		on: {
			add: (draft, args: { by: number }) => {
				draft.count += args.by;
			},
		},
	});
	same<MessageOf<typeof looseSpec>, { name: "add"; args: { by: number } }>(true);
});

test("what a declaration uses types its handlers' context and its answers", () => {
	const SaveJar = ask("jar/Save", {
		args: { cookies: Schema.Int },
		success: Schema.Struct({ at: Schema.Number }),
		error: Schema.Struct({ reason: Schema.String }),
	});
	const Msg = messages({ Took: { many: Schema.Int } });
	const Jar = component({
		name: "Jar",
		model: Schema.Struct({ cookies: Schema.Int, saved: Schema.String }),
		messages: Msg,
		uses: {
			save: SaveJar,
			log: uses.message("Logged", { text: Schema.String }),
			took: Msg.Took,
			Lid: uses.component("Lid", { optional: true }),
			theme: uses.provided("theme", Schema.Literals(["light", "dark"])),
		},
	});
	const jarSpec = Jar.make({
		on: {
			Took: (draft, { many }, ctx) => {
				draft.cookies -= many;
				// A message it sends to someone it doesn't know: of the shape it said.
				const logged = ctx.uses.log({ text: "took" });
				same<(typeof logged)["args"], { text: string }>(true);
				same<ReturnType<typeof ctx.uses.took>["name"], "Took">(true);
				// An ask is asked with what it says it takes.
				ctx.uses.save({ cookies: draft.cookies });
				same<typeof ctx.uses.Lid, UsedComponent | null>(true);
				same<typeof ctx.uses.theme, "light" | "dark">(true);
				if (many > 100) {
					// @ts-expect-error cookies is a number
					ctx.uses.save({ cookies: "all" });
					// @ts-expect-error text is a string
					ctx.uses.log({ text: 3 });
					// @ts-expect-error the declaration uses no such thing
					ctx.uses.sav({ cookies: 1 });
				}
			},
		},
		answers: {
			save: {
				// What comes of it is what the ask says.
				ok: (draft, value) => {
					same<typeof value, { at: number }>(true);
					draft.saved = `at ${value.at}`;
				},
				error: (draft, { reason }) => {
					same<typeof reason, string>(true);
					draft.saved = reason;
				},
			},
		},
	});
	assert.deepEqual(Object.keys(jarSpec.uses), ["save", "log", "took", "Lid", "theme"]);
	assert.equal(jarSpec.asks["jar/Save"], SaveJar);
});

test("a view as a function reads the model the declaration says, and no other name", () => {
	const Msg = messages({ Took: { many: Schema.Int }, Typed: { text: Schema.String } });
	const Jar = component({
		name: "Jar",
		model: Schema.Struct({
			cookies: Schema.Int,
			tags: Schema.Array(Schema.String),
			at: Schema.Struct({ x: Schema.Number, marks: Schema.Array(Schema.String) }),
			crumbs: Schema.Array(Schema.Struct({ size: Schema.Number })),
		}),
		messages: Msg,
		queries: { isEmpty: Schema.Boolean },
		uses: { log: uses.message("Logged", { text: Schema.String }) },
	});
	const jarSpec = Jar.make({
		queries: {
			get isEmpty(): boolean {
				return this.cookies === 0;
			},
		},
		on: { Took: () => {}, Typed: () => {} },
		view: (h, m) => {
			same<ReturnType<(typeof m.cookies)["eval"]>, number>(true);
			same<ReturnType<(typeof m.at.x)["eval"]>, number>(true);
			same<ReturnType<(typeof m.at.marks)["eval"]>, string[]>(true);
			same<ReturnType<(typeof m.isEmpty)["eval"]>, boolean>(true);
			// What the types refuse is refused as the view is made, too: not read here.
			const refused = () => {
				// @ts-expect-error the model has no cookeis
				m.cookeis;
				// @ts-expect-error nor its struct a z
				m.at.z;
				// @ts-expect-error what a struct holds is read as a property: a list in one has no each
				m.at.marks.each(() => null);
				// @ts-expect-error the declaration uses no lgo
				h.uses.lgo;
			};
			same<typeof refused, () => void>(true);
			return h.section(
				h.p(m.cookies, " at ", m.at.x),
				h.ul(
					m.tags.each((tag, index) => {
						same<ReturnType<(typeof tag)["eval"]>, string>(true);
						same<ReturnType<(typeof index)["eval"]>, number>(true);
						return h.li(index, tag);
					}),
				),
				h.ul(m.crumbs.each((crumb) => h.li(crumb.size))),
				h.button({ "on:click": Msg.Took({ many: 1 }) }, "Take"),
				h.input({ "on:input": Msg.Typed.with({ text: h.event.value }) }),
				h.input({ "on:change": h.uses.log.with({ text: h.event.value }) }),
				h.if(m.isEmpty, h.span("none")),
			);
		},
	});
	const target = defineViews(new TextTarget("dom"), jarSpec);
	target.render(jarSpec.make({ cookies: 2, tags: ["a"], crumbs: [{ size: 1 }] }));
	assert.match(target.text, /^<section><p>2 at 0<\/p><ul><li>0a<\/li><\/ul><ul><li>1<\/li>/);
});

test("the loops and locals a declaration says type their hooks and their bodies", () => {
	const List = component({
		name: "List",
		model: Schema.Struct({
			items: Schema.Array(Schema.Struct({ title: Schema.String, size: Schema.Number })),
			byDay: Schema.Record(Schema.String, Schema.Number),
		}),
		loops: { big: { of: "items", locals: { isLast: Schema.Boolean } }, days: "byDay" },
		locals: { totals: { total: Schema.Number } },
	});
	const listSpec = List.make({
		loops: {
			big: {
				// The item is of what the loop is of, with nothing to annotate.
				filter: (list, item, index) => {
					same<typeof item, { title: string; size: number }>(true);
					same<typeof index, number>(true);
					return item.size > 1 && list.items.length > 0;
				},
				enrich: (list, _item, index) => ({ isLast: index === list.items.length - 1 }),
			},
			days: {
				filter: (_list, count, day) => {
					same<typeof count, number>(true);
					same<typeof day, string>(true);
					return count > 0;
				},
			},
		},
		locals: { totals: (list) => ({ total: list.items.length }) },
		view: (h) => {
			const refused = () => {
				// @ts-expect-error the declaration says no loop bgi
				h.loop.bgi;
				// @ts-expect-error nor locals totlas
				h.locals.totlas;
			};
			same<typeof refused, () => void>(true);
			return h.div(
				h.ul(
					h.loop.big.each((item, index, locals) => {
						same<ReturnType<(typeof item.title)["eval"]>, string>(true);
						same<ReturnType<(typeof index)["eval"]>, number>(true);
						same<ReturnType<(typeof locals.isLast)["eval"]>, boolean>(true);
						// @ts-expect-error an item has no titel
						const typo = () => item.titel;
						same<typeof typo extends () => unknown ? true : false, true>(true);
						return h.li(item.title, h.if(locals.isLast, "!"));
					}),
				),
				h.ul(h.loop.days.each((count, day) => h.li(day, count))),
				h.locals.totals((locals) => {
					same<ReturnType<(typeof locals.total)["eval"]>, number>(true);
					return h.p(locals.total);
				}),
			);
		},
	});
	const target = defineViews(new TextTarget("dom"), listSpec);
	target.render(
		listSpec.make({
			items: [
				{ title: "a", size: 1 },
				{ title: "b", size: 2 },
			],
			byDay: { mon: 1, tue: 0 },
		}),
	);
	assert.equal(target.text, "<div><ul><li>b!</li></ul><ul><li>mon1</li></ul><p>2</p></div>");
});
