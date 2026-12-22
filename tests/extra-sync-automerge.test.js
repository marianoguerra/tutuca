import assert from "node:assert/strict";
import { test } from "node:test";
import * as A from "@automerge/automerge";
import { ComponentScope, ComponentType } from "../src/component.js";
import { Choices } from "../src/extra/choice.js";
import { componentPaths } from "../src/extra/moves.js";
import { LiteralsType, MaxLength, NullOrType, StringType as Text } from "../src/extra/schema.js";
import { loadRoot, StorageEngine, Sync } from "../src/extra/sync.js";
import { AutomergeEngine, DocHandle, DocPlain } from "../src/extra/sync-automerge.js";
import { TextOp } from "../src/extra/sync-ops.js";
import { Levels, Plain } from "../src/extra/sync-plain.js";
import { Values } from "../src/extra/values.js";
import { Host } from "../src/host.js";
import { Message } from "../src/message.js";
import { IndexStep, Path } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { infoOf } from "../src/record.js";
import { ArrayType, BooleanType, RecordType, StringType } from "../src/schema.js";

const todoSpec = component({
	name: "Todo",
	model: Schema.Struct({
		title: new StringType(),
		status: new LiteralsType(["todo", "doing", "done"]),
		editing: new BooleanType(),
	}),
}).make({
	on: {
		rename: (draft, { title }) => {
			draft.title = title;
		},
		move: (draft, { status }) => {
			draft.status = status;
		},
	},
});
const listSpec = component({
	name: "List",
	model: Schema.Struct({
		todos: new ArrayType(new ComponentType(todoSpec)),
		tags: new RecordType(new StringType()),
		draft: new StringType(),
	}),
}).make({
	on: {
		add: (draft, { title }, context) => {
			draft.todos.push(context.scope.make("Todo", { title }));
		},
		remove: (draft, { index }) => {
			draft.todos.splice(index, 1);
		},
		tag: (draft, { key, value }) => {
			draft.tags[key] = value;
		},
		type: (draft, { text }) => {
			draft.draft = text;
		},
	},
});
const levels = new Levels().set(todoSpec, { editing: "none" }).set(listSpec, { draft: "local" });
const rootPath = new Path([]);
const todoPath = (index) => new Path([new IndexStep("todos", index)]);

const scopeOf = () => {
	const scope = new ComponentScope("app");
	scope.registerComponent(todoSpec);
	scope.registerComponent(listSpec);
	return scope;
};

// A peer: its own scope (as another page has), a handle on its copy of the document, a host.
const peer = async (doc = undefined, engines = []) => {
	const scope = scopeOf();
	const handle = new DocHandle(A, doc);
	const engine = new AutomergeEngine({ handle, automerge: A });
	const all = [engine, ...engines];
	const root = await loadRoot(all, { scope, make: () => scope.make("List") });
	const host = new Host(root);
	const failed = [];
	const sync = new Sync(host, { scope, levels, on: { failed: ({ error }) => failed.push(error) } });
	sync.attach(...all);
	const send = (path, name, args = {}) => {
		host.send(path, new Message(name, args));
		host.turn();
	};
	return { scope, handle, engine, host, sync, failed, send };
};
// Two peers on one document: what one does, the other merges.
const pair = async () => {
	const a = await peer();
	const b = await peer(A.clone(a.handle.doc()));
	return { a, b };
};
const exchange = (a, b) => {
	const docA = a.handle.doc();
	a.handle.merge(b.handle.doc());
	b.handle.merge(docA);
};
const titles = (host) => host.root.todos.map((todo) => todo.title);

test("an empty document starts from the root, text as text and the rest set whole", async () => {
	const a = await peer();
	a.send(rootPath, "add", { title: "milk" });
	const doc = a.handle.doc();
	assert.equal(typeof doc.todos[0].title, "string");
	assert.ok(A.isImmutableString(doc.todos[0].status));
	assert.ok(A.isImmutableString(doc.$));
	assert.deepEqual(new DocPlain(A).of(doc), {
		$: "List",
		todos: [{ $: "Todo", title: "milk", status: "todo" }],
		tags: {},
	});
});

test("what one peer does, the other shows once it merges", async () => {
	const { a, b } = await pair();
	a.send(rootPath, "add", { title: "milk" });
	a.send(rootPath, "tag", { key: "where", value: "shop" });
	exchange(a, b);
	assert.deepEqual(titles(b.host), ["milk"]);
	assert.deepEqual(b.host.root.tags, { where: "shop" });
	b.send(rootPath, "remove", { index: 0 });
	exchange(a, b);
	assert.deepEqual(titles(a.host), []);
	assert.deepEqual(a.failed, []);
	assert.deepEqual(b.failed, []);
});

test("typing at once in the same text merges both", async () => {
	const { a, b } = await pair();
	a.send(rootPath, "add", { title: "milk" });
	exchange(a, b);
	a.send(todoPath(0), "rename", { title: "oat milk" });
	b.send(todoPath(0), "rename", { title: "milk x2" });
	exchange(a, b);
	assert.equal(a.host.root.todos[0].title, "oat milk x2");
	assert.equal(b.host.root.todos[0].title, "oat milk x2");
});

test("an enum changed at once by both keeps one of them, the same for both", async () => {
	const { a, b } = await pair();
	a.send(rootPath, "add", { title: "milk" });
	exchange(a, b);
	a.send(todoPath(0), "move", { status: "doing" });
	b.send(todoPath(0), "move", { status: "done" });
	exchange(a, b);
	const status = a.host.root.todos[0].status;
	assert.ok(["doing", "done"].includes(status));
	assert.equal(b.host.root.todos[0].status, status);
	assert.ok(A.isImmutableString(a.handle.doc().todos[0].status));
});

test("adds at once by both keep both", async () => {
	const { a, b } = await pair();
	a.send(rootPath, "add", { title: "milk" });
	b.send(rootPath, "add", { title: "eggs" });
	exchange(a, b);
	assert.deepEqual(titles(a.host), titles(b.host));
	assert.deepEqual([...titles(a.host)].sort(), ["eggs", "milk"]);
});

test("what isn't shared stays where it is, and isn't written", async () => {
	const { a, b } = await pair();
	a.send(rootPath, "type", { text: "mine" });
	b.send(rootPath, "add", { title: "eggs" });
	exchange(a, b);
	assert.equal(a.host.root.draft, "mine");
	assert.equal(b.host.root.draft, "");
	assert.equal(Object.hasOwn(a.handle.doc(), "draft"), false);
});

test("what didn't change stays the same instance when a peer's change comes", async () => {
	const { a, b } = await pair();
	a.send(rootPath, "add", { title: "milk" });
	a.send(rootPath, "add", { title: "eggs" });
	exchange(a, b);
	const kept = b.host.root.todos[1];
	a.send(todoPath(0), "rename", { title: "oat milk" });
	exchange(a, b);
	assert.equal(b.host.root.todos[1], kept);
	assert.equal(b.host.root.todos[0].title, "oat milk");
});

test("the engine isn't told of its own writes", async () => {
	const a = await peer();
	let changes = 0;
	a.host.state.subscribe(() => changes++);
	a.send(rootPath, "add", { title: "milk" });
	assert.equal(changes, 1);
});

test("what doesn't fit its field takes the default; what can't be made is reported", async () => {
	const a = await peer();
	a.send(rootPath, "add", { title: "milk" });
	// Changed by something that isn't this app.
	const other = new DocHandle(A, A.clone(a.handle.doc()));
	other.change((doc) => {
		doc.todos[0].title = 7;
	});
	a.handle.merge(other.doc());
	assert.equal(a.host.root.todos[0].title, "");
	// A component this app doesn't have: neither the change nor the whole document can be made.
	other.change((doc) => {
		doc.todos.insertAt(0, { $: new A.ImmutableString("Gone") });
	});
	const before = a.host.root;
	a.handle.merge(other.doc());
	assert.deepEqual(
		a.failed.map((error) => error.message),
		["No component named Gone in app", "No component named Gone in app"],
	);
	assert.equal(a.host.root, before);
	// A map where a list was: the list takes its default.
	other.change((doc) => {
		doc.todos = { not: "a list" };
	});
	a.handle.merge(other.doc());
	assert.deepEqual(a.host.root.todos, []);
});

test("ops that don't fit the document write what it takes for it to be the root", async () => {
	const a = await peer();
	a.send(rootPath, "add", { title: "milk" });
	// The document lost the todo while the root still has it: an edit of it has nowhere to go.
	a.engine.isWriting = true;
	a.handle.change((doc) => {
		doc.todos.deleteAt(0);
	});
	a.engine.isWriting = false;
	a.send(todoPath(0), "rename", { title: "oat milk" });
	assert.deepEqual(new DocPlain(A).of(a.handle.doc()).todos, [
		{ $: "Todo", title: "oat milk", status: "todo" },
	]);
});

test("an edit of a string kept whole is written whole", async () => {
	const a = await peer();
	a.send(rootPath, "tag", { key: "where", value: "shop" });
	// A map of any string is text here, as its type says: a peer may have it whole.
	a.engine.isWriting = true;
	a.handle.change((doc) => {
		doc.tags.where = new A.ImmutableString("shop");
	});
	a.engine.isWriting = false;
	a.send(rootPath, "tag", { key: "where", value: "shops" });
	assert.equal(a.handle.doc().tags.where, "shops");
});

test("an edit that doesn't fit a string kept whole writes what the root holds", async () => {
	const a = await peer();
	a.send(rootPath, "tag", { key: "where", value: "shop" });
	// A peer has it whole and shorter: the edit's index is past its end.
	a.engine.isWriting = true;
	a.handle.change((doc) => {
		doc.tags.where = new A.ImmutableString("sh");
	});
	a.engine.isWriting = false;
	const doc = a.handle.doc();
	assert.equal(a.engine.fits(doc, new TextOp(["tags", "where"], 4, 0, "s")), false);
	assert.equal(a.engine.fits(doc, new TextOp(["tags", "where"], 2, 0, "s")), true);
	a.send(rootPath, "tag", { key: "where", value: "shops" });
	assert.equal(a.handle.doc().tags.where, "shops");
});

test("a string in a struct, or in a list a NullOr holds, is text", () => {
	const cardSpec = component({
		name: "Card",
		model: Schema.Struct({
			size: Schema.Struct({ label: new StringType(), kind: new LiteralsType(["s", "l"]) }),
			notes: new NullOrType(new ArrayType(new StringType())),
		}),
	}).make();
	const scope = new ComponentScope("app");
	scope.registerComponent(cardSpec);
	const card = scope.make("Card", { size: { label: "big", kind: "l" }, notes: ["hi"] });
	const engine = new AutomergeEngine({ handle: new DocHandle(A), automerge: A });
	const doc = engine.toDoc(new Plain("shared").project(card), card, null);
	assert.equal(typeof doc.size.label, "string");
	assert.ok(A.isImmutableString(doc.size.kind));
	assert.equal(typeof doc.notes[0], "string");
});

test("load reads the document, and one changed before attach is brought in", async () => {
	const a = await peer();
	a.send(rootPath, "add", { title: "milk" });
	const scope = scopeOf();
	const handle = new DocHandle(A, A.clone(a.handle.doc()));
	const engine = new AutomergeEngine({ handle, automerge: A });
	const root = await loadRoot([engine], { scope, make: () => scope.make("List") });
	assert.deepEqual(
		root.todos.map((todo) => todo.title),
		["milk"],
	);
	a.send(rootPath, "add", { title: "eggs" });
	handle.merge(a.handle.doc());
	const host = new Host(root);
	new Sync(host, { scope, levels }).attach(engine);
	assert.deepEqual(titles(host), ["milk", "eggs"]);
});

test("with storage: the local fields come from it, the shared from the document", async () => {
	const items = {};
	const storage = {
		getItem: (key) => (Object.hasOwn(items, key) ? items[key] : null),
		setItem: (key, value) => {
			items[key] = value;
		},
	};
	const a = await peer(undefined, [new StorageEngine(storage, "list")]);
	a.send(rootPath, "add", { title: "milk" });
	a.send(rootPath, "type", { text: "mine" });
	const b = await peer(A.clone(a.handle.doc()), [new StorageEngine(storage, "list")]);
	assert.equal(b.host.root.draft, "mine");
	assert.deepEqual(titles(b.host), ["milk"]);
});

test("detach: no more is read or written", async () => {
	const { a, b } = await pair();
	b.sync.detach();
	a.send(rootPath, "add", { title: "milk" });
	exchange(a, b);
	assert.deepEqual(titles(b.host), []);
	assert.equal(b.handle.listeners.size, 0);
});

test("a DocHandle takes a peer's changes as it takes its document", async () => {
	const { a, b } = await pair();
	const before = a.handle.doc();
	a.send(rootPath, "add", { title: "milk" });
	b.handle.applyChanges(A.getChanges(before, a.handle.doc()));
	assert.deepEqual(titles(b.host), ["milk"]);
	// Changes it has already change nothing.
	b.handle.applyChanges(A.getAllChanges(a.handle.doc()));
	assert.deepEqual(titles(b.host), ["milk"]);
	assert.deepEqual(b.failed, []);
});

// What the peers may do, for the convergence property: each message with what makes its args
// from choices.
const text = (values, choices, most) =>
	values.value(new Text({ checks: [new MaxLength(most)] }), choices);
const SENDABLE = [
	["Todo", "rename", (values, choices) => ({ title: text(values, choices, 6) })],
	["Todo", "move", (_values, choices) => ({ status: choices.of(["todo", "doing", "done"]) })],
	["List", "add", (values, choices) => ({ title: text(values, choices, 6) })],
	["List", "remove", (_values, choices) => ({ index: choices.int(0, 3) })],
	[
		"List",
		"tag",
		(values, choices) => ({ key: choices.of(["a", "b"]), value: text(values, choices, 4) }),
	],
	["List", "type", (values, choices) => ({ text: text(values, choices, 4) })],
];
// Where a message to the nth component of a spec goes in a root: null when it has none.
const pathIn = (root, specName, n) => {
	const paths = componentPaths(root).filter(([, held]) => infoOf(held).specName === specName);
	return paths.length === 0 ? null : paths[n % paths.length][0];
};

test("whatever two peers do, and whenever they merge, they end the same", async () => {
	const values = new Values({ scope: scopeOf() });
	const shared = new Plain("shared", levels);
	for (let run = 0; run < 60; run += 1) {
		const choices = Choices.random(11000 + run);
		const steps = [];
		for (let left = choices.int(0, 12); left > 0; left -= 1) {
			if (choices.pick(5) === 0) {
				steps.push({ merge: true });
				continue;
			}
			const [spec, name, args] = choices.of(SENDABLE);
			steps.push({
				peer: choices.pick(2),
				spec,
				name,
				n: choices.pick(100),
				args: args(values, choices),
			});
		}
		const { a, b } = await pair();
		const peers = [a, b];
		for (const s of steps) {
			if (s.merge) {
				exchange(a, b);
				continue;
			}
			const path = pathIn(peers[s.peer].host.root, s.spec, s.n);
			if (path !== null) peers[s.peer].send(path, s.name, s.args);
		}
		exchange(a, b);
		const said = `run ${run}: ${JSON.stringify(steps)}`;
		assert.deepEqual(a.failed, [], said);
		assert.deepEqual(b.failed, [], said);
		assert.deepEqual(shared.project(a.host.root), shared.project(b.host.root), said);
		assert.deepEqual(shared.project(a.host.root), new DocPlain(A).of(a.handle.doc()), said);
	}
});

test("two people typing at once in an empty text both land", async () => {
	const a = await peer();
	a.send(rootPath, "add", { title: "" });
	const b = await peer(A.clone(a.handle.doc()));
	a.send(todoPath(0), "rename", { title: "hey" });
	b.send(todoPath(0), "rename", { title: "yo" });
	a.handle.merge(b.handle.doc());
	b.handle.merge(a.handle.doc());
	const [{ title }] = a.host.root.todos;
	assert.equal(b.host.root.todos[0].title, title);
	assert.ok(title.includes("hey") && title.includes("yo"), title);
});
