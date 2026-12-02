import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentType } from "../src/component.js";
import { Address } from "../src/deliver.js";
import { Message } from "../src/message.js";
import { FieldStep, Path } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { TaskQueue } from "../src/queue.js";
import { NumberType } from "../src/schema.js";
import { State } from "../src/state.js";
import { TaskGroup, TaskGroups } from "../src/task-group.js";
import { HandlerContext, HostNotifyTask, NotifyTask, SendTask } from "../src/tasks.js";

const leafSpec = component({ name: "Leaf", model: Schema.Struct({ n: new NumberType() }) }).make({
	on: {
		bump: (draft) => {
			draft.n += 1;
		},
		shout: (_draft, _args, context) => {
			context.notify(new Message("heard"));
		},
	},
});
const middleSpec = component({
	name: "Middle",
	model: Schema.Struct({ leaf: new ComponentType(leafSpec) }),
}).make();
const topSpec = component({
	name: "Top",
	model: Schema.Struct({ middle: new ComponentType(middleSpec), heard: new NumberType() }),
}).make({
	on: {
		heard: (draft) => {
			draft.heard += 1;
		},
	},
});

// All a task needs of a host: the state, a way to push, a way to receive, the asks waiting, the
// groups watched, and (for asks with a time limit) a way to wait.
const makeHost = () => {
	const queue = new TaskQueue();
	return {
		state: new State(topSpec.make()),
		queue,
		push: (task) => queue.push(task),
		asks: new Set(),
		groups: new TaskGroups("session"),
		wait: null,
		received: [],
		receive(message) {
			this.received.push(message.name);
			return true;
		},
	};
};
const leafPath = new Path([new FieldStep("middle"), new FieldStep("leaf")]);

test("a send task is one update of the state", () => {
	const host = makeHost();
	const task = new SendTask(host, leafPath, new Message("bump"), host);
	assert.equal(task.shouldRun, true);
	task.run();
	assert.equal(host.state.get().middle.leaf.n, 1);
	assert.equal(task.handled, true);
	assert.equal(host.queue.isEmpty, true);
});

test("a send task that finds no handler says so", () => {
	const host = makeHost();
	const before = host.state.get();
	const task = new SendTask(host, leafPath, new Message("nope"), host);
	task.run();
	assert.equal(task.handled, false);
	assert.equal(host.state.get(), before);
});

test("notify pushes a task for every ancestor, in one group of their own", () => {
	const host = makeHost();
	new SendTask(host, leafPath, new Message("shout"), host).run();
	const [toMiddle, toTop, toHost] = host.queue.tasks;
	assert.equal(host.queue.size, 3);
	assert.ok(toHost instanceof HostNotifyTask);
	assert.equal(toHost.group, toTop.group);
	assert.ok(toMiddle instanceof NotifyTask);
	assert.equal(String(toMiddle.path), ".middle");
	assert.equal(String(toTop.path), "·");
	assert.equal(toMiddle.from.path, leafPath);
	assert.equal(toMiddle.from.leadsTo(host.state.get()), true);
	assert.equal(toMiddle.group, toTop.group);
	assert.equal(toMiddle.notification, toMiddle.group);
	// The sender was in no group: neither is what a hop's handler asks for.
	assert.equal(toMiddle.group.outer, null);
	assert.equal(toMiddle.groupOfEffects, null);
	host.queue.step();
	assert.equal(toMiddle.handled, false);
	host.queue.step();
	assert.equal(host.state.get().heard, 1);
	// Nobody stopped it: it reaches the host.
	host.queue.step();
	assert.deepEqual(host.received, ["heard"]);
});

test("the hops' group, once cancelled, turns its waiting tasks off", () => {
	const host = makeHost();
	new SendTask(host, leafPath, new Message("shout"), host).run();
	const hops = host.queue.tasks[0].group;
	host.queue.step();
	hops.cancel();
	while (host.queue.step());
	assert.equal(host.state.get().heard, 0);
	assert.deepEqual(host.received, []);
	assert.equal(hops.isDone, true);
});

test("what a hop's handler asks for is in the group the notification was sent in", () => {
	const host = makeHost();
	const outer = new TaskGroup();
	const hops = new TaskGroup(outer);
	const task = new NotifyTask(host, new Path(), new Message("heard"), host);
	task.group = hops;
	assert.equal(task.groupOfEffects, outer);
	assert.equal(task.notification, hops);
	const send = new SendTask(host, new Path(), new Message("heard"), host);
	send.group = outer;
	assert.equal(send.groupOfEffects, outer);
	assert.equal(send.notification, null);
});

test("sourceStep is the step towards the sender, when the sender is below", () => {
	const host = makeHost();
	const leaf = Address.of(host.state.get(), leafPath);
	const atTop = new HandlerContext(host, new Path(), leaf);
	assert.equal(String(atTop.sourceStep), ".middle");
	const atMiddle = new HandlerContext(host, new Path([new FieldStep("middle")]), leaf);
	assert.equal(String(atMiddle.sourceStep), ".leaf");
	assert.equal(new HandlerContext(host, leafPath, leaf).sourceStep, null);
	assert.equal(new HandlerContext(host, new Path([new FieldStep("other")]), leaf).sourceStep, null);
	assert.equal(new HandlerContext(host, new Path(), host).sourceStep, null);
});

test("stepTo is the step towards a path below the component handling the message", () => {
	const context = new HandlerContext(null, new Path([new FieldStep("middle")]), null);
	const below = new Path([new FieldStep("middle"), new FieldStep("leaf"), new FieldStep("deep")]);
	assert.equal(String(context.stepTo(below)), ".leaf");
	assert.equal(context.stepTo(new Path([new FieldStep("other"), new FieldStep("leaf")])), null);
	assert.equal(context.stepTo(new Path([new FieldStep("middle")])), null);
});
