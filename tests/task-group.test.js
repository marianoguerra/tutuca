import assert from "node:assert/strict";
import { test } from "node:test";
import { TaskGroup, TaskGroups, Watcher } from "../src/task-group.js";

// A watcher that writes what it is told in a log.
class LogWatcher extends Watcher {
	constructor(log, name, coalesces = false) {
		super();
		this.log = log;
		this.name = name;
		this.coalesces = coalesces;
	}
	settled(group) {
		this.log.push(`${this.name} ${group.outcome} ${group.tasks}`);
	}
	progressed(group) {
		this.log.push(`${this.name} ${group.open} of ${group.tasks}`);
		return this.coalesces;
	}
}
// All a group needs of a task: where it says which group it is in.
const taskIn = (group) => ({ group });
// An ask that keeps a group open, and lets go of it when it is settled.
const askIn = (group) => {
	const ask = {
		outcome: null,
		settle(outcome) {
			ask.outcome = outcome;
			group.letGo(ask);
			return true;
		},
	};
	group.hold(ask);
	return ask;
};

test("a group is done when every task that entered it has left", () => {
	const log = [];
	const group = new TaskGroup(null, new LogWatcher(log, "s"));
	assert.equal(group.enter(taskIn(group)), true);
	assert.equal(group.enter(taskIn(group)), true);
	assert.equal(group.open, 2);
	group.leave();
	assert.equal(group.isDone, false);
	group.leave();
	assert.equal(group.isDone, true);
	assert.deepEqual(log, ["s ok 2"]);
	assert.deepEqual(group.settledReport(), { id: null, outcome: "ok", tasks: 2 });
});

test("a task that enters a group that is done is in none", () => {
	const group = new TaskGroup();
	group.enter(taskIn(group));
	group.leave();
	const late = taskIn(group);
	assert.equal(group.enter(late), true);
	assert.equal(late.group, null);
	assert.equal(group.tasks, 1);
});

test("a group inside another is one thing left of it, and settles first", () => {
	const log = [];
	const outer = new TaskGroup(null, new LogWatcher(log, "outer"));
	const inner = new TaskGroup(outer, new LogWatcher(log, "inner"));
	outer.enter(taskIn(outer));
	// Not until a task enters it.
	assert.equal(outer.open, 1);
	inner.enter(taskIn(inner));
	assert.equal(outer.open, 2);
	assert.equal(outer.tasks, 2);
	outer.leave();
	assert.equal(outer.isDone, false);
	inner.leave();
	assert.deepEqual(log, ["inner ok 1", "outer ok 2"]);
});

test("an ask held keeps the group open until it is let go", () => {
	const group = new TaskGroup();
	group.enter(taskIn(group));
	const ask = askIn(group);
	group.leave();
	assert.equal(group.isDone, false);
	group.letGo(ask);
	assert.equal(group.isDone, true);
	// Once is enough.
	group.letGo(ask);
	assert.equal(group.open, 0);
	assert.equal(group.tasks, 1);
});

test("cancel: nothing more enters, the groups inside go too, the asks are given up", () => {
	const log = [];
	const outer = new TaskGroup(null, new LogWatcher(log, "outer"));
	const inner = new TaskGroup(outer, new LogWatcher(log, "inner"));
	outer.enter(taskIn(outer));
	inner.enter(taskIn(inner));
	const ask = askIn(inner);
	assert.equal(outer.cancel(), true);
	assert.equal(outer.cancel("timeout"), false);
	assert.equal(ask.outcome, "cancelled");
	assert.equal(inner.isCancelled, true);
	assert.equal(inner.cancelled, "cancelled");
	assert.equal(outer.enter(taskIn(outer)), false);
	assert.equal(inner.enter(taskIn(inner)), false);
	// Done only once what had entered has left.
	assert.deepEqual(log, []);
	inner.leave();
	outer.leave();
	assert.deepEqual(log, ["inner cancelled 1", "outer cancelled 2"]);
	assert.equal(outer.cancel(), false);
});

test("a group inside a cancelled one is cancelled, without having been told", () => {
	const outer = new TaskGroup();
	outer.enter(taskIn(outer));
	outer.cancel();
	const inner = new TaskGroup(outer);
	assert.equal(inner.isCancelled, true);
	assert.equal(inner.cancelled, null);
	assert.equal(inner.enter(taskIn(inner)), false);
	assert.equal(inner.isRegistered, false);
});

test("ran tells the watchers of the group and of those around it", () => {
	const log = [];
	const outer = new TaskGroup(null, new LogWatcher(log, "outer"));
	const inner = new TaskGroup(outer, new LogWatcher(log, "inner", true));
	inner.enter(taskIn(inner));
	inner.enter(taskIn(inner));
	inner.ran();
	// The inner watcher said its telling still waits: it is not told again until it is read.
	inner.ran();
	assert.deepEqual(log, ["inner 2 of 2", "outer 1 of 2", "outer 1 of 2"]);
	inner.isProgressQueued = false;
	inner.leave();
	inner.ran();
	assert.deepEqual(log.slice(3), ["inner 1 of 2", "outer 1 of 2"]);
	assert.deepEqual(inner.progressReport(), { id: null, tasks: 2, open: 1 });
});

test("TaskGroups gives ids of its session, and knows a group while it is open", () => {
	const groups = new TaskGroups("monday");
	const first = groups.open(null, null);
	const second = groups.open(first, null);
	assert.equal(first.id, "monday:1");
	assert.equal(second.id, "monday:2");
	assert.equal(second.outer, first);
	// Not before a task enters it.
	assert.equal(groups.cancel("monday:1"), false);
	first.enter(taskIn(first));
	// The same serial, of another session.
	assert.equal(new TaskGroups("tuesday").cancel("monday:1"), false);
	assert.equal(groups.cancel("tuesday:1"), false);
	assert.equal(groups.cancel("monday:1"), true);
	assert.equal(first.cancelled, "cancelled");
	first.leave();
	assert.equal(groups.byId.size, 0);
	assert.equal(groups.cancel("monday:1"), false);
});

test("a time limit starts with the first task, and cancels as a timeout", () => {
	const timers = [];
	const wait = (milliseconds, callback) => {
		const timer = { milliseconds, callback, live: true };
		timers.push(timer);
		return () => {
			timer.live = false;
		};
	};
	const groups = new TaskGroups("s", wait);
	const slow = groups.open(null, null, 50);
	assert.equal(timers.length, 0);
	slow.enter(taskIn(slow));
	assert.equal(timers[0].milliseconds, 50);
	timers[0].callback();
	assert.equal(slow.outcome, "timeout");
	slow.leave();
	// One that is done in time stops waiting.
	const quick = groups.open(null, null, 50);
	quick.enter(taskIn(quick));
	quick.leave();
	assert.equal(timers[1].live, false);
	assert.equal(quick.outcome, "ok");
	assert.throws(() => new TaskGroups("s").open(null, null, 50), /can't wait/);
});
