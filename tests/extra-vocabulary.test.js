import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentScope } from "../src/component.js";
import { NumberType, StringType } from "../src/extra/schema.js";
import {
	DATA,
	IsAType,
	isA,
	Kind,
	listOf,
	orNull,
	sameData,
	Vocabulary,
} from "../src/extra/vocabulary.js";
import { Message } from "../src/message.js";
import { Path } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { infoOf } from "../src/record.js";

// Shapes: classes that hold only data and each other.
class Shape {}
class Circle extends Shape {
	constructor(radius) {
		super();
		this.radius = radius;
	}
}
class Dot extends Circle {}
class Group extends Shape {
	constructor(title, shapes = [], main = null, notes = {}) {
		super();
		this.title = title;
		this.shapes = shapes;
		this.main = main;
		this.notes = notes;
	}
}
const TEXT = new StringType();
const NUMBER = new NumberType();
const SHAPE = isA(Shape);
const vocabulary = new Vocabulary([
	new Kind("Circle", Circle, { radius: NUMBER }, { inherited: true }),
	new Kind("Group", Group, {
		title: TEXT,
		shapes: listOf(SHAPE),
		main: orNull(SHAPE),
		notes: DATA,
	}),
]);
const group = new Group(
	"all",
	[new Circle(1), new Group("inner", [new Circle(2)])],
	new Circle(3),
	{
		by: "me",
		tags: ["a", "b"],
	},
);

test("a kind says a class's name and the type of each of its fields", () => {
	const kind = vocabulary.kindOf(new Circle(1));
	assert.equal(kind.name, "Circle");
	assert.equal(kind.cls, Circle);
	assert.deepEqual(Object.keys(vocabulary.kindOf(group).fields), [
		"title",
		"shapes",
		"main",
		"notes",
	]);
	// What extends a class that says so is written as it; what isn't of the vocabulary has none.
	assert.equal(vocabulary.kindOf(new Dot(1)), kind);
	assert.equal(vocabulary.kindOf(new Shape()), null);
	assert.equal(vocabulary.kindOf("text"), null);
	assert.ok(SHAPE instanceof IsAType);
	assert.equal(SHAPE.is(new Circle(1)), true);
	assert.equal(SHAPE.is({ radius: 1 }), false);
	assert.throws(
		() => new Kind("Circle", Circle, { radius: "number" }),
		/Circle.radius: its type is a Type/,
	);
	assert.throws(
		() => vocabulary.add(new Kind("Circle", Circle, {})),
		/The kind Circle is already said/,
	);
	assert.equal(vocabulary.with([new Kind("Shape", Shape, {})]).kindOf(new Shape()).name, "Shape");
	assert.equal(vocabulary.kindOf(new Shape()), null);
	assert.throws(() => new Kind(Circle, { radius: NUMBER }), /A kind says its name/);
});

test("a kind is written by the name it says, not its class's, which a minifier renames", () => {
	// Two classes a minifier named alike: each is still its own kind, read back as itself.
	const [A, B] = [class e {}, class e {}];
	const renamed = new Vocabulary([
		new Kind("A", A, { n: NUMBER }),
		new Kind("B", B, { n: NUMBER }),
	]);
	const said = renamed.said(Object.assign(new B(), { n: 1 }));
	assert.deepEqual(said, { $: "B", n: 1 });
	assert.ok(renamed.read(said) instanceof B);
});

test("anything of a vocabulary goes to plain data and back", () => {
	const said = vocabulary.said(group);
	assert.deepEqual(said, {
		$: "Group",
		title: "all",
		shapes: [
			{ $: "Circle", radius: 1 },
			{ $: "Group", title: "inner", shapes: [{ $: "Circle", radius: 2 }], main: null, notes: {} },
		],
		main: { $: "Circle", radius: 3 },
		notes: { by: "me", tags: ["a", "b"] },
	});
	assert.deepEqual(JSON.parse(JSON.stringify(said)), said);
	const back = vocabulary.read(said);
	assert.ok(back instanceof Group);
	assert.ok(back.shapes[0] instanceof Circle);
	assert.ok(back.shapes[1].shapes[0] instanceof Circle);
	assert.deepEqual(back, group);
	assert.equal(vocabulary.same(group, back), true);
	assert.equal(vocabulary.same(group, new Group("all")), false);
	assert.deepEqual(vocabulary.said([1, "a", null, undefined, true]), [1, "a", null, null, true]);
	assert.equal(sameData({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }), true);
	assert.equal(sameData({ a: [1] }, { a: { 0: 1 } }), false);
});

test("what can't be written down or read is refused, saying where", () => {
	assert.throws(
		() => vocabulary.said(new Group("all", [new Shape()])),
		/shapes\.0 is a Shape, which is of no kind: it can't be written down/,
	);
	assert.throws(() => vocabulary.said(new Circle(Number.NaN)), /radius is NaN/);
	assert.throws(() => vocabulary.said({ $: "Circle" }), /it has the key \$, which says a kind/);
	assert.throws(
		() => vocabulary.said(new Group("f", [], null, { now: () => 0 })),
		/notes\.now is a/,
	);
	assert.throws(() => vocabulary.read({ $: "Square" }), /it is a Square, which is no kind/);
	assert.throws(
		() => vocabulary.read({ $: "Group", title: 3, shapes: [] }),
		/it: the title of a Group isn't what it takes/,
	);
	assert.throws(
		() => vocabulary.read({ $: "Group", title: "g", shapes: [{ $: "Circle", radius: "big" }] }),
		/shapes\.0: the radius of a Circle isn't what it takes/,
	);
});

test("a kind is made with its fields, or by what it says makes it", () => {
	let made = 0;
	class Counted {
		constructor(n) {
			made += 1;
			this.n = n;
		}
	}
	const plainly = new Vocabulary([new Kind("Counted", Counted, { n: NUMBER })]);
	assert.equal(plainly.read({ $: "Counted", n: 2 }).n, 2);
	assert.equal(made, 0);
	const withNew = new Vocabulary([
		new Kind("Counted", Counted, { n: NUMBER }, { make: ({ n }) => new Counted(n) }),
	]);
	assert.ok(withNew.read({ $: "Counted", n: 2 }) instanceof Counted);
	assert.equal(made, 1);
	const messages = new Vocabulary([
		new Kind(
			"Message",
			Message,
			{ name: TEXT, args: DATA },
			{ make: ({ name, args }) => new Message(name, args) },
		),
	]);
	assert.deepEqual(
		messages.read(messages.said(new Message("add", { n: 1 }))),
		new Message("add", { n: 1 }),
	);
});

test("a component held as data is written with its spec, and made again in a scope", () => {
	const itemSpec = component({ name: "Item", model: Schema.Struct({ title: Schema.String }) }).make(
		{},
	);
	const scope = new ComponentScope("app");
	scope.registerComponent(itemSpec);
	const holding = new Group("with one", [], null, { item: itemSpec.make({ title: "tea" }, scope) });
	const said = vocabulary.said(holding);
	assert.deepEqual(said.notes, { item: { $: "Item", title: "tea" } });
	assert.throws(() => vocabulary.read(said), /notes\.item is a Item, which is no kind/);
	const back = vocabulary.read(said, { scope });
	assert.equal(infoOf(back.notes.item).spec, itemSpec);
	assert.equal(back.notes.item.title, "tea");
	// As a component it holds the item itself, made in the scope given, and reads back the same.
	assert.throws(() => vocabulary.toComponent(holding), /A Item is no kind, and no scope says/);
	const shown = vocabulary.toComponent(holding, { scope });
	assert.equal(infoOf(shown).spec.name, "Group");
	assert.equal(infoOf(shown.notes.item).spec, itemSpec);
	assert.ok(vocabulary.same(vocabulary.fromComponent(shown, { scope }), holding));
});

test("each kind has a component: what it shows is edited, and read back", () => {
	const { scope } = vocabulary;
	assert.equal(vocabulary.scope, scope);
	assert.deepEqual([...scope.sections.get("components").keys()].sort(), ["Circle", "Group"]);
	const shown = vocabulary.toComponent(group);
	assert.equal(infoOf(shown).spec.name, "Group");
	assert.equal(shown.title, "all");
	assert.equal(infoOf(shown.shapes[1].shapes[0]).spec.name, "Circle");
	assert.deepEqual(vocabulary.fromComponent(shown), group);
	// It is edited as a component is: by a message.
	const { spec } = infoOf(shown);
	const next = spec.on.set.handle(shown, new Path(), { field: "title", value: "renamed" }, null);
	assert.throws(
		() => spec.on.set.handle(shown, new Path(), { field: "gone", value: 1 }, null),
		/A Group has no gone/,
	);
	assert.equal(vocabulary.fromComponent(next).title, "renamed");
	assert.ok(vocabulary.fromComponent(next) instanceof Group);
});
