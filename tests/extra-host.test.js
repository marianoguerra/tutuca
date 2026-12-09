import assert from "node:assert/strict";
import { test } from "node:test";
import { AnswerHandler, Ask } from "../src/ask.js";
import { ComponentScope, ComponentType } from "../src/component.js";
import { ContractError } from "../src/extra/component.js";
import { Host, HostEvent, OUTCOMES, Transition } from "../src/extra/host.js";
import { Host as CoreHost } from "../src/host.js";
import { Message } from "../src/message.js";
import { AbstractPath, IndexStep, Path } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { message } from "../src/porcelain/message.js";
import { index, path } from "../src/porcelain/path.js";
import { Schema } from "../src/porcelain/schema.js";
import { ArrayType, NumberType } from "../src/schema.js";

const now = new Ask("now");
const later = new Ask("later");

const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: new NumberType() }),
}).make({
	on: {
		inc(draft) {
			draft.count += 1;
		},
		boom() {
			throw new Error("no");
		},
		remove(_draft, _args, context) {
			context.notify(new Message("removed"));
		},
		tell(_draft, _args, context) {
			context.notify(new Message("told"));
		},
		when(_draft, _args, context) {
			context.ask(now);
		},
		whenLater(_draft, _args, context) {
			context.ask(later);
		},
		giveUp(_draft, _args, context) {
			context.cancelAsk(later);
		},
		whoKnows(_draft, _args, context) {
			context.ask(new Ask("nobody"));
		},
	},
	answers: [
		new AnswerHandler(now, {
			ok(draft, value) {
				draft.count = value;
			},
		}),
		new AnswerHandler(later, {
			ok(draft, value) {
				draft.count = value;
			},
		}),
	],
});
const listSpec = component({
	name: "List",
	model: Schema.Struct({ counters: new ArrayType(new ComponentType(counterSpec)) }),
}).make({
	on: {
		removed(draft, _args, context) {
			draft.counters.splice(context.sourceStep.index, 1);
			context.stopNotification();
		},
		// The first is there; nothing is where the second leads.
		both(_draft, _args, context) {
			context.sendAt(new AbstractPath([new IndexStep("counters", 0)]), new Message("inc"));
			context.sendAt(new AbstractPath([new IndexStep("counters", 9)]), new Message("inc"));
		},
		watched(_draft, _args, context) {
			const first = new AbstractPath([new IndexStep("counters", 0)]);
			context.sendAt(first, new Message("inc"), { settled: new Message("done") });
		},
		done() {},
		swap(draft) {
			draft.counters[0] = counterSpec.make({ count: 100 });
		},
		clear(draft) {
			draft.counters = [];
		},
	},
});

const at = (index) => new Path([new IndexStep("counters", index)]);

const start = ({ listening = true, on = {} } = {}) => {
	const scope = new ComponentScope("app");
	scope.registerComponent(counterSpec);
	scope.registerComponent(listSpec);
	scope.registerAskHandler(now, () => 42);
	const answers = [];
	scope.registerAskHandler(later, () => new Promise((resolve) => answers.push(resolve)));
	const root = scope.make(listSpec, {
		counters: [scope.make(counterSpec), scope.make(counterSpec)],
	});
	const host = new Host(root, { on });
	const records = [];
	const stop = listening ? host.listen((record) => records.push(record)) : () => {};
	const said = () => records.map(String);
	const transitions = () => records.filter((record) => record instanceof Transition);
	return { host, records, said, transitions, stop, answers };
};

test("it is host's Host: with no one listening it does what that does", () => {
	const { host } = start({ listening: false });
	assert.ok(host instanceof CoreHost);
	host.send(at(0), new Message("inc"));
	host.turn();
	assert.equal(host.root.counters[0].count, 1);
	// A handler that throws is thrown, out of the turn.
	host.send(at(0), new Message("boom"));
	assert.throws(() => host.turn(), /no/);
});

test("a transition for each task: handled, unhandled, lost", () => {
	const { host, said, records } = start();
	host.send(at(0), new Message("inc"));
	host.send(at(0), new Message("nope"));
	host.send(at(5), new Message("inc"));
	host.turn();
	assert.deepEqual(said(), [
		"#1 send inc at .counters[0]: handled",
		"#2 send nope at .counters[0]: unhandled",
		"#3 send inc at .counters[5]: lost",
		"settled (upTo: 3)",
	]);
	const [handled] = records;
	assert.ok(handled instanceof Transition);
	assert.deepEqual(
		[handled.n, handled.seq, handled.cause, handled.kind, handled.name, handled.outcome],
		[1, 1, null, "send", "inc", "handled"],
	);
	assert.deepEqual(handled.args, {});
	assert.equal(handled.from, null);
	assert.equal(String(handled.to), ".counters[0]");
	// What it refers to is there, and out of sight.
	assert.equal(handled.before.counters[0].count, 0);
	assert.equal(handled.after.counters[0].count, 1);
	assert.equal(handled.changed, true);
	assert.equal(records[1].changed, false);
	assert.equal(Object.keys(handled).includes("before"), false);
	assert.equal(handled.task.message.name, "inc");
	for (const record of records)
		if (record instanceof Transition) assert.ok(OUTCOMES.includes(record.outcome));
});

test("failed: a task that threw is a transition, and the queue goes on", () => {
	const { host, said, transitions } = start();
	host.send(at(1), new Message("boom"));
	host.send(at(1), new Message("inc"));
	host.turn();
	assert.deepEqual(said().slice(0, 2), [
		"#1 send boom at .counters[1]: failed (no)",
		"#2 send inc at .counters[1]: handled",
	]);
	const [failed, next] = transitions();
	assert.equal(failed.error.message, "no");
	assert.equal(failed.isProblem, true);
	assert.equal(failed.changed, false);
	assert.equal(next.isProblem, false);
	assert.equal(host.root.counters[1].count, 1);
});

test("cause: the task that made a task, and where a sendAt found no one it is lost", () => {
	const { host, said, transitions } = start();
	host.send(new Path(), new Message("both"));
	host.turn();
	assert.deepEqual(said().slice(0, 3), [
		"#1 send both at ·: handled",
		"#2 send inc at .counters[0]: handled",
		"#3 send inc at .counters[9]: lost",
	]);
	assert.deepEqual(
		transitions().map((transition) => transition.cause),
		[null, 1, 1],
	);
	assert.equal(String(transitions()[1].from), `·#${transitions()[1].from.id}`);
});

test("a notification: passed where nobody handles it, dropped once it is stopped", () => {
	const { host, said } = start({ on: { told: () => {} } });
	host.send(at(1), new Message("tell"));
	host.send(at(1), new Message("remove"));
	host.turn();
	assert.deepEqual(said(), [
		// What a message caused runs before the next one: the remove waits for tell's hops.
		"#1 send tell at .counters[1]: handled",
		"#3 notify told at ·: passed",
		"#4 hostNotify told: handled",
		"#2 send remove at .counters[1]: handled",
		"#5 notify removed at ·: handled",
		// The list stopped it: the hop to the host never ran.
		"#6 hostNotify removed: dropped",
		"settled (upTo: 6)",
	]);
	assert.equal(host.root.counters.length, 1);
});

test("asks: asked, then its answer; unhandled when nobody answers", () => {
	const { host, said, transitions } = start();
	host.send(at(0), new Message("when"));
	host.send(at(0), new Message("whoKnows"));
	host.turn();
	assert.deepEqual(said(), [
		// An answer given at once is caused too: it comes before the next message.
		"#1 send when at .counters[0]: handled",
		"#3 ask now at .counters[0]: asked",
		"#4 answer now.ok at .counters[0]: handled",
		"#2 send whoKnows at .counters[0]: handled",
		"#5 ask nobody at .counters[0]: unhandled",
		"#6 answer nobody.unhandled at .counters[0]: unhandled",
		"settled (upTo: 6)",
	]);
	assert.deepEqual(
		transitions().map((transition) => transition.cause),
		[null, 1, 3, null, 2, 5],
	);
	assert.equal(transitions()[2].args, 42);
	assert.equal(host.root.counters[0].count, 42);
});

test("an ask given up is forgotten: no answer is waited for", () => {
	const { host, said } = start();
	host.send(at(0), new Message("whenLater"));
	host.turn();
	assert.equal(host.queue.asked.size, 1);
	host.send(at(0), new Message("giveUp"));
	host.turn();
	assert.equal(said().at(-2), "#4 cancelAsk later at .counters[0]: handled");
	assert.equal(host.queue.asked.size, 0);
	// And so is one the host gave up as it stopped.
	host.send(at(0), new Message("whenLater"));
	host.turn();
	assert.equal(host.queue.asked.size, 1);
	host.stop();
	assert.equal(host.queue.asked.size, 0);
});

test("an answer that comes later is caused by its ask", async () => {
	const { host, said, transitions, answers } = start();
	host.send(at(0), new Message("whenLater"));
	host.turn();
	assert.deepEqual(said(), [
		"#1 send whenLater at .counters[0]: handled",
		"#2 ask later at .counters[0]: asked",
		"settled (upTo: 2)",
	]);
	answers[0](7);
	await Promise.resolve();
	host.turn();
	assert.deepEqual(said().slice(3), [
		"#3 answer later.ok at .counters[0]: handled",
		"settled (upTo: 3)",
	]);
	assert.equal(transitions()[2].cause, 2);
});

test("stale and orphaned: an answer whose asker is no longer the one where it was", async () => {
	// An ask whose asker was replaced by another, or is gone, by the time it is answered.
	for (const [then, outcome] of [
		["swap", "stale"],
		["clear", "orphaned"],
	]) {
		const { host, said, answers } = start();
		host.send(at(0), new Message("whenLater"));
		host.send(new Path(), new Message(then));
		host.turn();
		answers[0](7);
		await Promise.resolve();
		host.turn();
		assert.deepEqual(said().slice(4), [
			`#4 answer later.ok at .counters[0]: ${outcome}`,
			"settled (upTo: 4)",
		]);
	}
});

test("groups are reported as they open and settle, and what is given up is dropped", () => {
	const { host, said } = start();
	host.send(new Path(), new Message("watched"));
	host.turn();
	const id = host.groups.session;
	assert.deepEqual(said(), [
		`groupOpened (group: ${id}:1, timeout: null)`,
		"#1 send watched at ·: handled",
		`groupSettled (group: ${id}:1, outcome: ok, tasks: 1)`,
		"#2 send inc at .counters[0]: handled",
		"#3 settled done at ·: handled",
		"settled (upTo: 3)",
	]);
	const cancelled = start();
	const watch = cancelled.host.send(at(0), new Message("inc"), { settled: () => {} });
	cancelled.host.cancelGroup(watch);
	cancelled.host.turn();
	const session = cancelled.host.groups.session;
	assert.deepEqual(cancelled.said(), [
		`groupOpened (group: ${session}:1, timeout: null)`,
		`groupSettled (group: ${session}:1, outcome: cancelled, tasks: 1)`,
		"#1 send inc at .counters[0]: dropped",
		"settled (upTo: 1)",
	]);
	assert.equal(cancelled.host.root.counters[0].count, 0);
});

test("host events: settled once, a change with no task, and what a page reports", () => {
	const { host, records, said } = start();
	host.arrive(at(0), new Message("inc"));
	host.turn();
	host.change((root) => root);
	host.change((root) => listSpec.make({ counters: root.counters.slice(1) }));
	host.report("rendered", { nodes: 3 });
	assert.deepEqual(said(), [
		"#1 send inc at .counters[0]: handled",
		"settled (upTo: 1)",
		"externalChange",
		"rendered (nodes: 3)",
	]);
	const change = records[2];
	assert.ok(change instanceof HostEvent);
	assert.equal(change.type, "externalChange");
	assert.equal(change.before.counters.length, 2);
	assert.equal(change.after.counters.length, 1);
	assert.equal(change.isProblem, false);
	assert.equal(new HostEvent("renderFailed", { error: new Error("x") }).isProblem, true);
	assert.deepEqual(
		records.map((record) => record.n),
		[1, 2, 3, 4],
	);
});

test("records are written down as plain data", () => {
	const { host, records, stop } = start();
	host.send(at(1), new Message("boom"));
	host.turn();
	assert.deepEqual(JSON.parse(JSON.stringify(records)), [
		{
			record: "transition",
			n: 1,
			seq: 1,
			cause: null,
			kind: "send",
			name: "boom",
			from: null,
			to: ".counters[1]",
			outcome: "failed",
			error: "no",
			group: null,
		},
		{ record: "hostEvent", n: 2, type: "settled", upTo: 1 },
	]);
	// Whoever stops listening isn't told any more.
	stop();
	host.send(at(0), new Message("inc"));
	host.turn();
	assert.equal(records.length, 2);
});

const tallySpec = component({
	name: "Tally",
	model: Schema.Struct({ count: Schema.Int }),
	messages: { add: Schema.Struct({ by: Schema.Int }), inc: null },
}).make({
	queries: {
		double() {
			return this.count * 2;
		},
		plus(n) {
			return this.count + n;
		},
	},
	invariants: {
		small() {
			return this.count < 10;
		},
	},
	on: {
		add: {
			run: (draft, args) => {
				draft.count += args.by;
			},
			pure: true,
		},
		inc: (draft) => {
			draft.count += 1;
		},
	},
});
const boardSpec = component({
	name: "Board",
	model: Schema.Struct({ tallies: Schema.Array(Schema.Component(tallySpec)) }),
}).make();
const makeBoard = () =>
	boardSpec.make({ tallies: [tallySpec.make(), tallySpec.make({ count: 5 })] });

test("apply: a pure message from outside, now, reported as a transition of its own kind", () => {
	const host = new Host(makeBoard());
	const records = [];
	host.listen((record) => records.push(record));
	const shown = [];
	host.afterTurn((root) => shown.push(root.tallies.map((tally) => tally.count)));
	host.apply(path(index("tallies", 1)), "add", { by: 2 });
	assert.deepEqual(
		host.root.tallies.map((tally) => tally.count),
		[0, 7],
	);
	assert.deepEqual(shown, [[0, 7]]);
	assert.deepEqual(records.map(String), [
		"#1 apply add at .tallies[1]: handled",
		"settled (upTo: 1)",
	]);
	const [applied] = records;
	assert.deepEqual(
		[applied.kind, applied.args, applied.cause, applied.changed],
		["apply", { by: 2 }, null, true],
	);
	// The root itself may be what it is applied to.
	const alone = new Host(tallySpec.make({ count: 1 }));
	alone.apply(path(), "add", { by: 1 });
	assert.equal(alone.root.count, 2);
});

test("apply: what it broke is failed with someone listening, and thrown with no one", () => {
	const host = new Host(makeBoard());
	const second = path(index("tallies", 1));
	assert.throws(() => host.apply(second, "add", { by: "x" }), ContractError);
	assert.throws(() => host.apply(second, "inc"), /Tally\.inc: not-pure/);
	const records = [];
	host.listen((record) => records.push(record));
	host.apply(second, "add", { by: "x" });
	host.apply(second, "add", { by: 50 });
	assert.deepEqual(records.map(String), [
		"#3 apply add at .tallies[1]: failed (Tally.add: args)",
		"settled (upTo: 3)",
		"#4 apply add at .tallies[1]: failed (Tally.add: invariant:small)",
		"settled (upTo: 4)",
	]);
	assert.equal(host.root.tallies[1].count, 5);
});

test("query: a query of the component at a path, as it is now", () => {
	const host = new Host(makeBoard());
	assert.equal(host.query(path(index("tallies", 1)), "double"), 10);
	assert.equal(host.query(path(index("tallies", 1)), "plus", 3), 8);
	assert.throws(() => host.query(path(index("tallies", 1)), "nope"), /Tally\.nope: unknown/);
	assert.throws(() => host.query(path(index("tallies", 9)), "double"), /not-component/);
});

test("stop is reported, once", () => {
	const host = new Host(makeBoard());
	const records = [];
	host.listen((record) => records.push(String(record)));
	host.send(path(index("tallies", 0)), message("inc"));
	host.stop();
	host.stop();
	host.turn();
	assert.deepEqual(records, ["stopped"]);
	assert.equal(host.root.tallies[0].count, 0);
});

test("a stopped host takes no change and applies nothing, and reports neither", () => {
	const host = new Host(makeBoard());
	const records = [];
	host.listen((record) => records.push(String(record)));
	const shown = [];
	host.afterTurn((root) => shown.push(root));
	host.stop();
	const root = host.root;
	const seq = host.queue.lastSeq;
	host.change((board) => board.setIn(["tallies"], []));
	host.apply(path(index("tallies", 1)), "add", { by: 2 });
	assert.equal(host.root, root);
	assert.equal(host.queue.lastSeq, seq);
	assert.deepEqual(shown, []);
	assert.deepEqual(records, ["stopped"]);
	// Nor does the core host, through change.
	const core = new CoreHost(makeBoard());
	core.stop();
	const coreRoot = core.root;
	core.change((board) => board.setIn(["tallies"], []));
	assert.equal(core.root, coreRoot);
});
