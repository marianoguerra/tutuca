import assert from "node:assert/strict";
import { test } from "node:test";
import * as A from "@automerge/automerge";
import { AnyComponentType, ComponentScope, ComponentType } from "../src/component.js";
import { NamedComponentType } from "../src/extra/component.js";
import { Int, LiteralsType, NullOrType, NumberType, StructType } from "../src/extra/schema.js";
import { Sync } from "../src/extra/sync.js";
import { AutomergeEngine, DocHandle, DocPlain } from "../src/extra/sync-automerge.js";
import { DeleteOp, InsertOp, SetOp, TextOp } from "../src/extra/sync-ops.js";
import { Levels } from "../src/extra/sync-plain.js";
import {
	carry,
	Fitting,
	FittingPlain,
	fittingPlain,
	isUnknown,
	loadFitted,
	Migration,
	rebuild,
	specOfRef,
} from "../src/extra/sync-versions.js";
import { Host } from "../src/host.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { infoOf } from "../src/record.js";
import { ArrayType, BooleanType, RecordType, StringType } from "../src/schema.js";

// The app as it is now.
const todoSpec = component({
	name: "Todo",
	model: Schema.Struct({
		title: new StringType(),
		status: new LiteralsType(["todo", "done"]),
		points: new NumberType({ checks: [new Int()] }),
		editing: new BooleanType(),
	}),
}).make();
const listSpec = component({
	name: "List",
	model: Schema.Struct({
		todos: new ArrayType(new ComponentType(todoSpec)),
		things: new ArrayType(new AnyComponentType()),
		tags: new RecordType(new StringType()),
		draft: new StringType(),
	}),
}).make();
const levels = new Levels().set(todoSpec, { editing: "none" }).set(listSpec, { draft: "local" });
const scopeOf = () => {
	const scope = new ComponentScope("app");
	scope.registerComponent(todoSpec);
	scope.registerComponent(listSpec);
	return scope;
};

// What another version kept: a field this one doesn't have, a value of another type, a field
// missing, and a component this one has none of.
const stored = () => ({
	$: "List",
	todos: [
		{ $: "Todo", title: "milk", status: "doing", points: 1.5, color: "red" },
		{ $: "Todo", title: "eggs" },
	],
	things: [{ $: "Note", text: "hi", pinned: true }],
	tags: { where: "shop", count: 3 },
});

test("rebuild: what fits is kept, what doesn't takes its default, and it says which", () => {
	const scope = scopeOf();
	const { root, migration } = rebuild(stored(), scope, new FittingPlain("shared", levels));
	assert.deepEqual(
		root.todos.map((todo) => [todo.title, todo.status, todo.points]),
		[
			["milk", "todo", 0],
			["eggs", "todo", 0],
		],
	);
	assert.deepEqual(root.tags, { where: "shop", count: "" });
	assert.ok(migration instanceof Migration);
	assert.deepEqual(migration.dropped, [["todos", 0, "color"]]);
	assert.deepEqual(
		migration.reset.map(({ path, before, after }) => [path.join("/"), before, after]),
		[
			["todos/0/status", "doing", "todo"],
			["todos/0/points", 1.5, 0],
			["tags/count", 3, ""],
		],
	);
	assert.deepEqual(migration.added, [
		["todos", 1, "status"],
		["todos", 1, "points"],
	]);
	assert.deepEqual(migration.unknown, [{ path: ["things", 0], ref: "Note" }]);
});

test("a field the level doesn't see isn't missing", () => {
	const { migration } = rebuild(
		{ $: "List", todos: [], things: [], tags: {} },
		scopeOf(),
		new FittingPlain("shared", levels),
	);
	assert.deepEqual(migration.added, []);
	const local = rebuild(
		{ $: "List", todos: [], things: [], tags: {} },
		scopeOf(),
		new FittingPlain("local", levels),
	);
	assert.deepEqual(local.migration.added, [["draft"]]);
});

test("a component this app doesn't have is kept, and written back as it came", () => {
	const plain = new FittingPlain("shared", levels);
	const { root } = rebuild(stored(), scopeOf(), plain);
	const [note] = root.things;
	assert.ok(isUnknown(note));
	assert.equal(note.ref, "Note");
	assert.deepEqual(plain.project(root).things, [{ $: "Note", text: "hi", pinned: true }]);
});

test("once its ref is one the app has, a set of it makes the real one", () => {
	const scope = scopeOf();
	const plain = new FittingPlain("shared", levels);
	const { root } = rebuild(stored(), scope, plain);
	const noteSpec = component({
		name: "Note",
		model: Schema.Struct({ text: new StringType() }),
	}).make();
	scope.registerComponent(noteSpec);
	const next = plain.applyTo(root, [new TextOp(["things", 0, "text"], 2, 0, "!")], scope);
	assert.ok(!isUnknown(next.things[0]));
	assert.equal(next.things[0].text, "hi!");
});

test("ops into an unknown component land in what it keeps", () => {
	const scope = scopeOf();
	const plain = new FittingPlain("shared", levels);
	const { root } = rebuild(stored(), scope, plain);
	const reports = [];
	const report = (migration) => reports.push(migration);
	const next = plain.applyTo(root, [new TextOp(["things", 0, "text"], 2, 0, "!")], scope, report);
	assert.ok(isUnknown(next.things[0]));
	assert.deepEqual(next.things[0].data, { text: "hi!", pinned: true });
	assert.deepEqual(reports[0].unknown, [{ path: ["things", 0], ref: "Note" }]);
	// One that doesn't fit what it keeps has nowhere to go.
	const same = plain.applyTo(next, [new DeleteOp(["things", 0, "nothing"])], scope, report);
	assert.equal(same, next);
	assert.deepEqual(reports[1].dropped, [["things", 0, "nothing"]]);
});

test("ops from another version: a field this one doesn't have is dropped, a value refused reset", () => {
	const scope = scopeOf();
	const plain = new FittingPlain("shared", levels);
	const root = listSpec.make({ todos: [todoSpec.make({ title: "milk" }, scope)] }, scope);
	const reports = [];
	const next = plain.applyTo(
		root,
		[
			new SetOp(["todos", 0, "color"], "red"),
			new SetOp(["todos", 0, "status"], "doing"),
			new TextOp(["todos", 0, "status"], 0, 4, "done"),
			new InsertOp(["todos"], 1, [{ $: "Todo", title: "eggs", points: "many" }]),
		],
		scope,
		(migration) => reports.push(migration),
	);
	assert.deepEqual(
		next.todos.map((todo) => [todo.title, todo.status, todo.points]),
		[
			["milk", "done", 0],
			["eggs", "todo", 0],
		],
	);
	const [migration] = reports;
	assert.deepEqual(migration.dropped, [["todos", 0, "color"]]);
	assert.deepEqual(
		migration.reset.map(({ path }) => path.join("/")),
		["todos/0/status", "todos/1/points"],
	);
	// With nothing to say, nothing is said.
	plain.applyTo(next, [new SetOp(["todos", 0, "title"], "oat milk")], scope, () => {
		throw new Error("no report");
	});
});

test("an edit that leaves a string its type refuses takes the default", () => {
	const scope = scopeOf();
	const plain = new FittingPlain("shared", levels);
	const root = listSpec.make({ todos: [todoSpec.make({ status: "done" }, scope)] }, scope);
	const reports = [];
	const next = plain.applyTo(
		root,
		[new TextOp(["todos", 0, "status"], 0, 1, "Z")],
		scope,
		(migration) => reports.push(migration),
	);
	assert.equal(next.todos[0].status, "todo");
	assert.deepEqual(reports[0].reset, [
		{ path: ["todos", 0, "status"], before: "Zone", after: "todo" },
	]);
});

test("in a struct, or in a list a NullOr holds, only what doesn't fit takes its default", () => {
	const cardSpec = component({
		name: "Card",
		model: Schema.Struct({
			size: new StructType({ label: new StringType(), width: new NumberType() }),
			marks: new NullOrType(new ArrayType(new NumberType())),
		}),
	}).make();
	const scope = new ComponentScope("app");
	scope.registerComponent(cardSpec);
	const { root, migration } = rebuild(
		{ $: "Card", size: { label: "big", width: "wide" }, marks: [1, "two", 3] },
		scope,
		new FittingPlain("shared"),
	);
	assert.deepEqual(root.size, { label: "big", width: 0 });
	assert.deepEqual(root.marks, [1, 0, 3]);
	assert.deepEqual(migration.reset, [
		{ path: ["size", "width"], before: "wide", after: 0 },
		{ path: ["marks", 1], before: "two", after: 0 },
	]);
});

test("a default is made in the scope of the component its field is in", () => {
	const lidSpec = component({
		name: "Lid",
		model: Schema.Struct({ color: new StringType() }),
	}).make();
	const boxSpec = component({
		name: "Box",
		model: Schema.Struct({
			lid: new NamedComponentType("Lid"),
			lids: new ArrayType(new NamedComponentType("Lid")),
		}),
	}).make();
	// Both are in a scope under the root, which finds neither.
	const app = new ComponentScope("app");
	const kit = app.child("kit");
	kit.registerComponent(lidSpec);
	kit.registerComponent(boxSpec);
	const { root, migration } = rebuild(
		{ $: "kit/Box", lid: 7, lids: [{ $: "kit/Lid", color: "red" }, 8] },
		app,
		new FittingPlain("shared"),
	);
	assert.equal(root.lid.color, "");
	assert.deepEqual(
		root.lids.map((lid) => lid.color),
		["red", ""],
	);
	assert.deepEqual(
		migration.reset.map(({ path }) => path),
		[["lid"], ["lids", 1]],
	);
	// An op from a peer is fitted in the same scope.
	const plain = new FittingPlain("shared");
	const next = plain.applyTo(root, [new SetOp(["lid"], 9)], app);
	assert.equal(next.lid.color, "");
	assert.equal(infoOf(next.lid).scope, kit);
});

test("carry: the root of the code before an edit, made with the components after it", () => {
	const before = scopeOf();
	const root = listSpec.make(
		{ todos: [todoSpec.make({ title: "milk", points: 2 }, before)] },
		before,
	);
	// The edit: points are text now, and a todo has a due date.
	const after = new ComponentScope("app");
	const newTodo = component({
		name: "Todo",
		model: Schema.Struct({
			title: new StringType(),
			points: new StringType(),
			due: new StringType(),
		}),
	}).make();
	after.registerComponent(newTodo);
	after.registerComponent(
		component({
			name: "List",
			model: Schema.Struct({
				...listSpec.fields,
				todos: new ArrayType(new ComponentType(newTodo)),
			}),
		}).make(),
	);
	const { root: carried, migration } = carry(root, after);
	assert.equal(carried.todos[0].title, "milk");
	assert.equal(carried.todos[0].points, "");
	assert.ok(carried.todos[0].due === "");
	assert.deepEqual(migration.added, [["todos", 0, "due"]]);
	assert.deepEqual(migration.dropped.map((path) => path.at(-1)).sort(), ["editing", "status"]);
});

test("carry: given a fitting, it is what writes the root down and finds its components", () => {
	const before = scopeOf();
	const root = listSpec.make({ todos: [todoSpec.make({ title: "milk" }, before)] }, before);
	// A scope that has none of them: the fitting looks where they are.
	const empty = new ComponentScope("empty");
	class Elsewhere extends Fitting {
		find(ref) {
			return super.find(ref) ?? specOfRef(before, ref);
		}
	}
	assert.throws(() => carry(root, empty), /No component named List is the root here/);
	const fitting = new Elsewhere(empty, new FittingPlain("none"));
	const { root: carried, migration } = carry(root, empty, fitting);
	assert.equal(carried.todos[0].title, "milk");
	assert.equal(migration, fitting.migration);
	assert.ok(migration.isEmpty);
});

test("loadFitted: the stored root made to fit, and what that did told", async () => {
	const scope = scopeOf();
	const told = [];
	const engine = { level: "shared", load: () => stored() };
	const root = await loadFitted([engine], {
		scope,
		levels,
		make: () => listSpec.make({}, scope),
		onMigrated: (migration) => told.push(migration),
	});
	assert.equal(root.todos.length, 2);
	assert.equal(told.length, 1);
	const none = { level: "shared", load: () => null };
	const made = await loadFitted([none], { scope, make: () => "made" });
	assert.equal(made, "made");
});

test("specOfRef: the spec a ref names and its scope, or null", () => {
	const scope = scopeOf();
	assert.equal(specOfRef(scope, "Todo").spec, todoSpec);
	assert.equal(specOfRef(scope, "Gone"), null);
	assert.equal(specOfRef(scope, "a//b"), null);
});

test("with Automerge: a peer on a newer version, its fields kept for it and the rest merged", () => {
	const newTodo = component({
		name: "Todo",
		model: Schema.Struct({ ...todoSpec.fields, color: new StringType() }),
	}).make();
	const newList = component({
		name: "List",
		model: Schema.Struct({ ...listSpec.fields, todos: new ArrayType(new ComponentType(newTodo)) }),
	}).make();
	const newLevels = new Levels().set(newTodo, { editing: "none" }).set(newList, { draft: "local" });
	const newer = new ComponentScope("app");
	newer.registerComponent(newTodo);
	newer.registerComponent(newList);
	const peer = (scope, doc, levels) => {
		const handle = new DocHandle(A, doc);
		const engine = new AutomergeEngine({ handle, automerge: A });
		const host = new Host(scope.make("List"));
		const migrated = [];
		const failed = [];
		const sync = new Sync(host, {
			scope,
			levels,
			plain: fittingPlain,
			on: {
				migrated: ({ migration }) => migrated.push(migration),
				failed: ({ error }) => failed.push(error),
			},
		});
		sync.attach(engine);
		return { handle, host, migrated, failed };
	};
	const a = peer(newer, undefined, newLevels);
	const b = peer(scopeOf(), A.clone(a.handle.doc()), levels);
	a.host.change((root) =>
		newList.remake(
			{
				...root,
				todos: [newTodo.make({ title: "milk", color: "red" }, newer)],
				things: [newer.make("Todo", { title: "x" })],
			},
			newer,
		),
	);
	b.handle.merge(a.handle.doc());
	assert.deepEqual(b.failed, []);
	assert.equal(b.host.root.todos[0].title, "milk");
	assert.deepEqual(b.migrated.at(-1).dropped, [
		["things", 0, "color"],
		["todos", 0, "color"],
	]);
	// b's edit leaves the field it doesn't know as it is in the document.
	const scope = scopeOf();
	b.host.change((root) =>
		listSpec.remake({ ...root, todos: [todoSpec.make({ title: "oat milk" }, scope)] }, scope),
	);
	a.handle.merge(b.handle.doc());
	const doc = new DocPlain(A).of(a.handle.doc());
	assert.equal(doc.todos[0].title, "oat milk");
	assert.equal(doc.todos[0].color, "red");
	assert.equal(a.host.root.todos[0].color, "red");
	assert.deepEqual(a.failed, []);
});

test("a $ the data only inherits doesn't make it a component", () => {
	const data = Object.assign(Object.create({ $: "List" }), { todos: [], things: [], tags: {} });
	assert.throws(() => rebuild(data, scopeOf()), /The root is a component/);
});
