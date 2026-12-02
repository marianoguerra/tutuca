import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentScope, ComponentType } from "../src/component.js";
import { NullOrType, StructType } from "../src/extra/schema.js";
import {
	DeleteOp,
	InsertOp,
	OpConflictError,
	RemoveOp,
	SetOp,
	TextOp,
} from "../src/extra/sync-ops.js";
import { hydrate, Levels, overlay, Plain, SYNC, typeAt, typedAt } from "../src/extra/sync-plain.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { infoOf, RecordSpec } from "../src/record.js";
import { ArrayType, BooleanType, NumberType, RecordType, StringType } from "../src/schema.js";

const todoSpec = component({
	name: "Todo",
	model: Schema.Struct({
		title: new StringType(),
		done: new BooleanType(),
		editing: new BooleanType(),
	}),
}).make();
const listSpec = component({
	name: "List",
	model: Schema.Struct({
		todos: new ArrayType(new ComponentType(todoSpec)),
		draft: new StringType(),
		counts: new RecordType(new NumberType()),
		first: new ComponentType(todoSpec),
	}),
}).make({
	// A new list has a todo to start with: not one that is read back.
	init: (draft, scope) => {
		draft.first = scope.make("Todo", { title: "start here" });
	},
});
const makeApp = () => {
	const app = new ComponentScope("app");
	app.registerComponent(todoSpec);
	app.registerComponent(listSpec);
	return app;
};
const makeList = (app) =>
	app.make("List", {
		todos: [app.child("work").make("Todo", { title: "milk", editing: true })],
		draft: "eg",
		counts: { open: 1 },
	});
const levels = new Levels().set(todoSpec, { editing: "none" }).set(listSpec, { draft: "local" });

test("project: each component is its ref and the fields its level sees", () => {
	const list = makeList(makeApp());
	const todo = { $: "work/Todo", title: "milk", done: false };
	const first = { $: "Todo", title: "start here", done: false };
	assert.deepEqual(new Plain("shared", levels).project(list), {
		$: "List",
		todos: [todo],
		counts: { open: 1 },
		first,
	});
	assert.deepEqual(new Plain("local", levels).project(list).draft, "eg");
	assert.deepEqual(new Plain("none", levels).project(list).todos[0], { ...todo, editing: true });
	// Without levels everything is shared.
	assert.deepEqual(Object.keys(new Plain().project(list)), [
		"$",
		"todos",
		"draft",
		"counts",
		"first",
	]);
});

test("project refuses what can't be written down, and says where", () => {
	const app = makeApp();
	const plain = new Plain();
	const withCounts = (counts) => ({ ...makeList(app), counts });
	const list = makeList(app);
	const at = (counts) => () =>
		plain.project(Object.assign(Object.create(Object.getPrototypeOf(list)), withCounts(counts)));
	assert.throws(at({ n: Number.NaN }), /counts\/n is NaN: it can't be written down/);
	assert.throws(at({ n: undefined }), /counts\/n is undefined/);
	assert.throws(at({ n: new Date() }), /counts\/n is no plain data/);
	assert.throws(at({ $: 1 }), /counts has the key \$/);
	assert.throws(() => plain.project(todoSpec.make()), /The root is a Todo made in no scope/);
	assert.throws(() => new Plain("everyone"), /No level everyone/);
	assert.throws(() => new Levels().set(todoSpec, { nope: "local" }), /Todo has no field nope/);
	assert.throws(() => new Levels().set(todoSpec, { done: "x" }), /Todo.done: no level x/);
});

test("hydrate makes it again, each component in its scope and without its init", () => {
	const app = makeApp();
	const list = makeList(app);
	const plain = new Plain("none", levels);
	const again = hydrate(JSON.parse(JSON.stringify(plain.project(list))), app);
	assert.deepEqual(plain.project(again), plain.project(list));
	assert.equal(infoOf(again.todos[0]).scope, app.child("work"));
	assert.notEqual(infoOf(again).id, infoOf(list).id);
	// What wasn't written down, or doesn't fit, is the default; what isn't a field is dropped.
	const partial = hydrate({ $: "List", draft: 3, extra: 1, counts: { __proto__: 1 } }, app);
	assert.equal(partial.draft, "");
	assert.equal("extra" in partial, false);
	assert.deepEqual(partial.todos, []);
	assert.throws(() => hydrate({ $: "Nope" }, app), /No component named Nope/);
});

test("overlay: what one level doesn't see comes from the other", () => {
	const local = {
		$: "List",
		draft: "eg",
		todos: [{ $: "Todo", title: "old", editing: true }],
		counts: { a: 1, b: 2 },
	};
	const shared = { $: "List", todos: [{ $: "Todo", title: "new" }], counts: { a: 5 } };
	assert.deepEqual(overlay(local, shared), {
		$: "List",
		todos: [{ $: "Todo", title: "new", editing: true }],
		counts: { a: 5 },
		draft: "eg",
	});
	// Lists that don't hold the same components at the same places: the one on top, as it is.
	const longer = {
		$: "List",
		todos: [
			{ $: "Todo", title: "a" },
			{ $: "Todo", title: "b" },
		],
	};
	assert.deepEqual(overlay(local, longer).todos, longer.todos);
	assert.deepEqual(overlay({ $: "Todo", editing: true }, { $: "List" }), { $: "List" });
});

test("applyTo: ops change the tree, and what they bring is made into components", () => {
	const app = makeApp();
	const list = makeList(app);
	const plain = new Plain("local", levels);
	const next = plain.applyTo(
		list,
		[
			new TextOp(["todos", 0, "title"], 0, 0, "soy "),
			new InsertOp(["todos"], 1, [{ $: "work/Todo", title: "eggs" }]),
			new SetOp(["counts", "open"], 2),
			new SetOp(["first"], { $: "Todo", title: "other" }),
			new SetOp(["draft"], 9),
		],
		app,
	);
	assert.equal(next.todos[0].title, "soy milk");
	// Untouched fields, and the instance, stay: same id, and what the level doesn't see.
	assert.equal(infoOf(next.todos[0]).id, infoOf(list.todos[0]).id);
	assert.equal(next.todos[0].editing, true);
	assert.equal(infoOf(next.todos[1]).scope, app.child("work"));
	assert.equal(next.first.title, "other");
	assert.equal(next.draft, "", "what a field can't hold becomes its default");
	assert.equal(list.todos.length, 1);
	const root = plain.applyTo(list, [new SetOp([], { $: "List", draft: "new" })], app);
	assert.equal(root.draft, "new");
	assert.throws(() => plain.applyTo(list, [new SetOp([], { draft: "x" })], app), OpConflictError);
	assert.throws(() => plain.applyTo(list, [new SetOp(["nope"], 1)], app), /List has no field nope/);
	assert.throws(
		() => plain.applyTo(list, [new SetOp(["todos", 0, "editing"], true)], app),
		/Todo has no field editing/,
	);
});

test("applyTo: no op goes into a field the level doesn't see, and what it brings fits", () => {
	const app = makeApp();
	const list = makeList(app);
	const plain = new Plain(
		"shared",
		new Levels().set(listSpec, { counts: "local" }).set(todoSpec, { editing: "none" }),
	);
	for (const op of [
		new SetOp(["counts", "open"], 2),
		new DeleteOp(["counts", "open"]),
		new SetOp(["todos", 0, "editing"], false),
	])
		assert.throws(() => plain.applyTo(list, [op], app), /has no field (counts|editing)/);
	const shared = new Plain("shared", new Levels().set(listSpec, { todos: "local" }));
	for (const op of [
		new InsertOp(["todos"], 0, []),
		new RemoveOp(["todos"], 0, 1),
		new TextOp(["todos", 0, "title"], 0, 0, "x"),
	])
		assert.throws(() => shared.applyTo(list, [op], app), /List has no field todos/);
	// An item of a list or a map is made as the type says, as a field is.
	const next = new Plain("shared").applyTo(
		list,
		[
			new InsertOp(["todos"], 1, [42]),
			new SetOp(["counts", "open"], "two"),
			new SetOp(["counts", "new"], 3),
		],
		app,
	);
	assert.equal(infoOf(next.todos[1]).spec, todoSpec);
	assert.equal(next.todos[1].title, "");
	assert.equal(next.counts.open, 0);
	assert.equal(next.counts.new, 3);
	assert.equal(list.counts.open, 1);
});

test("a field says how far it goes where it is declared, as an annotation of its type", () => {
	const noteSpec = component({
		name: "Note",
		model: Schema.Struct({
			text: Schema.String,
			draft: Schema.String.annotate({ [SYNC]: "local" }),
			editing: Schema.Boolean.annotate({ "tutuca/sync": "none", default: true }),
			tags: Schema.Array(Schema.String).annotate({ [SYNC]: "shared" }),
		}),
	}).make();
	assert.equal(SYNC, "tutuca/sync");
	const levels = new Levels();
	assert.deepEqual(
		["text", "draft", "editing", "tags"].map((field) => levels.of(noteSpec, field)),
		["shared", "local", "none", "shared"],
	);
	// With nothing else said, a Plain writes each field for those it goes to.
	const scope = new ComponentScope("app");
	scope.registerComponent(noteSpec);
	const note = scope.make("Note", { text: "a", draft: "b" });
	assert.deepEqual(Object.keys(new Plain("shared").project(note)), ["$", "text", "tags"]);
	assert.deepEqual(Object.keys(new Plain("local").project(note)), ["$", "text", "draft", "tags"]);
	assert.deepEqual(new Plain("none").fieldsOf(noteSpec), ["text", "draft", "editing", "tags"]);
	// What is said apart is over what the type says: an app keeps a component otherwise.
	const kept = new Levels().set(noteSpec, { draft: "shared", text: "none" });
	assert.deepEqual(
		["text", "draft", "editing"].map((field) => kept.of(noteSpec, field)),
		["none", "shared", "none"],
	);
	// A level that isn't one is said where it is read.
	const wrong = component({
		name: "Wrong",
		model: Schema.Struct({ draft: Schema.String.annotate({ [SYNC]: "locl" }) }),
	}).make();
	assert.throws(() => levels.of(wrong, "draft"), /Wrong.draft: no level locl/);
	// A type of `schema`'s own says nothing about itself: its fields are shared.
	const plainSpec = new RecordSpec("Bare", { text: new StringType() });
	assert.equal(levels.of(plainSpec, "text"), "shared");
});

test("typedAt: what is at a path, its type as the fields on the way say, and their scope", () => {
	const app = makeApp();
	const list = makeList(app);
	const work = app.child("work");
	const title = typedAt(list, ["todos", 0, "title"]);
	assert.equal(title.value, "milk");
	assert.ok(title.type instanceof StringType);
	assert.equal(title.scope, work);
	const open = typedAt(list, ["counts", "open"]);
	assert.equal(open.value, 1);
	assert.ok(open.type instanceof NumberType);
	assert.equal(open.scope, app);
	assert.deepEqual(typedAt(list, ["todos", 0, "nothing"]), {
		value: undefined,
		type: null,
		scope: work,
	});
	assert.deepEqual(typedAt(list, ["todos", 3, "title"]), {
		value: undefined,
		type: null,
		scope: app,
	});
	assert.deepEqual(typedAt(list, []), { value: list, type: null, scope: null });
	// A name Object.prototype has is no field unless the spec says it.
	assert.equal(typedAt(list, ["constructor"]).type, null);
	assert.equal(new Levels().of(listSpec, "constructor"), "shared");
});

test("typedAt goes into a struct and through a NullOr as into a list or a map", () => {
	const spec = component({
		name: "Card",
		model: Schema.Struct({
			size: new StructType({ label: new StringType(), tags: new ArrayType(new StringType()) }),
			notes: new NullOrType(new ArrayType(new StringType())),
		}),
	}).make();
	const card = spec.make({ size: { label: "big", tags: ["xl"] }, notes: ["hi"] });
	assert.ok(typedAt(card, ["size", "label"]).type instanceof StringType);
	assert.ok(typedAt(card, ["size", "tags", 0]).type instanceof StringType);
	assert.ok(typedAt(card, ["notes", 0]).type instanceof StringType);
	assert.equal(typedAt(card, ["size", "nothing"]).type, null);
});

test("typeAt: the type of what is at a key in a value of a type", () => {
	assert.ok(typeAt(listSpec.fields.todos, 0) instanceof ComponentType);
	assert.ok(typeAt(listSpec.fields.counts, "open") instanceof NumberType);
	const struct = new StructType({ label: new StringType() });
	assert.ok(typeAt(struct, "label") instanceof StringType);
	assert.equal(typeAt(struct, "nothing"), null);
	assert.equal(typeAt(struct, "constructor"), null);
	assert.ok(typeAt(new NullOrType(listSpec.fields.todos), 0) instanceof ComponentType);
	assert.ok(typeAt(new NullOrType(struct), "label") instanceof StringType);
	assert.equal(typeAt(listSpec.fields.draft, 0), null);
	assert.equal(typeAt(null, 0), null);
});

test("applyTo: a plain that takes ops as they are tells the report nothing", () => {
	const app = makeApp();
	const told = [];
	const plain = new Plain("shared");
	const next = plain.applyTo(makeList(app), [new SetOp(["draft"], "new")], app, (migration) =>
		told.push(migration),
	);
	assert.equal(next.draft, "new");
	assert.deepEqual(told, []);
});
