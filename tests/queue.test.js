import assert from "node:assert/strict";
import { test } from "node:test";
import { Task, TaskQueue } from "../src/queue.js";
import { TaskGroup } from "../src/task-group.js";

// A task that writes its name in a log, and may ask for more tasks as it runs.
class LogTask extends Task {
	constructor(log, name, queue = null, pushes = []) {
		super();
		this.log = log;
		this.name = name;
		this.queue = queue;
		this.pushes = pushes;
	}
	run() {
		this.log.push(this.name);
		for (const task of this.pushes) this.queue.push(task);
	}
}

test("one task per step, in the order pushed", () => {
	const log = [];
	const queue = new TaskQueue();
	queue.push(new LogTask(log, "a"));
	queue.push(new LogTask(log, "b"));
	assert.equal(queue.size, 2);
	assert.equal(queue.step(), true);
	assert.deepEqual(log, ["a"]);
	assert.equal(queue.step(), true);
	assert.deepEqual(log, ["a", "b"]);
	assert.equal(queue.isEmpty, true);
	assert.equal(queue.step(), false);
});

test("what a task pushes runs before what was already waiting", () => {
	const log = [];
	const queue = new TaskQueue();
	queue.push(new LogTask(log, "a", queue, [new LogTask(log, "a1")]));
	queue.push(new LogTask(log, "b"));
	queue.step();
	assert.equal(queue.hasCaused, true);
	while (queue.step());
	assert.deepEqual(log, ["a", "a1", "b"]);
	assert.equal(queue.hasCaused, false);
});

test("what was caused runs first in, first out, and what it causes after it", () => {
	const log = [];
	const queue = new TaskQueue();
	const a1 = new LogTask(log, "a1", queue, [new LogTask(log, "a1x")]);
	queue.push(new LogTask(log, "a", queue, [a1, new LogTask(log, "a2")]));
	queue.push(new LogTask(log, "b"));
	while (queue.step());
	assert.deepEqual(log, ["a", "a1", "a2", "a1x", "b"]);
});

test("runNow runs ahead of everything waiting; runCaused runs what it caused", () => {
	const log = [];
	const queue = new TaskQueue();
	queue.push(new LogTask(log, "a"));
	queue.runNow(new LogTask(log, "event", queue, [new LogTask(log, "after event")]));
	assert.deepEqual(log, ["event"]);
	assert.equal(queue.size, 2);
	assert.equal(queue.runCaused(), 1);
	assert.deepEqual(log, ["event", "after event"]);
	assert.equal(queue.size, 1);
	while (queue.step());
	assert.deepEqual(log, ["event", "after event", "a"]);
});

test("a task that shouldn't run any more is taken and not run", () => {
	class Stoppable extends LogTask {
		constructor(log, name, signal) {
			super(log, name);
			this.signal = signal;
		}
		get shouldRun() {
			return !this.signal.stopped;
		}
	}
	const log = [];
	const signal = { stopped: false };
	const queue = new TaskQueue();
	queue.push(new Stoppable(log, "first", signal));
	queue.push(new Stoppable(log, "second", signal));
	queue.push(new LogTask(log, "other"));
	queue.step();
	signal.stopped = true;
	assert.equal(queue.step(), true);
	assert.equal(queue.step(), true);
	assert.deepEqual(log, ["first", "other"]);
	queue.runNow(new Stoppable(log, "third", signal));
	assert.deepEqual(log, ["first", "other"]);
});

// A LogTask in a group; what it pushes is in it too.
const inTaskGroup = (group, task) => {
	task.group = group;
	for (const pushed of task.pushes) pushed.group = group;
	return task;
};

test("a task enters its group when pushed and leaves it once taken", () => {
	const log = [];
	const queue = new TaskQueue();
	const group = new TaskGroup();
	const child = new LogTask(log, "a1");
	assert.equal(queue.push(inTaskGroup(group, new LogTask(log, "a", queue, [child]))), true);
	queue.push(new LogTask(log, "b"));
	assert.equal(group.open, 1);
	queue.step();
	// The task left, what it pushed entered.
	assert.equal(group.open, 1);
	assert.equal(group.isDone, false);
	while (queue.step());
	assert.deepEqual(log, ["a", "a1", "b"]);
	assert.equal(group.isDone, true);
	assert.equal(group.tasks, 2);
});

test("the tasks of a cancelled group are taken and not run, and none is pushed", () => {
	const log = [];
	const queue = new TaskQueue();
	const group = new TaskGroup();
	queue.push(inTaskGroup(group, new LogTask(log, "first")));
	queue.push(inTaskGroup(group, new LogTask(log, "second")));
	queue.push(new LogTask(log, "other"));
	queue.step();
	group.cancel();
	assert.equal(queue.push(inTaskGroup(group, new LogTask(log, "third"))), false);
	assert.equal(queue.size, 2);
	queue.runNow(inTaskGroup(group, new LogTask(log, "fourth")));
	assert.equal(group.isDone, false);
	while (queue.step());
	assert.deepEqual(log, ["first", "other"]);
	assert.equal(group.isDone, true);
	assert.equal(group.outcome, "cancelled");
});

test("a task that throws still leaves its group", () => {
	class Broken extends Task {
		run() {
			throw new Error("broken");
		}
	}
	const queue = new TaskQueue();
	const group = new TaskGroup();
	const task = new Broken();
	task.group = group;
	queue.push(task);
	assert.throws(() => queue.step(), /broken/);
	assert.equal(group.isDone, true);
});

test("a task says what it does", () => {
	assert.equal(new Task().shouldRun, true);
	assert.equal(new Task().group, null);
	assert.throws(() => new Task().run());
});
