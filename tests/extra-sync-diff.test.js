import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentScope, ComponentType } from "../src/component.js";
import { diff } from "../src/extra/sync-diff.js";
import { applyOps } from "../src/extra/sync-ops.js";
import { Levels, Plain } from "../src/extra/sync-plain.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { update } from "../src/record.js";
import { ArrayType, BooleanType, NumberType, RecordType, StringType } from "../src/schema.js";

const todoSpec = component({
	name: "Todo",
	model: Schema.Struct({
		title: new StringType(),
		done: new BooleanType(),
		editing: new BooleanType(),
	}),
}).make();
const noteSpec = component({
	name: "Note",
	model: Schema.Struct({ title: new StringType() }),
}).make();
const listSpec = component({
	name: "List",
	model: Schema.Struct({
		todos: new ArrayType(new ComponentType(todoSpec)),
		counts: new RecordType(new NumberType()),
		tags: new ArrayType(new StringType()),
	}),
}).make();
const app = new ComponentScope("app");
for (const spec of [todoSpec, noteSpec, listSpec]) app.registerComponent(spec);
const plain = new Plain("shared", new Levels().set(todoSpec, { editing: "none" }));
const titles = ["a", "b", "c", "d"];
const list = app.make("List", {
	todos: titles.map((title) => app.make("Todo", { title })),
	counts: { open: 4, late: 1 },
	tags: ["x", "y"],
});
const opsOf = (change) => {
	const next = update(list, change);
	const ops = diff(list, next, plain);
	// Whatever they are, they turn the one's plain data into the other's.
	assert.deepEqual(applyOps(plain.project(list), ops), plain.project(next));
	return ops.map((op) => op.toData());
};

test("what didn't change gives no ops", () => {
	assert.deepEqual(
		opsOf(() => {}),
		[],
	);
	assert.deepEqual(diff(list, list, plain), []);
});

test("a field that changed is set where it is; a text is spliced", () => {
	assert.deepEqual(
		opsOf((draft) => {
			draft.todos[1].done = true;
			draft.todos[2].title = "cc";
			draft.todos[3].title = "new";
		}),
		[
			{ op: "set", path: ["todos", 1, "done"], value: true },
			{ op: "text", path: ["todos", 2, "title"], index: 1, remove: 0, insert: "c" },
			{ op: "set", path: ["todos", 3, "title"], value: "new" },
		],
	);
});

test("a field its level doesn't see gives no ops", () => {
	assert.deepEqual(
		opsOf((draft) => {
			draft.todos[0].editing = true;
		}),
		[],
	);
});

test("a list: what left is removed, what came is inserted, what stayed isn't touched", () => {
	assert.deepEqual(
		opsOf((draft) => {
			draft.todos.splice(1, 2);
			draft.todos.push(app.child("work").make("Todo", { title: "e" }));
			draft.tags.unshift("w");
		}),
		[
			{ op: "remove", path: ["todos"], index: 1, count: 2 },
			{
				op: "insert",
				path: ["todos"],
				index: 2,
				values: [{ $: "work/Todo", title: "e", done: false }],
			},
			{ op: "insert", path: ["tags"], index: 0, values: ["w"] },
		],
	);
	// Moved: taken from where it was and put where it is.
	const moved = opsOf((draft) => {
		draft.todos.push(draft.todos.shift());
	});
	assert.deepEqual(
		moved.map((op) => [op.op, op.index]),
		[
			["remove", 0],
			["insert", 3],
		],
	);
});

test("a map: a key that left is deleted, one that came is set", () => {
	assert.deepEqual(
		opsOf((draft) => {
			delete draft.counts.late;
			draft.counts.done = 2;
			draft.counts.open = 3;
		}),
		[
			{ op: "delete", path: ["counts", "late"] },
			{ op: "set", path: ["counts", "open"], value: 3 },
			{ op: "set", path: ["counts", "done"], value: 2 },
		],
	);
});

test("a component of another ref in its place is set whole", () => {
	const holderSpec = component({
		name: "Holder",
		model: Schema.Struct({ item: new ComponentType(todoSpec) }),
	}).make();
	app.registerComponent(holderSpec);
	const holder = app.make("Holder");
	const elsewhere = update(holder, (draft) => {
		draft.item = app.child("work").make("Todo", { title: "t" });
	});
	assert.deepEqual(
		diff(holder, elsewhere, plain).map((op) => op.toData()),
		[{ op: "set", path: ["item"], value: { $: "work/Todo", title: "t", done: false } }],
	);
	// The same ref: another instance of it is the same component with other fields.
	const other = update(holder, (draft) => {
		draft.item = app.make("Todo", { title: "t" });
	});
	assert.deepEqual(
		diff(holder, other, plain).map((op) => op.toData()),
		[{ op: "text", path: ["item", "title"], index: 0, remove: 0, insert: "t" }],
	);
});

test("two trees of plain data are compared the same way", () => {
	const copy = (value) => structuredClone(value);
	const a = plain.project(list);
	const b = plain.project(
		update(list, (draft) => {
			draft.todos[0].title = "ab";
			draft.todos.pop();
			delete draft.counts.late;
		}),
	);
	const ops = diff(a, b, plain, copy);
	assert.deepEqual(
		ops.map((op) => op.toData()),
		[
			{ op: "text", path: ["todos", 0, "title"], index: 1, remove: 0, insert: "b" },
			{ op: "remove", path: ["todos"], index: 3, count: 1 },
			{ op: "delete", path: ["counts", "late"] },
		],
	);
	assert.deepEqual(applyOps(a, ops), b);
});

test("text put where there was none is an edit", () => {
	assert.deepEqual(
		diff({ a: "" }, { a: "hey" }, plain, structuredClone).map((op) => op.toData()),
		[{ op: "text", path: ["a"], index: 0, remove: 0, insert: "hey" }],
	);
});

test("in plain data, a list's items are the same when they hold the same", () => {
	const item = (title) => ({ $: "Todo", title });
	const before = { list: ["{}", item("a"), item("b"), item("c")] };
	const after = { list: [{}, item("b"), item("c")] };
	const ops = diff(before, after, plain, (value) => structuredClone(value));
	assert.deepEqual(applyOps(structuredClone(before), ops), after);
	assert.deepEqual(
		ops.map((op) => op.toData()),
		[
			{ op: "set", path: ["list", 0], value: {} },
			{ op: "remove", path: ["list"], index: 1, count: 1 },
		],
	);
});
