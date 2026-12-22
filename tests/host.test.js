import assert from "node:assert/strict";
import { test } from "node:test";
import { Ask } from "../src/ask.js";
import { ComponentScope, ComponentType } from "../src/component.js";
import { Seeded } from "../src/extra/seeded.js";
import { Host } from "../src/host.js";
import { Message } from "../src/message.js";
import { FieldStep, IndexStep, Path } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { message } from "../src/porcelain/message.js";
import { abstractPath, path } from "../src/porcelain/path.js";
import { Schema } from "../src/porcelain/schema.js";
import { infoOf, update } from "../src/record.js";
import { ArrayType, NumberType } from "../src/schema.js";

// A counter that can ask to be removed, in a group that removes it, in a board that counts
// how many were removed.
const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: new NumberType() }),
}).make({
	on: {
		inc: (draft) => {
			draft.count += 1;
		},
		remove: (_draft, _args, context) => {
			context.notify(new Message("removeCounter"));
		},
		incAndTell: (draft, _args, context) => {
			draft.count += 1;
			context.notify(new Message("changed"));
		},
	},
});
const groupSpec = component({
	name: "Group",
	model: Schema.Struct({
		counters: new ArrayType(new ComponentType(counterSpec)),
		changes: new NumberType(),
	}),
}).make({
	on: {
		add: (draft) => {
			draft.counters.push(counterSpec.make());
		},
		removeCounter: (draft, _args, context) => {
			draft.counters.splice(context.sourceStep.index, 1);
		},
		changed: (draft, _args, context) => {
			draft.changes += 1;
			context.stopNotification();
		},
	},
});
const boardSpec = component({
	name: "Board",
	model: Schema.Struct({
		groups: new ArrayType(new ComponentType(groupSpec)),
		removed: new NumberType(),
		changes: new NumberType(),
	}),
}).make({
	on: {
		removeCounter: (draft) => {
			draft.removed += 1;
		},
		changed: (draft) => {
			draft.changes += 1;
		},
	},
});
const makeBoard = () =>
	boardSpec.make({
		groups: [
			groupSpec.make({
				counters: [counterSpec.make({ count: 10 }), counterSpec.make({ count: 20 })],
			}),
		],
	});
const counterPath = (index) =>
	new Path([new IndexStep("groups", 0), new IndexStep("counters", index)]);
const counts = (host) => host.root.groups[0].counters.map((counter) => counter.count);

test("send waits for a step; arrive is delivered at once", () => {
	const host = new Host(makeBoard());
	host.send(counterPath(0), new Message("inc"));
	assert.deepEqual(counts(host), [10, 20]);
	host.arrive(counterPath(1), new Message("inc"));
	assert.deepEqual(counts(host), [10, 21]);
	assert.equal(host.step(), true);
	assert.deepEqual(counts(host), [11, 21]);
	assert.equal(host.step(), false);
});

test("subscribers of the state hear each root, and nothing when nothing changed", () => {
	const host = new Host(makeBoard());
	const heard = [];
	host.state.subscribe((root) => heard.push(root.groups[0].counters[0].count));
	host.arrive(counterPath(0), new Message("inc"));
	host.arrive(counterPath(0), new Message("unknown"));
	host.arrive(counterPath(9), new Message("inc"));
	host.arrive(counterPath(0), new Message("inc"));
	assert.deepEqual(heard, [11, 12]);
});

test("a notification goes up one task per ancestor, nearest first", () => {
	const host = new Host(makeBoard());
	const second = infoOf(host.root.groups[0].counters[1]);
	host.send(counterPath(0), new Message("remove"));
	host.step();
	// Asked for, not done: the hops wait, one for each component above and one for the host.
	assert.deepEqual(counts(host), [10, 20]);
	assert.equal(host.queue.size, 3);
	host.step();
	assert.deepEqual(counts(host), [20]);
	assert.equal(host.root.removed, 0);
	host.step();
	assert.equal(host.root.removed, 1);
	assert.equal(infoOf(host.root.groups[0].counters[0]), second);
	assert.equal(host.step(), true);
	assert.equal(host.step(), false);
});

test("arrive delivers an event and all it caused, at once", () => {
	const host = new Host(makeBoard());
	host.arrive(counterPath(0), new Message("remove"));
	assert.deepEqual(counts(host), [20]);
	assert.equal(host.root.removed, 1);
	assert.equal(host.queue.isEmpty, true);
});

test("sourceStep says which child a notification came from", () => {
	const host = new Host(makeBoard());
	host.arrive(counterPath(1), new Message("remove"));
	host.turn();
	assert.deepEqual(counts(host), [10]);
});

test("stopNotification() keeps a notification from going further up", () => {
	const host = new Host(makeBoard());
	host.arrive(counterPath(0), new Message("incAndTell"));
	assert.deepEqual(counts(host), [11, 20]);
	assert.equal(host.root.groups[0].changes, 1);
	assert.equal(host.root.changes, 0);
	assert.equal(host.queue.isEmpty, true);
});

test("a component with no handler lets a notification pass", () => {
	const quietGroupSpec = component({
		name: "QuietGroup",
		model: Schema.Struct({
			counters: new ArrayType(new ComponentType(counterSpec)),
		}),
	}).make();
	const topSpec = component({
		name: "Top",
		model: Schema.Struct({
			groups: new ArrayType(new ComponentType(quietGroupSpec)),
			changes: new NumberType(),
		}),
	}).make({
		on: {
			changed: (draft) => {
				draft.changes += 1;
			},
		},
	});
	const host = new Host(
		topSpec.make({ groups: [quietGroupSpec.make({ counters: [counterSpec.make()] })] }),
	);
	host.arrive(counterPath(0), new Message("incAndTell"));
	host.turn();
	assert.equal(host.root.changes, 1);
});

test("stopNotification() outside a notification's handler is an error", () => {
	const spec = component({ name: "Stopper" }).make({
		on: {
			go: (_draft, _args, context) => {
				context.stopNotification();
			},
		},
	});
	const host = new Host(spec.make());
	assert.throws(() => host.arrive(new Path(), new Message("go")));
});

test("what a handler asks for runs before what was already waiting, which sees it done", () => {
	const host = new Host(makeBoard());
	host.send(counterPath(0), new Message("remove"));
	host.send(counterPath(0), new Message("inc"));
	host.step(); // remove: its hops run before the inc
	assert.equal(host.queue.hasCaused, true);
	host.step(); // the group takes the counter out
	assert.deepEqual(counts(host), [20]);
	host.turn(); // the rest of the hops, then the inc, at index 0: the counter that had 20
	assert.deepEqual(counts(host), [21]);
});

test("arrive at a place that isn't a component goes to the component it is in", () => {
	const host = new Host(makeBoard());
	const inside = counterPath(0).concat(new Path([new FieldStep("count")]));
	host.arrive(inside, new Message("inc"));
	assert.deepEqual(counts(host), [11, 20]);
	// send is exact: nothing is at that path to handle it.
	host.send(inside, new Message("inc"));
	host.turn();
	assert.deepEqual(counts(host), [11, 20]);
});

test("change: the root changed from outside any task is shown at once", () => {
	const host = new Host(makeBoard());
	const shown = [];
	host.afterTurn((root) => shown.push(root.removed));
	host.change((root) =>
		update(root, (draft) => {
			draft.removed = 5;
		}),
	);
	assert.equal(host.root.removed, 5);
	assert.deepEqual(shown, [5]);
});

test("change inside a turn waits for the turn's end to be shown", () => {
	const host = new Host(makeBoard());
	const shown = [];
	host.afterTurn((root) => shown.push(root.removed));
	host.state.subscribe((root) => {
		if (root.removed === 0)
			host.change((root) =>
				update(root, (draft) => {
					draft.removed = 7;
				}),
			);
	});
	host.send(new Path([new IndexStep("groups", 0)]), new Message("add"));
	host.turn();
	assert.deepEqual(shown, [7]);
});

test("a handler reads the time, an id and a number through its context: what the host was given", () => {
	const stamped = component({
		name: "Stamped",
		model: Schema.Struct({ at: Schema.Number, id: Schema.String, roll: Schema.Number }),
	}).make({
		on: {
			stamp: (draft, _args, context) => {
				draft.at = context.now();
				draft.id = context.uuid();
				draft.roll = context.random();
			},
		},
	});
	const run = (options) => {
		const host = new Host(stamped.make(), options);
		host.send(path(), message("stamp"));
		host.turn();
		return host.root;
	};
	// Given, they are what was given.
	const given = run({ now: () => 1000, uuid: () => "id-1", random: () => 0.25 });
	assert.deepEqual([given.at, given.id, given.roll], [1000, "id-1", 0.25]);
	// Not given, they are the world's.
	const real = run({});
	assert.ok(real.at > 1_600_000_000_000);
	assert.match(real.id, /^[0-9a-f]{8}-[0-9a-f]{4}-/);
	assert.ok(real.roll >= 0 && real.roll < 1);
	// The same seed gives the same run.
	const first = run(new Seeded({ seed: 7, start: 50 }).given);
	const second = run(new Seeded({ seed: 7, start: 50 }).given);
	assert.deepEqual([first.at, first.id, first.roll], [second.at, second.id, second.roll]);
	assert.equal(first.at, 50);
});

test("detached: what is sent or asked is in no task group of what caused it", () => {
	const later = new Ask("later");
	const worker = component({
		name: "Worker",
		model: Schema.Struct({ done: Schema.Array(Schema.String) }),
	}).make({
		on: {
			start: (_draft, args, context) => {
				context.sendAt(abstractPath(), message("work", { name: "kept" }));
				context.sendAt(abstractPath(), message("work", { name: "free" }), {
					detached: args.detached,
				});
				context.ask(later, {}, { detached: args.detached });
			},
			work: (draft, args) => {
				draft.done.push(args.name);
			},
		},
		answers: {
			later: {
				ok: (draft) => {
					draft.done.push("answered");
				},
			},
		},
	});
	const run = (detached) => {
		const scope = new ComponentScope("app");
		scope.registerComponent(worker);
		scope.registerAskHandler(later, () => 1);
		const host = new Host(scope.make(worker));
		const reports = [];
		const id = host.send(path(), message("start", { detached }), {
			settled: (report) => reports.push(report),
		});
		host.step();
		// Given up once its first task ran: what it caused is dropped, unless it was detached.
		host.cancelGroup(id);
		host.turn();
		return { done: host.root.done, tasks: reports[0].tasks, outcome: reports[0].outcome };
	};
	assert.deepEqual(run(false), { done: [], tasks: 4, outcome: "cancelled" });
	assert.deepEqual(run(true), { done: ["free", "answered"], tasks: 2, outcome: "cancelled" });
});

test("stop: what waits is given up, whoever answers is told, and nothing runs from then on", () => {
	const slow = new Ask("slow");
	const signals = [];
	const counter = component({
		name: "Counter",
		model: Schema.Struct({ count: Schema.Number }),
	}).make({
		on: {
			inc: (draft) => {
				draft.count += 1;
			},
			wait: (_draft, _args, context) => {
				context.ask(slow);
			},
		},
	});
	const scope = new ComponentScope("app");
	scope.registerComponent(counter);
	scope.registerAskHandler(slow, (_args, { signal }) => {
		signals.push(signal);
		return new Promise(() => {});
	});
	const turns = [];
	const host = new Host(scope.make(counter), { requestTurn: (run) => turns.push(run) });
	host.send(path(), message("wait"));
	host.turn();
	host.send(path(), message("inc"));
	assert.equal(host.queue.size, 1);
	assert.equal(signals[0].aborted, false);
	host.stop();
	assert.equal(host.isStopped, true);
	assert.equal(host.queue.size, 0);
	assert.equal(host.asks.size, 0);
	assert.equal(signals[0].aborted, true);
	// From then on nothing is taken and nothing runs.
	assert.equal(host.send(path(), message("inc")), null);
	host.arrive(path(), message("inc"));
	host.turn();
	assert.equal(host.root.count, 0);
	// Nor is another turn asked for.
	assert.equal(turns.length, 1);
	// A send that would be watched is not taken either: no group is opened that never settles.
	const told = [];
	assert.equal(host.send(path(), message("inc"), { settled: (report) => told.push(report) }), null);
	assert.equal(host.groups.byId.size, 0);
	host.stop();
});

test("the session its groups' ids start with is an id the host was given the means for", () => {
	const ids = ["first", "second"];
	const host = new Host(makeBoard(), { uuid: () => ids.shift() });
	assert.equal(host.groups.session, "first");
	assert.equal(host.send(counterPath(0), new Message("inc"), { settled: () => {} }), "first:1");
	assert.equal(new Host(makeBoard(), { session: "mine", uuid: () => "x" }).groups.session, "mine");
});

// A tally that can fail, and a host whose turns are run by hand, one that was asked for at a time.
const tallySpec = component({
	name: "Tally",
	model: Schema.Struct({ count: new NumberType() }),
}).make({
	on: {
		inc: (draft) => {
			draft.count += 1;
		},
		fail: () => {
			throw new Error("it failed");
		},
		incThenFail: (draft, _args, context) => {
			draft.count += 1;
			context.sendAt(abstractPath(), new Message("fail"));
			context.sendAt(abstractPath(), new Message("inc"));
		},
	},
});
const tallyHost = () => {
	const asked = [];
	const shown = [];
	const host = new Host(tallySpec.make(), { requestTurn: (run) => asked.push(run) });
	host.afterTurn((root) => shown.push(root.count));
	return { host, asked, shown };
};

test("a task that throws ends its turn: what was done is shown, and what waits gets another", () => {
	const { host, asked, shown } = tallyHost();
	for (const name of ["inc", "fail", "inc"]) host.send(path(), new Message(name));
	assert.throws(() => asked.shift()(), /it failed/);
	assert.deepEqual(shown, [1]);
	assert.equal(asked.length, 1);
	asked.shift()();
	assert.deepEqual(shown, [1, 2]);
	assert.equal(asked.length, 0);
});

test("an event that causes a task that throws: what was done is shown, and the rest gets a turn", () => {
	const { host, asked, shown } = tallyHost();
	assert.throws(() => host.arrive(path(), new Message("incThenFail")), /it failed/);
	assert.deepEqual(shown, [1]);
	assert.equal(asked.length, 1);
	asked.shift()();
	assert.deepEqual(shown, [1, 2]);
});

test("a callback that throws after a turn doesn't keep what waits from its turn", () => {
	const asked = [];
	const host = new Host(tallySpec.make(), { budget: 0, requestTurn: (run) => asked.push(run) });
	host.afterTurn(() => {
		throw new Error("not shown");
	});
	host.send(path(), new Message("inc"));
	host.send(path(), new Message("inc"));
	assert.throws(() => asked.shift()(), /not shown/);
	assert.equal(asked.length, 1);
});
