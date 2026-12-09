import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentScope, ComponentType } from "../src/component.js";
import { Choices } from "../src/extra/choice.js";
import { componentPaths } from "../src/extra/moves.js";
import { MaxLength, StringType as Text } from "../src/extra/schema.js";
import { loadRoot, Sync } from "../src/extra/sync.js";
import { Levels, Plain } from "../src/extra/sync-plain.js";
import { MemoryRemote, Relay, RemoteEngine } from "../src/extra/sync-remote.js";
import { Values } from "../src/extra/values.js";
import { Host } from "../src/host.js";
import { Message } from "../src/message.js";
import { IndexStep, Path } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { infoOf } from "../src/record.js";
import { ArrayType, BooleanType, StringType } from "../src/schema.js";

const todoSpec = component({
	name: "Todo",
	model: Schema.Struct({ title: new StringType(), editing: new BooleanType() }),
}).make({
	on: {
		rename: (draft, { title }) => {
			draft.title = title;
		},
		edit: (draft) => {
			draft.editing = true;
		},
	},
});
const listSpec = component({
	name: "List",
	model: Schema.Struct({ todos: new ArrayType(new ComponentType(todoSpec)) }),
}).make({
	on: {
		add: (draft, { title }, context) => {
			draft.todos.push(context.scope.make("Todo", { title }));
		},
		remove: (draft, { index }) => {
			draft.todos.splice(index, 1);
		},
	},
});
const levels = new Levels().set(todoSpec, { editing: "none" });
const plain = new Plain("shared", levels);
const rootPath = new Path([]);
const todoPath = (index) => new Path([new IndexStep("todos", index)]);

// Everything that was asked to run later has run, and what that asked for too.
const settle = async () => {
	for (let i = 0; i < 20; i++) await Promise.resolve();
};

// A client: its own scope tree (as another page would have), host and engine.
const connect = async (remote, name) => {
	const scope = new ComponentScope("app");
	scope.registerComponent(todoSpec);
	scope.registerComponent(listSpec);
	const engine = new RemoteEngine({ transport: remote.connect(), clientId: name });
	const root = await loadRoot([engine], { scope, make: () => scope.make("List") });
	const host = new Host(root);
	const rejected = [];
	const failed = [];
	const on = {
		rejected: ({ ops }) => rejected.push(ops),
		failed: ({ error }) => failed.push(error),
	};
	const sync = new Sync(host, { scope, levels, on });
	sync.attach(engine);
	const send = (path, messageName, args = {}) => {
		host.send(path, new Message(messageName, args));
		host.turn();
	};
	const titles = () => host.root.todos.map((todo) => todo.title);
	return { host, engine, sync, send, titles, rejected, failed };
};

test("the first client gives the remote its root; the next starts from it", async () => {
	const remote = new MemoryRemote();
	const a = await connect(remote, "a");
	a.send(rootPath, "add", { title: "milk" });
	await settle();
	assert.deepEqual(remote.relay.value, { $: "List", todos: [{ $: "Todo", title: "milk" }] });
	const b = await connect(remote, "b");
	assert.deepEqual(b.titles(), ["milk"]);
});

test("what one client changes, the others get", async () => {
	const remote = new MemoryRemote();
	const a = await connect(remote, "a");
	await settle();
	const b = await connect(remote, "b");
	const shown = [];
	b.host.afterTurn((root) => shown.push(root.todos.length));
	a.send(rootPath, "add", { title: "milk" });
	a.send(rootPath, "add", { title: "eggs" });
	await settle();
	assert.deepEqual(b.titles(), ["milk", "eggs"]);
	assert.deepEqual(shown, [2], "the changes made together came as one batch");
	const kept = b.host.root.todos[0];
	b.send(todoPath(1), "rename", { title: "six eggs" });
	await settle();
	assert.deepEqual(a.titles(), ["milk", "six eggs"]);
	assert.equal(b.host.root.todos[0], kept);
	assert.equal(remote.relay.version, 3);
	assert.deepEqual([a.rejected, b.rejected, a.failed, b.failed], [[], [], [], []]);
});

test("what its level doesn't see stays here", async () => {
	const remote = new MemoryRemote();
	const a = await connect(remote, "a");
	a.send(rootPath, "add", { title: "milk" });
	await settle();
	const b = await connect(remote, "b");
	const version = remote.relay.version;
	a.send(todoPath(0), "edit");
	await settle();
	assert.equal(a.host.root.todos[0].editing, true);
	assert.equal(b.host.root.todos[0].editing, false);
	assert.equal(remote.relay.version, version);
	// And what comes from afar leaves it as it is.
	b.send(todoPath(0), "rename", { title: "soy milk" });
	await settle();
	assert.equal(a.host.root.todos[0].title, "soy milk");
	assert.equal(a.host.root.todos[0].editing, true);
});

test("two changes at once: the first to arrive wins, the other is given up and told so", async () => {
	const remote = new MemoryRemote();
	const a = await connect(remote, "a");
	a.send(rootPath, "add", { title: "milk" });
	await settle();
	const b = await connect(remote, "b");
	a.send(todoPath(0), "rename", { title: "from a" });
	b.send(todoPath(0), "rename", { title: "from b" });
	await settle();
	assert.deepEqual(a.titles(), ["from a"]);
	assert.deepEqual(b.titles(), ["from a"]);
	assert.deepEqual(a.rejected, []);
	assert.deepEqual(b.rejected, [[{ op: "set", path: ["todos", 0, "title"], value: "from b" }]]);
	// Both go on from the same place.
	b.send(rootPath, "add", { title: "eggs" });
	await settle();
	assert.deepEqual(a.titles(), ["from a", "eggs"]);
	assert.deepEqual(plain.project(a.host.root), plain.project(b.host.root));
	assert.deepEqual(remote.relay.value, plain.project(a.host.root));
});

test("many clients, many changes in any order: all end the same as the remote", async () => {
	const remote = new MemoryRemote();
	const clients = [await connect(remote, "a")];
	await settle();
	clients.push(await connect(remote, "b"), await connect(remote, "c"));
	let seed = 7;
	const random = (n) => {
		seed = (seed * 16807) % 2147483647;
		return seed % n;
	};
	for (let round = 0; round < 40; round++) {
		const client = clients[random(3)];
		const count = client.host.root.todos.length;
		const what = random(3);
		if (what === 0 || count === 0) client.send(rootPath, "add", { title: `t${round}` });
		else if (what === 1) client.send(todoPath(random(count)), "rename", { title: `r${round}` });
		else client.send(rootPath, "remove", { index: random(count) });
		if (random(2) === 0) await settle();
	}
	await settle();
	const [a, b, c] = clients.map((client) => plain.project(client.host.root));
	assert.deepEqual(a, remote.relay.value);
	assert.deepEqual(b, a);
	assert.deepEqual(c, a);
	assert.deepEqual(
		clients.flatMap((client) => client.failed),
		[],
	);
});

test("a relay applies what was made against its version, and refuses the rest", () => {
	const saved = [];
	const relay = new Relay({ save: (state) => saved.push(state) });
	assert.equal(relay.load(), null);
	const set = (value) => ({ op: "set", path: [], value });
	const batch = (base, ops, seq = 1) => ({ clientId: "a", seq, base, ops });
	assert.deepEqual(relay.receive(batch(0, [set({ n: 1 })])), {
		type: "batch",
		clientId: "a",
		seq: 1,
		version: 1,
		ops: [set({ n: 1 })],
	});
	const reject = { type: "reject", clientId: "a", seq: 2 };
	assert.deepEqual(relay.receive(batch(0, [set({ n: 2 })], 2)), reject, "an old version");
	const twoOps = [
		{ op: "set", path: ["n"], value: 5 },
		{ op: "delete", path: ["nope"] },
	];
	assert.deepEqual(relay.receive(batch(1, twoOps, 2)), reject, "one op doesn't fit: none applied");
	assert.deepEqual(relay.receive(batch(1, [{ op: "swap", path: [] }], 2)), reject);
	assert.deepEqual(relay.receive(batch(1, "ops", 2)), reject);
	assert.deepEqual(relay.load(), { version: 1, value: { n: 1 } });
	assert.deepEqual(saved, [{ version: 1, value: { n: 1 } }]);
});

test("detach: what waited is pushed, and nothing more is heard", async () => {
	const remote = new MemoryRemote();
	const a = await connect(remote, "a");
	await settle();
	const b = await connect(remote, "b");
	a.send(rootPath, "add", { title: "milk" });
	a.sync.detach();
	await settle();
	assert.deepEqual(b.titles(), ["milk"]);
	b.send(rootPath, "add", { title: "eggs" });
	await settle();
	assert.deepEqual(a.titles(), ["milk"]);
	assert.equal(remote.subscribers.size, 1);
});

test("detach with a batch not confirmed: what waited behind it is given up, and said so", async () => {
	const remote = new MemoryRemote();
	const a = await connect(remote, "a");
	await settle();
	a.send(rootPath, "add", { title: "milk" });
	await Promise.resolve(); // The batch is pushed, and not confirmed yet.
	assert.notEqual(a.engine.inflight, null);
	a.send(rootPath, "add", { title: "eggs" });
	a.sync.detach();
	assert.deepEqual(a.rejected, [
		[{ op: "insert", path: ["todos"], index: 1, values: [{ $: "Todo", title: "eggs" }] }],
	]);
	assert.deepEqual(a.engine.pending, []);
});

// Two clients whose changes cross, so that b resyncs; what b's transport loads then is held
// until `release` is called. `restore` makes it load as it did.
const crossed = async () => {
	const remote = new MemoryRemote();
	const a = await connect(remote, "a");
	a.send(rootPath, "add", { title: "milk" });
	await settle();
	const b = await connect(remote, "b");
	const { transport } = b.engine;
	const load = transport.load.bind(transport);
	let release = null;
	transport.load = () =>
		new Promise((resolve, reject) => {
			release = { resolve: () => resolve(load()), reject };
		});
	a.send(todoPath(0), "rename", { title: "from a" });
	b.send(todoPath(0), "rename", { title: "from b" });
	await settle();
	assert.equal(b.engine.isResyncing, true);
	const restore = () => {
		transport.load = load;
	};
	return { remote, a, b, release, restore };
};

test("a resync that can't take what it loaded is over, and says so", async () => {
	const { b, release } = await crossed();
	b.engine.link.applyPlain = () => {
		throw new Error("can't be applied");
	};
	release.resolve();
	await settle();
	assert.deepEqual(
		b.failed.map((error) => error.message),
		["can't be applied"],
	);
	assert.equal(b.engine.isResyncing, false);
});

test("a resync that can't load is over, and says so", async () => {
	const { b, release } = await crossed();
	release.reject(new Error("no remote"));
	await settle();
	assert.deepEqual(
		b.failed.map((error) => error.message),
		["no remote"],
	);
	assert.equal(b.engine.isResyncing, false);
});

test("detach during a resync gives it up: attached again, the client hears and pushes", async () => {
	const { a, b, release, restore } = await crossed();
	b.sync.detach();
	assert.equal(b.engine.isResyncing, false);
	release.resolve();
	await settle();
	assert.deepEqual(b.titles(), ["from b"], "what the given up resync loaded isn't applied");
	restore();
	b.sync.attach(b.engine);
	a.send(rootPath, "add", { title: "eggs" });
	await settle();
	assert.deepEqual(b.titles(), ["from a", "eggs"]);
	b.send(rootPath, "add", { title: "tea" });
	await settle();
	assert.deepEqual(a.titles(), ["from a", "eggs", "tea"]);
	assert.deepEqual(b.failed, []);
});

// What a client may be sent, each with what makes its args from choices.
const text = (values, choices) => values.value(new Text({ checks: [new MaxLength(6)] }), choices);
const SENDABLE = [
	[todoSpec, "rename", (values, choices) => ({ title: text(values, choices) })],
	[todoSpec, "edit", () => ({})],
	[listSpec, "add", (values, choices) => ({ title: text(values, choices) })],
	[listSpec, "remove", (_values, choices) => ({ index: choices.int(0, 3) })],
];
// Where a message to the nth component of a spec goes in a root: null when it has none.
const pathIn = (root, spec, n) => {
	const paths = componentPaths(root).filter(([, held]) => infoOf(held).isOf(spec));
	return paths.length === 0 ? null : paths[n % paths.length][0];
};

test("whatever clients do, at once or not, once it is all through they hold what the remote does", async () => {
	const values = new Values({ scope: new ComponentScope("app") });
	for (let run = 0; run < 60; run += 1) {
		const choices = Choices.random(5000 + run);
		const steps = [];
		for (let left = choices.int(0, 12); left > 0; left -= 1) {
			if (choices.pick(5) === 0) {
				steps.push({ settle: true });
				continue;
			}
			const [spec, name, args] = choices.of(SENDABLE);
			steps.push({
				client: choices.pick(3),
				spec,
				name,
				n: choices.pick(100),
				args: args(values, choices),
			});
		}
		const remote = new MemoryRemote();
		const clients = [];
		for (const name of ["a", "b", "c"]) clients.push(await connect(remote, name));
		for (const s of steps) {
			if (s.settle) {
				await settle();
				continue;
			}
			const { host, send } = clients[s.client];
			const path = pathIn(host.root, s.spec, s.n);
			if (path !== null) send(path, s.name, s.args);
		}
		await settle();
		const said = `run ${run}: ${JSON.stringify(steps.map(({ spec, ...step }) => ({ ...step, spec: spec?.name })))}`;
		for (const { host, failed } of clients) {
			assert.deepEqual(failed, [], said);
			assert.deepEqual(plain.project(host.root), remote.relay.value, said);
		}
	}
});
