import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentScope } from "../src/component.js";
import { Entry, HistoryEngine, Timeline } from "../src/extra/history.js";
import { Engine, StorageEngine, Sync } from "../src/extra/sync.js";
import { SetOp } from "../src/extra/sync-ops.js";
import { Host } from "../src/host.js";
import { Message } from "../src/message.js";
import { Path } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { NumberType } from "../src/schema.js";

const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: new NumberType() }),
}).make({
	on: {
		inc: (draft) => {
			draft.count += 1;
		},
	},
});
const scope = new ComponentScope("app");
scope.registerComponent(counterSpec);

const setup = (options = {}, ...others) => {
	let time = 0;
	const history = new HistoryEngine({ clock: () => time, ...options });
	const host = new Host(scope.make("Counter"));
	new Sync(host, { scope }).attach(history, ...others);
	const inc = (elapsed = 10) => {
		time += elapsed;
		host.send(new Path(), new Message("inc"));
		host.turn();
	};
	return { history, host, inc };
};
const counts = (timeline) => timeline.entries.map((entry) => entry.root.count);

test("a timeline starts with the root before the first change, and has one entry per change", () => {
	const { history, inc } = setup();
	inc();
	inc();
	const { timeline } = history;
	assert.deepEqual(counts(timeline), [0, 1, 2]);
	assert.deepEqual(
		timeline.entries.map((entry) => entry.origin),
		["initial", "change", "change"],
	);
	assert.equal(timeline.cursor, 2);
	assert.ok(timeline.atEnd);
	assert.ok(timeline.current instanceof Entry);
});

test("going back shows a root before, and forward the one after", () => {
	const { history, host, inc } = setup();
	inc();
	inc();
	history.back();
	assert.equal(host.root.count, 1);
	history.toStart();
	assert.equal(host.root.count, 0);
	assert.ok(history.timeline.atStart);
	history.forward();
	assert.equal(host.root.count, 1);
	history.toEnd();
	assert.equal(host.root.count, 2);
	history.goto(1);
	assert.equal(host.root.count, 1);
	assert.equal(history.timeline.size, 3, "travelling isn't recorded");
});

test("a change after going back drops what was after, and starts from there", () => {
	const { history, inc } = setup();
	inc();
	inc();
	history.goto(0);
	inc();
	assert.deepEqual(counts(history.timeline), [0, 1]);
});

test("the other engines follow where it travels; what came from them is said", () => {
	const items = {};
	const storage = {
		getItem: (key) => items[key] ?? null,
		setItem: (key, value) => {
			items[key] = value;
		},
	};
	class Peer extends Engine {
		attach(link) {
			this.link = link;
		}
	}
	const peer = new Peer("peer");
	const { history, inc } = setup({}, new StorageEngine(storage, "counter"), peer);
	inc();
	inc();
	history.back();
	assert.deepEqual(JSON.parse(items.counter), { $: "Counter", count: 1 });
	peer.link.applyOps([new SetOp(["count"], 7)]);
	const last = history.timeline.current;
	assert.equal(last.origin, "external");
	assert.equal(last.label, "peer");
	assert.deepEqual(counts(history.timeline), [0, 1, 7]);
});

test("onChange is told after each change and each move; label says what an entry made here is", () => {
	const told = [];
	const { history, inc } = setup({
		onChange: (timeline) => told.push(timeline.cursor),
		label: (change) => `to ${change.next.count}`,
	});
	inc();
	history.back();
	assert.deepEqual(told, [1, 0]);
	assert.equal(history.timeline.entries[1].label, "to 1");
});

test("past max entries, the closest in time thin out; the first and the current stay", () => {
	const { history, inc } = setup({ max: 4 });
	inc(100);
	inc(1);
	inc(1);
	inc(100);
	inc(1);
	const { timeline } = history;
	assert.equal(timeline.size, 4);
	assert.equal(timeline.entries[0].origin, "initial");
	assert.equal(timeline.current.root.count, 5);
	assert.deepEqual(counts(timeline), [0, 1, 3, 5]);
});

test("a Timeline alone: moves stay within it", () => {
	const timeline = new Timeline();
	assert.equal(timeline.current, null);
	timeline.begin(new Entry("a", { origin: "initial" }));
	timeline.record(new Entry("b"));
	assert.equal(timeline.goto(-5).root, "a");
	assert.equal(timeline.goto(99).root, "b");
	assert.equal(timeline.goto("nope").root, "a");
});

test("detached, it doesn't travel", () => {
	const { history, host, inc } = setup();
	inc();
	history.detach();
	assert.equal(history.back(), null);
	assert.equal(host.root.count, 1);
});

test("attached again after the root changed, the root there is has an entry", () => {
	const history = new HistoryEngine();
	const host = new Host(scope.make("Counter"));
	const sync = new Sync(host, { scope });
	const inc = () => {
		host.send(new Path(), new Message("inc"));
		host.turn();
	};
	sync.attach(history);
	inc();
	sync.detach();
	inc();
	sync.attach(history);
	inc();
	assert.deepEqual(counts(history.timeline), [0, 1, 2, 3]);
	history.back();
	assert.equal(host.root.count, 2);
});
