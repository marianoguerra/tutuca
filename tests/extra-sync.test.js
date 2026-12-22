import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentScope, ComponentType } from "../src/component.js";
import { Engine, loadPlain, loadRoot, StorageEngine, Sync } from "../src/extra/sync.js";
import { SetOp } from "../src/extra/sync-ops.js";
import { Levels } from "../src/extra/sync-plain.js";
import { Host } from "../src/host.js";
import { Message } from "../src/message.js";
import { Path } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { update } from "../src/record.js";
import { ArrayType, BooleanType, StringType } from "../src/schema.js";

const todoSpec = component({
	name: "Todo",
	model: Schema.Struct({ title: new StringType(), editing: new BooleanType() }),
}).make();
const listSpec = component({
	name: "List",
	model: Schema.Struct({
		todos: new ArrayType(new ComponentType(todoSpec)),
		draft: new StringType(),
	}),
}).make({
	init: (draft, scope) => {
		draft.todos.push(scope.make("Todo", { title: "start here" }));
	},
	on: {
		add: (draft, { title }) => {
			draft.todos.push(todoSpec.make({ title }, ROOT_SCOPE));
		},
		type: (draft, { text }) => {
			draft.draft = text;
		},
		same: () => {},
	},
});
const ROOT_SCOPE = new ComponentScope("app");
ROOT_SCOPE.registerComponent(todoSpec);
ROOT_SCOPE.registerComponent(listSpec);
const levels = new Levels().set(todoSpec, { editing: "none" }).set(listSpec, { draft: "local" });
const root = new Path([]);

// Writes down what it is told of, and can be made to fail.
class Recorder extends Engine {
	constructor(name, level = "shared") {
		super(name, level);
		this.link = null;
		this.seen = [];
		this.failAt = null;
	}
	attach(link) {
		this.link = link;
	}
	prepare(change) {
		if (this.failAt === "prepare") throw new Error(`${this.name} can't prepare`);
		return change.opsAt(this.link.plain).map((op) => op.toData());
	}
	commit(_change, ops) {
		if (this.failAt === "commit") throw new Error(`${this.name} can't commit`);
		this.seen.push(ops);
	}
	detach() {
		this.link = null;
	}
}

const setup = (...engines) => {
	const host = new Host(ROOT_SCOPE.make("List"));
	const failures = [];
	const failed = ({ engine, error }) => failures.push([engine.name, error.message]);
	const sync = new Sync(host, { scope: ROOT_SCOPE, levels, on: { failed } });
	sync.attach(...engines);
	return { host, sync, failures };
};
const send = (host, name, args = {}) => {
	host.send(root, new Message(name, args));
	host.turn();
};

test("an engine is told of each change, as the ops its level sees", () => {
	const shared = new Recorder("shared");
	const local = new Recorder("local", "local");
	const { host } = setup(shared, local);
	send(host, "add", { title: "milk" });
	send(host, "type", { text: "e" });
	send(host, "same");
	const insert = {
		op: "insert",
		path: ["todos"],
		index: 1,
		values: [{ $: "Todo", title: "milk" }],
	};
	assert.deepEqual(shared.seen, [[insert], []]);
	assert.deepEqual(local.seen, [
		[insert],
		[{ op: "text", path: ["draft"], index: 0, remove: 0, insert: "e" }],
	]);
});

test("an engine that can't prepare a task's change fails the task: nothing changed", () => {
	const first = new Recorder("first");
	const second = new Recorder("second");
	const { host } = setup(first, second);
	second.failAt = "prepare";
	const before = host.root;
	assert.throws(() => send(host, "add", { title: "milk" }), /second can't prepare/);
	assert.equal(host.root, before);
	assert.deepEqual(first.seen, []);
	second.failAt = null;
	send(host, "add", { title: "eggs" });
	assert.equal(host.root.todos.length, 2);
	assert.equal(first.seen.length, 1);
});

test("an engine that can't commit is reported, and the others are still told", () => {
	const first = new Recorder("first");
	const second = new Recorder("second");
	const { host, failures } = setup(first, second);
	first.failAt = "commit";
	send(host, "add", { title: "milk" });
	assert.equal(host.root.todos.length, 2);
	assert.equal(second.seen.length, 1);
	assert.deepEqual(failures, [["first", "first can't commit"]]);
});

test("what an engine applies is shown, and told to the others and not to it", () => {
	const first = new Recorder("first");
	const second = new Recorder("second");
	const { host, failures } = setup(first, second);
	const shown = [];
	host.afterTurn((root) => shown.push(root.todos.map((todo) => todo.title)));
	first.link.applyOps([new SetOp(["todos", 0, "title"], "from afar")]);
	assert.deepEqual(shown, [["from afar"]]);
	assert.deepEqual(first.seen, []);
	assert.deepEqual(second.seen, [[{ op: "set", path: ["todos", 0, "title"], value: "from afar" }]]);
	// What another engine can't prepare is reported: the change happened elsewhere already.
	second.failAt = "prepare";
	first.link.applyOps([new SetOp(["todos", 0, "title"], "again")]);
	assert.equal(host.root.todos[0].title, "again");
	assert.deepEqual(failures, [["second", "second can't prepare"]]);
});

test("what an engine applies while engines are told of a change waits for them all", () => {
	class Echo extends Recorder {
		commit(change, ops) {
			super.commit(change, ops);
			if (change.next.todos.length === 2)
				this.link.applyOps([new SetOp(["todos", 1, "title"], "seen")]);
		}
	}
	const echo = new Echo("echo");
	const after = new Recorder("after");
	const { host } = setup(echo, after);
	send(host, "add", { title: "milk" });
	assert.equal(host.root.todos[1].title, "seen");
	assert.deepEqual(
		after.seen.map((ops) => ops[0].op),
		["insert", "set"],
	);
	assert.equal(echo.seen.length, 1);
});

test("applyPlain brings the root to some plain data, touching only what differs", () => {
	const engine = new Recorder("engine");
	const { host } = setup(engine);
	send(host, "type", { text: "mine" });
	const kept = host.root.todos[0];
	const data = engine.link.project();
	data.todos.push({ $: "Todo", title: "theirs" });
	engine.link.applyPlain(data);
	assert.equal(host.root.todos[0], kept);
	assert.equal(host.root.todos[1].title, "theirs");
	assert.equal(host.root.draft, "mine", "what its level doesn't see stays");
	const same = host.root;
	engine.link.applyPlain(engine.link.project());
	assert.equal(host.root, same);
});

test("detach: no engine is told any more", () => {
	const engine = new Recorder("engine");
	const { host, sync } = setup(engine);
	sync.detach();
	send(host, "add", { title: "milk" });
	assert.deepEqual(engine.seen, []);
	assert.equal(engine.link, null);
	assert.equal(host.state.befores.size, 0);
});

// What localStorage is, as far as the engine goes.
class MemoryStorage {
	constructor() {
		this.items = {};
	}
	getItem(key) {
		return Object.hasOwn(this.items, key) ? this.items[key] : null;
	}
	setItem(key, value) {
		this.items[key] = value;
	}
}

test("StorageEngine keeps the root, and loadRoot makes it again as it was", async () => {
	const storage = new MemoryStorage();
	const make = () => ROOT_SCOPE.make("List");
	const fresh = await loadRoot([new StorageEngine(storage, "list")], { scope: ROOT_SCOPE, make });
	assert.deepEqual(
		fresh.todos.map((todo) => todo.title),
		["start here"],
	);
	const host = new Host(fresh);
	new Sync(host, { scope: ROOT_SCOPE, levels }).attach(new StorageEngine(storage, "list"));
	host.change((root) =>
		update(root, (draft) => {
			draft.todos = [];
			draft.draft = "eg";
		}),
	);
	assert.deepEqual(JSON.parse(storage.items.list), { $: "List", todos: [], draft: "eg" });
	// Read back with no todos: init, which would add one, doesn't run.
	const again = await loadRoot([new StorageEngine(storage, "list")], { scope: ROOT_SCOPE, make });
	assert.deepEqual(again.todos, []);
	assert.equal(again.draft, "eg");
});

test("loadRoot: what is kept here goes under what is shared", async () => {
	class Stored extends Engine {
		constructor(level, data) {
			super(level, level);
			this.data = data;
		}
		load() {
			return Promise.resolve(this.data);
		}
	}
	const shared = new Stored("shared", { $: "List", todos: [{ $: "Todo", title: "theirs" }] });
	const local = new Stored("local", { $: "List", todos: [], draft: "mine" });
	const loaded = await loadRoot([shared, local, new Engine()], { scope: ROOT_SCOPE });
	assert.equal(loaded.draft, "mine");
	assert.equal(loaded.todos[0].title, "theirs");
});

test("loadPlain: an engine that keeps nothing to start from isn't asked, wherever it is", async () => {
	class Stored extends Engine {
		constructor(level, data) {
			super(level, level);
			this.data = data;
			this.loads = 0;
		}
		load() {
			this.loads++;
			return this.data;
		}
	}
	const shared = new Stored("shared", { $: "List", draft: "shared" });
	const local = new Stored("local", { $: "List", draft: "local" });
	const none = new Stored("none", { $: "List", draft: "none" });
	const orders = [
		[shared, none, local],
		[none, local, shared],
		[local, shared, none],
	];
	for (const engines of orders)
		assert.deepEqual(await loadPlain(engines), {
			stored: { $: "List", draft: "shared" },
			level: "local",
		});
	assert.equal(none.loads, 0);
});

test("loadRoot: remake says how what is kept is made again, with the level it has", async () => {
	const storage = new MemoryStorage();
	storage.setItem("list", JSON.stringify({ $: "List", todos: [], draft: "kept" }));
	const engines = [new StorageEngine(storage, "list")];
	const remake = (stored, level) => ({ stored, level });
	assert.deepEqual(await loadRoot(engines, { scope: ROOT_SCOPE, remake }), {
		stored: { $: "List", todos: [], draft: "kept" },
		level: "local",
	});
	const make = () => "made";
	const empty = [new StorageEngine(new MemoryStorage(), "list")];
	assert.equal(await loadRoot(empty, { scope: ROOT_SCOPE, make, remake }), "made");
});

test("a change made as another is told is told after it, once, to every engine", () => {
	const first = new Recorder("first");
	const second = new Recorder("second");
	const host = new Host(ROOT_SCOPE.make("List"));
	const typed = (text) =>
		host.change((root) =>
			update(root, (draft) => {
				draft.todos[0].title = text;
			}),
		);
	// Heard before the Sync is: it changes the root again before the Sync tells of the first.
	let again = true;
	host.state.subscribe(() => {
		if (!again) return;
		again = false;
		typed("second");
	});
	new Sync(host, { scope: ROOT_SCOPE, levels }).attach(first, second);
	typed("first");
	const titles = (engine) => engine.seen.map(([op]) => op.value ?? op.insert);
	assert.deepEqual(
		[titles(first), titles(second)],
		[
			["first", "second"],
			["first", "second"],
		],
	);
});

test("a change made in on.failed, of an engine's change too, is what every engine ends with", () => {
	const data = new Map();
	const storage = {
		getItem: (key) => data.get(key) ?? null,
		setItem: (key, text) => data.set(key, text),
	};
	const host = new Host(ROOT_SCOPE.make("List"));
	const [remote, failing] = [new Recorder("remote"), new Recorder("failing")];
	const failed = () => {
		failing.failAt = null;
		host.change((root) =>
			update(root, (draft) => {
				draft.todos[0].title = "failed to save";
			}),
		);
	};
	const sync = new Sync(host, { scope: ROOT_SCOPE, levels, on: { failed } });
	sync.attach(remote, failing, new StorageEngine(storage, "list"));
	failing.failAt = "commit";
	remote.link.applyOps([new SetOp(["todos", 0, "title"], "from afar")]);
	assert.equal(host.root.todos[0].title, "failed to save");
	assert.equal(JSON.parse(data.get("list")).todos[0].title, "failed to save");
	assert.equal(remote.seen.length, 1, "what was changed here is told to the engine that began it");
});

test("a change refused after it was prepared is told to nobody", () => {
	const engine = new Recorder("engine");
	const { host } = setup(engine);
	const stop = host.state.before(() => {
		throw new Error("refused");
	});
	assert.throws(() => send(host, "add", { title: "milk" }), /refused/);
	stop();
	send(host, "add", { title: "eggs" });
	assert.deepEqual(
		engine.seen.map((ops) => ops.map((op) => op.values[0].title)),
		[["eggs"]],
	);
});
