import assert from "node:assert/strict";
import { test } from "node:test";
import { AnswerHandler, Ask } from "../src/ask.js";
import {
	AnyComponentType,
	ComponentScope,
	ComponentType,
	ComponentSpec as CoreComponentSpec,
	isComponent,
} from "../src/component.js";
import {
	apply,
	brokenInvariants,
	Change,
	ComponentSpec,
	Contract,
	ContractError,
	canApply,
	canSend,
	MakeContext,
	NamedComponentType,
	PureChange,
	Query,
	query,
	Replace,
	watch,
} from "../src/extra/component.js";
import { describe } from "../src/extra/describe.js";
import {
	ArrayType,
	LessThanOrEqualTo,
	NoDefaultError,
	NumberType,
	StringType,
	StructType,
} from "../src/extra/schema.js";
import { MessageHandler } from "../src/handler.js";
import { Host } from "../src/host.js";
import { Message } from "../src/message.js";
import { AbstractPath, FieldStep, Path } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { message } from "../src/porcelain/message.js";
import { abstractPath, path } from "../src/porcelain/path.js";
import { Schema } from "../src/porcelain/schema.js";
import { infoOf } from "../src/record.js";
import { HandlerContext } from "../src/tasks.js";

// The specs of these tests have their handlers written short: each function is wrapped as
// whoever writes one out would, in a `Change` for the complete spec and a `MessageHandler` for
// `component`'s.
const wrapWith = (Kind) => (handlers) =>
	Object.fromEntries(
		Object.entries(handlers).map(([name, handler]) => [
			name,
			typeof handler === "function" ? new Kind(handler) : handler,
		]),
	);
const specWith =
	(Spec, Kind) =>
	(name, { on = {}, answers = [], ...sections } = {}) =>
		new Spec(name, {
			...sections,
			on: wrapWith(Kind)(on),
			answers: answers.map(({ ask, handlers }) => new AnswerHandler(ask, wrapWith(Kind)(handlers))),
		});
const completeSpec = specWith(ComponentSpec, Change);
const coreSpec = specWith(CoreComponentSpec, MessageHandler);

const amountArgs = new StructType({ amount: new NumberType() });

const counterSpec = completeSpec("Counter", {
	fields: { count: new NumberType() },
	queries: {
		double: new Query(
			function () {
				return this.count * 2;
			},
			{ returns: new NumberType() },
		),
		plus: new Query(
			function (n) {
				return this.count + n;
			},
			{
				args: [new NumberType()],
				returns: new NumberType({ checks: [new LessThanOrEqualTo(50)] }),
			},
		),
		half() {
			return this.count / 2;
		},
	},
	invariants: {
		small() {
			return this.count < 100;
		},
	},
	messages: { add: amountArgs, grow: null, inc: null, reset: null, finish: null },
	on: {
		add: new Contract(
			new PureChange((draft, args) => {
				draft.count += args.amount;
			}),
			{
				pre: (counter, args) => counter.count + args.amount >= 0,
				why: (counter, args) => `${counter.count} + ${args.amount} is negative`,
				post: (before, after, args) => after.count === before.count + args.amount,
			},
		),
		grow: new Contract(
			new PureChange((draft) => {
				draft.count -= 1;
			}),
			{ post: (before, after) => after.count > before.count },
		),
		inc: new Contract(
			new Change((draft) => {
				draft.count += 1;
			}),
			{ pre: (counter) => counter.count < 3, why: "it stops at 3" },
		),
		reset: (draft) => {
			draft.count = 0;
		},
		finish: new Contract(new Replace((counter) => counterSpec.make({ count: counter.count * 10 }))),
	},
});

const codeOf = (run) => {
	try {
		run();
	} catch (error) {
		assert.ok(error instanceof ContractError, String(error));
		return error.code;
	}
	return null;
};

test("the complete spec is component's: a component, with its queries read and called", () => {
	assert.ok(counterSpec instanceof CoreComponentSpec);
	const counter = counterSpec.make({ count: 3 });
	assert.equal(isComponent(counter), true);
	assert.deepEqual([counter.double, counter.plus(1), counter.half], [6, 4, 1.5]);
	assert.equal(typeof counterSpec.queryFor("double"), "function");
});

test("apply: args, pre and post are checked, and what broke is thrown", () => {
	const counter = counterSpec.make({ count: 3 });
	assert.equal(apply(counter, "add", { amount: 2 }).count, 5);
	assert.equal(
		codeOf(() => apply(counter, "add", { amount: "2" })),
		"args",
	);
	assert.equal(
		codeOf(() => apply(counter, "add", {})),
		"args",
	);
	assert.equal(
		codeOf(() => apply(counter, "add", { amount: -5 })),
		"pre",
	);
	assert.equal(
		codeOf(() => apply(counter, "grow")),
		"post",
	);
	assert.equal(
		codeOf(() => apply(counter, "nope")),
		"unknown",
	);
	assert.equal(
		codeOf(() => apply(counter, "reset")),
		"not-pure",
	);
	assert.equal(
		codeOf(() => apply({ count: 3 }, "add")),
		"not-component",
	);
	// A contract is what it is around: around what isn't pure, it can't be applied.
	assert.equal(canApply(counter, "add"), true);
	assert.equal(canApply(counter, "inc"), false);
	assert.equal(
		codeOf(() => apply(counter, "inc")),
		"not-pure",
	);
});

test("a ContractError says the component, the operation, what broke and why", () => {
	const counter = counterSpec.make({ count: 3 });
	assert.throws(
		() => apply(counter, "add", { amount: -5 }),
		(error) => {
			assert.equal(error.name, "ContractError");
			assert.equal(error.message, "Counter.add: pre (3 + -5 is negative)");
			assert.deepEqual(
				[error.component, error.operation, error.issues, error.detail],
				["Counter", "add", ["pre"], "3 + -5 is negative"],
			);
			return true;
		},
	);
});

test("apply checks the invariants of what it gives, and leaves a draft's for later", () => {
	const counter = counterSpec.make({ count: 90 });
	assert.equal(
		codeOf(() => apply(counter, "add", { amount: 20 })),
		"invariant:small",
	);
	assert.deepEqual(brokenInvariants(counter), []);
	// A new instance that breaks one isn't made: one made again from what was written down is.
	assert.equal(
		codeOf(() => counterSpec.make({ count: 200 })),
		"invariant:small",
	);
	assert.deepEqual(brokenInvariants(counterSpec.remake({ count: 200 })), ["small"]);
	// Applied by the handler itself, nothing knows of invariants.
	assert.equal(counterSpec.handlerFor("add").applyTo(counter, { amount: 20 }).count, 110);
	// In a change under way, the contract is checked and the invariants aren't yet.
	const boardSpec = completeSpec("Board", {
		fields: { counters: new ArrayType(new ComponentType(counterSpec)) },
		on: {
			swing: new PureChange((draft, args) => {
				for (const counter of draft.counters) {
					apply(counter, "add", { amount: 500 });
					apply(counter, "add", { amount: args.back });
				}
			}),
		},
	});
	const board = boardSpec.make({ counters: [counter] });
	assert.equal(apply(board, "swing", { back: -500 }).counters[0].count, 90);
	assert.equal(
		codeOf(() => apply(board, "swing", { back: -1000 })),
		"pre",
	);
	// An invariant that throws doesn't hold.
	const brittleSpec = completeSpec("Brittle", {
		invariants: {
			fine: () => true,
			broken: () => {
				throw new Error("no");
			},
		},
	});
	assert.deepEqual(brokenInvariants(brittleSpec.remake()), ["broken"]);
});

test("make: a new instance that breaks an invariant isn't made", () => {
	// A value its type refuses takes the default, and the defaults together may be refused.
	const rangeSpec = completeSpec("Range", {
		fields: {
			from: new NumberType({ annotations: { default: 5 } }),
			to: new NumberType({ annotations: { default: 10 } }),
		},
		invariants: {
			ordered() {
				return this.from <= this.to;
			},
		},
	});
	assert.equal(rangeSpec.make({ from: 1, to: 2 }).to, 2);
	assert.equal(rangeSpec.make().from, 5);
	// `to` isn't a number, so it is 10: with a `from` of 20 that is no range.
	const error = (() => {
		try {
			rangeSpec.make({ from: 20, to: "30" });
		} catch (thrown) {
			return thrown;
		}
	})();
	assert.ok(error instanceof ContractError);
	assert.equal(error.message, "Range.make: invariant:ordered");
	assert.deepEqual(error.issues, ["invariant:ordered"]);
	// What `init` leaves is checked too.
	const spoiledSpec = completeSpec("Spoiled", {
		fields: { count: new NumberType() },
		init: (draft) => {
			draft.count = -1;
		},
		invariants: { positive: (it) => it.count >= 0 },
	});
	assert.equal(
		codeOf(() => spoiledSpec.make()),
		"invariant:positive",
	);
	// Made again from what was written down, nothing is checked: that is `extra/checks`'s.
	assert.equal(rangeSpec.remake({ from: 20, to: 10 }).from, 20);
});

test("query: a Query's args and what it gives are checked", () => {
	const counter = counterSpec.make({ count: 3 });
	assert.equal(query(counter, "double"), 6);
	assert.equal(query(counter, "plus", 4), 7);
	assert.equal(query(counter, "half"), 1.5);
	assert.equal(
		codeOf(() => query(counter, "plus", "4")),
		"arg:0",
	);
	assert.equal(
		codeOf(() => query(counter, "plus")),
		"arg:0",
	);
	assert.equal(
		codeOf(() => query(counter, "plus", 1, 2)),
		"args",
	);
	assert.equal(
		codeOf(() => query(counter, "plus", 60)),
		"returns",
	);
	assert.equal(
		codeOf(() => query(counter, "nope")),
		"unknown",
	);
	assert.equal(
		codeOf(() => query(null, "double")),
		"not-component",
	);
});

test("delivered: a broken contract is thrown with no one listening", () => {
	const host = new Host(counterSpec.make({ count: 3 }));
	host.send(new Path(), new Message("inc"));
	assert.throws(() => host.turn(), /Counter\.inc: pre \(it stops at 3\)/);
	assert.equal(host.root.count, 3);
});

test("delivered: whoever listens to the host is told, and the message changes nothing", () => {
	const host = new Host(counterSpec.make({ count: 3 }));
	const told = [];
	const stop = watch(host, {
		broken: (error, path) => told.push(`${error.code} ${error.operation} ${path}`),
	});
	host.send(new Path(), new Message("inc"));
	host.send(new Path(), new Message("add", { amount: "x" }));
	host.send(new Path(), new Message("grow"));
	host.send(new Path(), new Message("add", { amount: 4 }));
	host.turn();
	assert.deepEqual(told, ["pre inc ·", "args add ·", "post grow ·"]);
	assert.equal(host.root.count, 7);
	// A replace in a contract is still a replace.
	host.send(new Path(), new Message("finish"));
	host.turn();
	assert.equal(host.root.count, 70);
	stop();
	host.send(new Path(), new Message("inc"));
	assert.throws(() => host.turn(), ContractError);
});

test("describe: what a spec offers, with no state", () => {
	const contract = describe(counterSpec);
	assert.equal(contract.name, "Counter");
	assert.deepEqual(
		contract.messages.map((message) => [message.name, message.pure, message.replace]),
		[
			["add", true, false],
			["grow", true, false],
			["inc", false, false],
			["reset", false, false],
			["finish", false, true],
		],
	);
	assert.equal(contract.messages[0].args, amountArgs);
	assert.equal(contract.messages[3].args, null);
	assert.deepEqual(
		contract.queries.map((said) => [said.name, said.args?.length ?? null, said.returns !== null]),
		[
			["double", 0, true],
			["plus", 1, true],
			["half", null, false],
		],
	);
	assert.deepEqual(contract.invariants, ["small"]);
	assert.deepEqual(contract.implements, []);
});

test("component's own specs are read the same: nothing typed, nothing that must hold", () => {
	const plainSpec = coreSpec("Plain", {
		fields: { count: new NumberType() },
		queries: {
			double() {
				return this.count * 2;
			},
		},
		on: {
			add: new PureChange((draft, args) => {
				draft.count += args.amount;
			}),
			inc: (draft) => {
				draft.count += 1;
			},
		},
	});
	const plain = plainSpec.make({ count: 2 });
	assert.equal(apply(plain, "add", { amount: "x" }).count, "2x");
	assert.equal(
		codeOf(() => apply(plain, "inc")),
		"not-pure",
	);
	assert.equal(query(plain, "double"), 4);
	assert.deepEqual(brokenInvariants(plain), []);
	assert.deepEqual(describe(plainSpec).invariants, []);
	assert.deepEqual(describe(plainSpec).messages[0], {
		name: "add",
		pure: true,
		replace: false,
		args: null,
		emits: null,
	});
});

test("a Query is a function, and a contract is around a handler", () => {
	assert.throws(() => new Query(3), /A Query is a function/);
	assert.throws(() => new Contract(() => {}), /A Contract is around a handler/);
	const contract = new Contract(
		new Change((draft) => {
			draft.count = 1;
		}),
	);
	assert.equal(contract.isReplace, false);
	assert.equal(contract.applyTo, undefined);
});

// The kinds of handler, as they were when they were component's own.

const tallySpec = completeSpec("Tally", {
	fields: { count: new NumberType() },
	on: {
		add: new PureChange((draft, args) => {
			draft.count += args.amount;
		}),
		inc: (draft) => {
			draft.count += 1;
		},
		set: new Change((draft, args) => {
			draft.count = args.to;
		}),
	},
});

test("the kinds are handlers, and a spec takes a handler: a function is written as its kind", () => {
	assert.ok(tallySpec.handlerFor("inc") instanceof Change);
	assert.ok(tallySpec.handlerFor("add") instanceof PureChange);
	for (const kind of [Change, Replace, PureChange])
		assert.ok(new kind(() => {}) instanceof MessageHandler);
	// Neither spec wraps a function: which kind it is, is for whoever writes it to say.
	const refused = /inc is handled by .*MessageHandler.* not by a function/;
	assert.throws(() => new ComponentSpec("Bare", { on: { inc() {} } }), refused);
	assert.throws(() => new CoreComponentSpec("Bare", { on: { inc() {} } }), refused);
	const ask = new Ask("price");
	assert.throws(
		() => new ComponentSpec("Asker", { answers: [new AnswerHandler(ask, { ok() {} })] }),
		/price\.ok is handled by a MessageHandler, not by a function/,
	);
});

test("a change handles a message by changing a draft: what its function returns is nothing", () => {
	const tally = tallySpec.make({ count: 2 });
	const after = tallySpec.handlerFor("set").handle(tally, new Path(), { to: 5 }, null);
	assert.equal(after.count, 5);
	assert.equal(tally.count, 2);
	assert.equal(infoOf(after), infoOf(tally));
	const returning = new Change((draft) => draft.count++);
	assert.equal(returning.handle(tally, new Path(), {}, null).count, 3);
	// Under component's MessageHandler, what it returns is to take the component's place: a number can't.
	assert.throws(
		() => new MessageHandler(returning.run).handle(tally, new Path(), {}, null),
		/A handler returns the component that takes this one's place, or nothing/,
	);
});

test("a replace handles a message by returning what takes the component's place", () => {
	const doneSpec = completeSpec("Done", {
		fields: { final: new NumberType() },
	});
	const spec = completeSpec("Running", {
		fields: { count: new NumberType() },
		on: {
			finish: new Replace((instance) => doneSpec.make({ final: instance.count })),
			reset: new Replace((instance) => (instance.count === 0 ? instance : spec.make())),
			ignore: new Replace(() => {}),
			broken: new Replace(() => 42),
		},
	});
	const running = spec.make({ count: 3 });
	const done = spec.handlerFor("finish").handle(running, new Path(), {}, null);
	assert.equal(infoOf(done).isOf(doneSpec), true);
	assert.equal(done.final, 3);

	// Another of the same spec: a new instance, with a new id.
	const fresh = spec.handlerFor("reset").handle(running, new Path(), {}, null);
	assert.equal(fresh.count, 0);
	assert.equal(infoOf(fresh).sameAs(infoOf(running)), false);

	// The instance itself, or nothing: no change.
	assert.equal(spec.handlerFor("reset").handle(fresh, new Path(), {}, null), fresh);
	assert.equal(spec.handlerFor("ignore").handle(running, new Path(), {}, null), running);
	assert.throws(() => spec.handlerFor("broken").handle(running, new Path(), {}, null), TypeError);
});

test("apply: a pure message, with no host, gives the component after it", () => {
	const tally = tallySpec.make({ count: 3 });
	const after = apply(tally, "add", { amount: 4 });
	assert.equal(after.count, 7);
	assert.equal(tally.count, 3);
	assert.ok(infoOf(after).sameAs(infoOf(tally)));
	assert.equal(apply(tally, "add", { amount: 0 }), tally);
	assert.equal(canApply(tally, "add"), true);
	assert.equal(canApply(tally, "inc"), false);
	assert.equal(canApply(tally, "nope"), false);
	assert.equal(
		codeOf(() => apply(tally, "inc")),
		"not-pure",
	);
	assert.equal(
		codeOf(() => apply(tally, "nope")),
		"unknown",
	);
	assert.equal(
		codeOf(() => apply({ count: 3 }, "add")),
		"not-component",
	);
});

test("apply on a draft changes it there: a holder changes what it holds by its messages", () => {
	const boardSpec = completeSpec("Board", {
		fields: { tallies: new ArrayType(new ComponentType(tallySpec)) },
		queries: {
			total() {
				return this.tallies.reduce((sum, tally) => sum + tally.count, 0);
			},
		},
		on: {
			addToAll: new PureChange((draft, args) => {
				for (const tally of draft.tallies) apply(tally, "add", args);
				// A query of a draft reads what it holds so far.
				draft.tallies[0].count += query(draft, "total");
			}),
		},
	});
	const board = boardSpec.make({ tallies: [tallySpec.make({ count: 1 }), tallySpec.make()] });
	const after = apply(board, "addToAll", { amount: 10 });
	assert.deepEqual(
		after.tallies.map((tally) => tally.count),
		[32, 10],
	);
	assert.equal(board.total, 1);
	assert.ok(infoOf(after.tallies[1]).sameAs(infoOf(board.tallies[1])));
});

test("a pure change handles a delivered message as a change does, and can only make", () => {
	const handler = tallySpec.handlerFor("add");
	const after = handler.handle(tallySpec.make({ count: 2 }), new Path(), { amount: 5 }, null);
	assert.equal(after.count, 7);
	const scope = new ComponentScope("app");
	scope.registerComponent(tallySpec);
	const seen = [];
	const pairSpec = scope.registerComponent(
		completeSpec("Pair", {
			fields: { tallies: new ArrayType(new ComponentType(tallySpec)) },
			on: {
				grow: new PureChange((draft, _args, context) => {
					seen.push(context);
					draft.tallies.push(context.make(tallySpec, { count: 9 }));
				}),
			},
		}),
	);
	const pair = apply(scope.make(pairSpec), "grow");
	assert.equal(pair.tallies[0].count, 9);
	assert.equal(infoOf(pair.tallies[0]).scope, scope);
	assert.ok(seen[0] instanceof MakeContext);
	assert.deepEqual(Object.keys(seen[0]), ["scope"]);
	// Made in no scope, it has nowhere to make in.
	assert.throws(() => apply(pairSpec.make(), "grow"), /the component was made in no scope/);
});

// A function that keeps to a kind's rule does under the kind what it does under a MessageHandler.
const sameUnder = (Kind, run, { args = {}, context = null, make }) => {
	const holderSpec = coreSpec("Holder", {
		fields: { held: new AnyComponentType(), n: new NumberType() },
	});
	const plainOf = (value) => JSON.parse(JSON.stringify(value));
	for (const path of [new Path(), new Path([new FieldStep("held")])]) {
		const component = make();
		const root = path.isRoot ? component : holderSpec.make({ held: component });
		const strict = new Kind(run).handle(root, path, args, context);
		const relaxed = new MessageHandler(run).handle(root, path, args, context);
		assert.deepEqual(plainOf(relaxed), plainOf(strict));
		const [strictAt, relaxedAt] = [path.getIn(strict), path.getIn(relaxed)];
		assert.equal(infoOf(relaxedAt).spec, infoOf(strictAt).spec);
		assert.equal(Object.isFrozen(relaxedAt), true);
		// What didn't change is the very same, under both.
		assert.equal(relaxed === root, strict === root);
		assert.equal(relaxedAt === component, strictAt === component);
		assert.equal(infoOf(relaxed).sameAs(infoOf(root)), infoOf(strict).sameAs(infoOf(root)));
	}
};

test("what keeps to a kind's rule does the same under a MessageHandler", () => {
	const scope = new ComponentScope("app");
	scope.registerComponent(tallySpec);
	const boardSpec = scope.registerComponent(
		completeSpec("Board", {
			fields: { tallies: new ArrayType(new ComponentType(tallySpec)), picked: new NumberType() },
		}),
	);
	const make = () =>
		scope.make(boardSpec, {
			tallies: [scope.make(tallySpec, { count: 1 }), scope.make(tallySpec)],
		});

	// Changes: they change the draft and return nothing.
	const changes = [
		(draft, args) => {
			draft.picked = args.index;
		},
		(draft) => {
			draft.tallies[1].count += 5;
			draft.tallies.reverse();
		},
		(draft, args) => {
			draft.tallies.splice(args.index, 1);
		},
		() => {},
	];
	for (const run of changes) sameUnder(Change, run, { args: { index: 1 }, make });

	// Replaces: they change nothing, and return a component or nothing.
	const replaces = [
		() => tallySpec.remake({ count: 9 }),
		(instance, args) => instance.tallies[args.index],
		(instance) => instance,
		() => {},
		(instance) => (instance.picked === 0 ? undefined : instance.tallies[0]),
	];
	for (const run of replaces) sameUnder(Replace, run, { args: { index: 1 }, make });

	// Pure changes: changes that use nothing of the context but make. The context a host hands
	// has it too.
	const pureChanges = [
		(draft, args) => {
			draft.tallies[args.index].count += 2;
		},
		(draft, _args, context) => {
			draft.picked = context.make(tallySpec, { count: 4 }).count;
		},
	];
	const context = new HandlerContext(new Host(make()), new Path(), null, null, null, scope);
	for (const run of pureChanges) sameUnder(PureChange, run, { args: { index: 1 }, context, make });
});

test("delivered by a host: the same messages, under the kinds and under a MessageHandler", () => {
	const sections = (wrap) => ({
		fields: { count: new NumberType(), log: new ArrayType(new NumberType()) },
		on: {
			inc: wrap(Change, (draft) => {
				draft.count += 1;
			}),
			add: wrap(PureChange, (draft, args) => {
				draft.count += args.amount;
			}),
			// Sends to itself: a change may use all of its context.
			twice: wrap(Change, (draft, _args, context) => {
				draft.log.push(draft.count);
				context.sendAt(new AbstractPath(), new Message("inc"));
				context.sendAt(new AbstractPath(), new Message("inc"));
			}),
			restart: wrap(Replace, (instance, _args, context) =>
				instance.count === 0 ? undefined : context.make(instance.count > 100 ? "Big" : "Small"),
			),
		},
	});
	const run = (Spec, wrap) => {
		const scope = new ComponentScope("app");
		const small = scope.registerComponent(new Spec("Small", sections(wrap)));
		scope.registerComponent(new Spec("Big", sections(wrap)));
		const host = new Host(scope.make(small), { scope });
		const seen = [];
		for (const [name, args] of [
			["restart", {}],
			["inc", {}],
			["add", { amount: 4 }],
			["twice", {}],
			["nope", {}],
			["restart", {}],
			["add", { amount: 200 }],
			["twice", {}],
			["restart", {}],
		]) {
			host.send(new Path(), new Message(name, args));
			host.turn();
			seen.push([infoOf(host.root).specName, host.root.count, [...host.root.log]]);
		}
		return seen;
	};
	const strict = run(ComponentSpec, (Kind, fn) => new Kind(fn));
	const relaxed = run(CoreComponentSpec, (_Kind, fn) => new MessageHandler(fn));
	assert.deepEqual(relaxed, strict);
	assert.deepEqual(relaxed.at(-1), ["Big", 0, []]);
	assert.deepEqual(relaxed[3], ["Small", 7, [5]]);
});

test("emits: what a handler may send, by the way it is sent", () => {
	const now = new Ask("now");
	const told = [];
	const makeHost = (emits) => {
		const spec = component({
			name: "Sender",
			model: Schema.Struct({ count: new NumberType() }),
		}).make({
			on: {
				go: {
					run: (draft, args, context) => {
						draft.count += 1;
						if (args.notify) context.notify(message(args.notify));
						if (args.ask) context.ask(now);
						if (args.send) context.sendAt(abstractPath(), message("noted"));
						if (args.reply) context.reply(message("thanks"));
						if (args.giveUp) context.cancelAsk(now);
					},
					emits,
				},
				noted: (draft) => {
					draft.count += 10;
				},
			},
		});
		const scope = new ComponentScope("app");
		scope.registerComponent(spec);
		scope.registerAskHandler(now, () => 1);
		const host = new Host(scope.make(spec), { on: { changed: () => {}, thanks: () => {} } });
		watch(host, { broken: (error) => told.push(error.issues.join(" ")) });
		return host;
	};
	const run = (emits, args) => {
		const host = makeHost(emits);
		told.length = 0;
		host.send(path(), message("go", args));
		host.turn();
		return [host.root.count, ...told];
	};
	const all = { notify: ["changed"], ask: [now], sendAt: ["noted"], reply: ["thanks"] };
	// What it says it may send, it sends.
	assert.deepEqual(run(all, { notify: "changed", ask: true, send: true, reply: true }), [11]);
	// An ask is said by itself or by its name, and giving one up is no sending.
	assert.deepEqual(run({ ask: ["now"] }, { ask: true, giveUp: true }), [1]);
	// What it doesn't say changes nothing and sends nothing: each is said once.
	assert.deepEqual(run(all, { notify: "moved", send: true }), [0, "emits:notify:moved"]);
	assert.deepEqual(
		run({ notify: ["changed"] }, { notify: "changed", ask: true, send: true, reply: true }),
		[0, "emits:ask:now emits:sendAt:noted emits:reply:thanks"],
	);
	// A way left out is one it may not send by; nothing said of what it may send, and it may.
	assert.deepEqual(run({}, { notify: "changed" }), [0, "emits:notify:changed"]);
	assert.deepEqual(run(undefined, { notify: "anything", send: true }), [11]);
	assert.deepEqual(run({}, {}), [1]);
});

test("describe says what each message may send, and what a spec notifies with", () => {
	const spec = component({ name: "Sender" }).make({
		on: {
			close: { run() {}, emits: { notify: ["closed", "changed"] } },
			save: { run() {}, emits: { notify: ["changed"], ask: ["store"] } },
			plain: () => {},
		},
	});
	const contract = describe(spec);
	assert.deepEqual(
		contract.messages.map((said) => said.emits),
		[{ notify: ["closed", "changed"] }, { notify: ["changed"], ask: ["store"] }, null],
	);
	assert.deepEqual(contract.notifies, ["closed", "changed"]);
	assert.deepEqual(describe(component({ name: "Quiet" }).make()).notifies, []);
});

test("messages: the type of each message's args is the spec's to say, and is checked", () => {
	const amount = new StructType({ amount: new NumberType() });
	const spec = completeSpec("Counter", {
		fields: { count: new NumberType() },
		messages: { add: amount, reset: null },
		on: {
			// Not in a Contract: the spec puts in one what it says something checkable of.
			add: new PureChange((draft, args) => {
				draft.count += args.amount;
			}),
			reset: (draft) => {
				draft.count = 0;
			},
		},
	});
	assert.deepEqual(spec.messages, { add: amount, reset: null });
	assert.ok(Object.isFrozen(spec.messages));
	assert.ok(spec.handlerFor("add") instanceof Contract);
	assert.equal(spec.handlerFor("add").args, amount);
	assert.equal(spec.handlerFor("add").messageName, "add");
	// One nothing is said of is left as it was written.
	assert.ok(spec.handlerFor("reset") instanceof Change);
	const counter = spec.make({ count: 1 });
	assert.equal(apply(counter, "add", { amount: 2 }).count, 3);
	assert.equal(
		codeOf(() => apply(counter, "add", { amount: "2" })),
		"args",
	);
	assert.deepEqual(
		describe(spec).messages.map((said) => [said.name, said.args]),
		[
			["add", amount],
			["reset", null],
		],
	);
	// A Contract says no args of its own.
	assert.throws(
		() => new Contract(new PureChange(() => {}), { args: amount }),
		/A Contract takes no args/,
	);
});

test("messages: given, they are exactly the messages handled", () => {
	const on = { add: () => {}, reset: () => {} };
	assert.throws(
		() => completeSpec("Counter", { messages: { add: null, reset: null, clear: null }, on }),
		/Counter: it says it takes clear and doesn't handle it/,
	);
	assert.throws(
		() => completeSpec("Counter", { messages: { add: null }, on }),
		/Counter: it handles reset, which isn't among the messages it says it takes/,
	);
	assert.throws(
		() => completeSpec("Counter", { messages: { add: "number", reset: null }, on }),
		/Counter: messages.add is a type, or null/,
	);
	// Left out, every handled message is one whose args aren't said.
	assert.deepEqual(completeSpec("Counter", { on }).messages, { add: null, reset: null });
	assert.deepEqual(completeSpec("Quiet", {}).messages, {});
});

test("notifies: what a spec says it notifies with, and with which args, its handlers keep to", () => {
	const closedArgs = new StructType({ id: new NumberType() });
	const spec = completeSpec("Panel", {
		notifies: { closed: closedArgs, changed: null },
		on: {
			close: (_draft, args, context) => context.notify(new Message("closed", args)),
			change: (_draft, _args, context) => context.notify(new Message("changed", { any: "thing" })),
			shout: (_draft, _args, context) => context.notify(new Message("loud")),
		},
	});
	assert.deepEqual(spec.notifies, { closed: closedArgs, changed: null });
	assert.deepEqual(describe(spec).notifies, ["closed", "changed"]);
	assert.deepEqual(describe(spec).notifyTypes, { closed: closedArgs, changed: null });
	const told = [];
	const got = [];
	const host = new Host(spec.make(), {
		on: { closed: (args) => got.push(args), changed: () => got.push("changed") },
	});
	watch(host, { broken: (error) => told.push(error.issues.join(" ")) });
	const send = (name, args = {}) => {
		host.send(new Path(), new Message(name, args));
		host.turn();
	};
	send("close", { id: 3 });
	send("change");
	assert.deepEqual(got, [{ id: 3 }, "changed"]);
	assert.deepEqual(told, []);
	// With other args, or with a name it doesn't say, the message sends nothing.
	send("close", { id: "three" });
	send("shout");
	assert.deepEqual(told, ["emits:notify:closed:args", "emits:notify:loud"]);
	assert.deepEqual(got, [{ id: 3 }, "changed"]);
	// Left out, nothing is said of what it notifies with, and nothing is checked.
	const free = completeSpec("Free", {
		on: { shout: (_draft, _args, context) => context.notify(new Message("loud")) },
	});
	assert.equal(free.notifies, null);
	assert.ok(free.handlerFor("shout") instanceof Change);
});

test("canSend: whether a component takes a message, asked ahead of sending", () => {
	const spec = completeSpec("Counter", {
		fields: { count: new NumberType() },
		messages: { add: new StructType({ amount: new NumberType() }), reset: null },
		on: { add: () => {}, reset: () => {} },
	});
	const counter = spec.make();
	assert.equal(canSend(counter, new Message("add", { amount: 2 })), true);
	// Its args are what it says it takes.
	assert.equal(canSend(counter, new Message("add", { amount: "2" })), false);
	// Of a message whose args it doesn't say, any.
	assert.equal(canSend(counter, new Message("reset", { now: true })), true);
	assert.equal(canSend(counter, new Message("clear")), false);
	assert.equal(canSend({ count: 1 }, new Message("add", { amount: 2 })), false);
	// One of `component`'s says no types: it takes what it handles.
	const plain = coreSpec("Plain", { on: { add: () => {} } }).make();
	assert.equal(canSend(plain, new Message("add", { amount: "2" })), true);
});

test("an ask says what comes of it: an answer that isn't that changes nothing", () => {
	const saved = new StructType({ at: new NumberType() });
	const save = new Ask("save", { success: saved });
	const spec = completeSpec("Jar", {
		fields: { at: new NumberType() },
		on: { go: (_draft, _args, context) => context.ask(save) },
		answers: [
			{
				ask: save,
				handlers: {
					ok: (draft, value) => {
						draft.at = value.at;
					},
				},
			},
		],
	});
	assert.equal(spec.asks.save, save);
	const run = (answer) => {
		const scope = new ComponentScope("app");
		scope.registerComponent(spec);
		scope.registerAskHandler(save, () => answer);
		const host = new Host(scope.make(spec));
		const told = [];
		watch(host, { broken: (error) => told.push(error.message) });
		host.send(new Path(), new Message("go"));
		host.turn();
		return [host.root.at, ...told];
	};
	assert.deepEqual(run({ at: 7 }), [7]);
	assert.deepEqual(run({ at: "seven" }), [0, "Jar.save.ok: args"]);
});

test("a contract in two specs checks for each what that spec says", () => {
	const shared = new Contract(
		new PureChange((draft, args) => {
			draft.count += args.by;
		}),
	);
	const fields = { count: new NumberType() };
	const byNumber = new ComponentSpec("A", {
		fields,
		on: { inc: shared },
		messages: { inc: new StructType({ by: new NumberType() }) },
	});
	const byText = new ComponentSpec("B", {
		fields,
		on: { bump: shared },
		messages: { bump: new StructType({ by: new StringType() }) },
	});
	assert.equal(apply(byNumber.make(), "inc", { by: 2 }).count, 2);
	assert.throws(() => apply(byNumber.make(), "inc", { by: "2" }), /A\.inc: args/);
	assert.throws(() => apply(byText.make(), "bump", { by: 2 }), /B\.bump: args/);
	// The one that was written says nothing of either.
	assert.equal(shared.messageName, null);
	assert.equal(shared.args, null);
});

test("a contract refuses emits it can't keep to, as it is made", () => {
	const change = new Change(() => {});
	assert.throws(
		() => new Contract(change, { emits: { notify: "saved" } }),
		/emits says, by notify/,
	);
	assert.throws(
		() => new Contract(change, { emits: { shout: ["loud"] } }),
		/emits says, by notify/,
	);
	assert.throws(() => new Contract(change, { emits: ["saved"] }), /emits says, by notify/);
	assert.throws(
		() => new Contract(new PureChange(() => {}), { emits: { notify: ["saved"] } }),
		/pure handler takes no emits/,
	);
	assert.deepEqual(new Contract(change, { emits: { notify: ["saved"] } }).mayEmit("notify"), [
		"saved",
	]);
	assert.deepEqual(new Contract(change).mayEmit("notify"), []);
});

test("NamedComponentType is a type as extra/schema's are: annotated, and with no default of its own", () => {
	const named = new NamedComponentType("Lid");
	assert.equal(named.annotate({ "tutuca/sync": "local" }).annotations["tutuca/sync"], "local");
	assert.throws(() => named.makeDefault(), NoDefaultError);
	// With no scope to make one in, a struct that holds one has no default either.
	assert.throws(() => new StructType({ lid: named }).make(undefined), NoDefaultError);
});

test("what a handler applied is said with what it did, to whoever watches its host", () => {
	const inner = new ComponentSpec("Inner", {
		fields: { count: new NumberType() },
		on: {
			inc: new PureChange((draft) => {
				draft.count += 1;
			}),
		},
	});
	const outer = new ComponentSpec("Outer", {
		fields: { inner: new ComponentType(inner) },
		on: {
			go: new Change((draft) => {
				apply(draft.inner, "inc");
			}),
		},
	});
	const [here, there] = [new Host(outer.make()), new Host(outer.make())];
	const told = { here: [], there: [] };
	watch(here, { handled: (_path, _before, _after, applied) => told.here.push(applied) });
	watch(there, { handled: (_path, _before, _after, applied) => told.there.push(applied) });
	// Outside a handler, it is in no one's.
	apply(inner.make(), "inc");
	here.send(new Path(), new Message("go"));
	here.turn();
	assert.deepEqual(told.here, [[infoOf(here.root.inner).id]]);
	assert.deepEqual(told.there, []);
});

test("a handler that broke its contract cancels nothing", () => {
	const spec = new ComponentSpec("Canceller", {
		on: {
			bad: new Contract(new Change((_draft, _args, context) => context.cancelGroup("g")), {
				post: () => false,
			}),
		},
	});
	const root = spec.make();
	const context = new HandlerContext(root, new Path(), new Message("bad"), {});
	assert.throws(() => spec.handlerFor("bad").handle(root, new Path(), {}, context), ContractError);
	assert.deepEqual(context.cancels, []);
});
