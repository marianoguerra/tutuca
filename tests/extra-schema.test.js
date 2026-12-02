import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentScope, ComponentType } from "../src/component.js";
import * as complete from "../src/extra/schema.js";
import {
	AnyType,
	ArrayType,
	Between,
	BooleanType,
	Check,
	Filter,
	GreaterThan,
	GreaterThanOrEqualTo,
	Int,
	LessThan,
	LessThanOrEqualTo,
	LiteralsType,
	MaxLength,
	MaxProperties,
	MinLength,
	MinProperties,
	NoDefaultError,
	NullOrType,
	NumberType,
	Pattern,
	RecordType,
	StringType,
	StructType,
	signatureOf,
	Type,
	UnionType,
} from "../src/extra/schema.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { RecordSpec } from "../src/record.js";
import * as core from "../src/schema.js";

test("it has every type of schema, and each is a Type of schema", () => {
	// Its types: what else it exports (isPlainObject) is no type.
	for (const [name, value] of Object.entries(core))
		if (value === core.Type || value.prototype instanceof core.Type)
			assert.ok(name in complete, `${name} is missing`);
	// And each says the kind schema's says.
	assert.equal(new StringType().kind, new core.StringType().kind);
	assert.equal(
		new ArrayType(new StringType()).kind,
		new core.ArrayType(new core.StringType()).kind,
	);
	assert.ok(new StringType() instanceof core.Type);
	assert.ok(new UnionType([new StringType()]) instanceof core.Type);
});

test("with no checks and no annotations, a type is what schema's is", () => {
	const cases = [
		[(s) => new s.StringType(), ["a", "", 1, null, undefined]],
		[(s) => new s.NumberType(), [3, 0.5, "3", null, undefined]],
		[(s) => new s.BooleanType(), [true, 0, undefined]],
		[(s) => new s.ArrayType(new s.StringType()), [["a"], ["a", 1], "a", undefined]],
		[(s) => new s.RecordType(new s.NumberType()), [{ ana: 3 }, { ana: "3" }, [3], undefined]],
	];
	for (const [typeIn, values] of cases) {
		const [coreType, completeType] = [typeIn(core), typeIn(complete)];
		assert.deepEqual(completeType.makeDefault(), coreType.makeDefault());
		for (const value of values) {
			assert.equal(completeType.is(value), coreType.is(value));
			assert.deepEqual(completeType.make(value), coreType.make(value));
		}
	}
});

test("a struct has exactly its fields, and starts with each made", () => {
	const atLeastOne = new NumberType({ checks: [new GreaterThanOrEqualTo(1)] });
	const point = new StructType({ x: new NumberType(), y: atLeastOne });
	assert.equal(point.is({ x: 1, y: 2 }), true);
	assert.equal(point.is({ x: 1 }), false);
	assert.equal(point.is({ x: 1, y: 2, z: 3 }), false);
	assert.equal(point.is({ x: 1, y: "2" }), false);
	assert.equal(point.is([1, 2]), false);
	assert.deepEqual(point.makeDefault(), { x: 0, y: 1 });
	// It holds schema's types as well, and nests.
	const path = new ArrayType(
		new StructType({ x: new core.NumberType(), y: new core.NumberType() }),
	);
	assert.equal(path.is([{ x: 0, y: 0 }]), true);
	assert.equal(path.is([{ x: 0 }]), false);
	assert.deepEqual(path.make("nope"), []);
});

test("a new type is a subclass, as in schema", () => {
	class EvenType extends Type {
		is(value) {
			return typeof value === "number" && value % 2 === 0;
		}
		makeDefault() {
			return 0;
		}
	}
	assert.equal(new EvenType().make(3), 0);
	assert.equal(new EvenType().make(4), 4);
	// One that doesn't say its kind is of a kind of its own.
	assert.equal(new EvenType().kind, "EvenType");
	assert.throws(() => new Type().make(1));
});

test("annotations: a default of its own, and what is said about a type", () => {
	const annotated = (type, value) => type.annotate({ default: value });
	assert.equal(annotated(new StringType(), "untitled").make(undefined), "untitled");
	assert.equal(new NumberType({ annotations: { default: 7 } }).make("3"), 7);
	assert.equal(annotated(new BooleanType(), true).makeDefault(), true);
	assert.deepEqual(annotated(new ArrayType(new NumberType()), [1, 2]).make(null), [1, 2]);
	const point = new StructType(
		{ x: new NumberType(), y: new NumberType() },
		{ annotations: { default: { x: 1, y: 1 } } },
	);
	assert.deepEqual(point.make("nope"), { x: 1, y: 1 });
	const title = new StringType().annotate({ title: "Title", description: "What it is called" });
	assert.deepEqual(title.annotations, { title: "Title", description: "What it is called" });
	// More said keeps what was said, and what is said is kept as it is.
	assert.equal(title.annotate({ examples: ["Home"] }).annotations.title, "Title");
	assert.ok(Object.isFrozen(title.annotations));
});

test("check and annotate give the type anew: the one they are of isn't changed", () => {
	const text = new StringType();
	const short = text.check(new MaxLength(3));
	assert.notEqual(short, text);
	assert.ok(short instanceof StringType);
	assert.equal(text.is("long text"), true);
	assert.equal(short.is("long text"), false);
	assert.deepEqual(text.checks, []);
	// What it holds comes along.
	const tags = new ArrayType(text).annotate({ default: ["a"] }).check(new MaxLength(2));
	assert.equal(tags.of, text);
	assert.deepEqual(tags.makeDefault(), ["a"]);
	assert.equal(tags.is(["a", "b", "c"]), false);
	assert.throws(() => text.check((value) => value !== ""), /a check is a Check/);
	assert.throws(() => new StringType({ checks: [() => true] }), /a check is a Check/);
});

test("a number: whole, and within bounds", () => {
	const count = new NumberType({ checks: [new Int(), new Between({ minimum: 0, maximum: 10 })] });
	assert.equal(count.is(3), true);
	assert.equal(count.is(3.5), false);
	assert.equal(count.is(-1), false);
	assert.equal(count.is(11), false);
	assert.equal(count.make(11), 0);
	const number = new NumberType();
	assert.equal(number.check(new GreaterThan(2)).is(2), false);
	assert.equal(number.check(new GreaterThanOrEqualTo(2)).is(2), true);
	assert.equal(number.check(new LessThan(2)).is(2), false);
	assert.equal(number.check(new LessThanOrEqualTo(2)).is(2), true);
	// The default is zero, or what its checks suggest when they refuse it.
	assert.equal(number.check(new GreaterThanOrEqualTo(1)).makeDefault(), 1);
	assert.equal(number.check(new LessThanOrEqualTo(-2)).makeDefault(), -2);
	assert.equal(number.check(new Between({ minimum: -5, maximum: 5 })).makeDefault(), 0);
	assert.equal(number.check(new GreaterThan(0)).makeDefault(), 1);
	assert.equal(number.check(new LessThan(0)).makeDefault(), -1);
	assert.equal(number.check(new Between({ minimum: 3, maximum: 5 })).makeDefault(), 3);
});

test("a string: its length and a pattern", () => {
	const code = new StringType({
		checks: [new MinLength(2), new MaxLength(3), new Pattern(/^[a-z]+$/g)],
		annotations: { default: "ab" },
	});
	assert.equal(code.is("abc"), true);
	assert.equal(code.is("abc"), true); // A global pattern doesn't remember the last match.
	assert.equal(code.is("a"), false);
	assert.equal(code.is("abcd"), false);
	assert.equal(code.is("AB"), false);
	assert.equal(code.make("AB"), "ab");
});

test("an array and a record: how many they hold", () => {
	const pair = new ArrayType(new NumberType(), {
		checks: [new MinLength(2), new MaxLength(2)],
		annotations: { default: [0, 0] },
	});
	assert.equal(pair.is([1, 2]), true);
	assert.equal(pair.is([1]), false);
	assert.equal(pair.is([1, 2, 3]), false);
	assert.deepEqual(pair.make([1]), [0, 0]);
	const few = new RecordType(new NumberType(), { checks: [new MaxProperties(1)] });
	assert.equal(few.is({ a: 1 }), true);
	assert.equal(few.is({ a: 1, b: 2 }), false);
	const some = new RecordType(new NumberType(), { checks: [new MinProperties(1)] });
	assert.equal(some.is({}), false);
	assert.equal(some.is({ a: 1 }), true);
});

test("a filter: a check of one's own, a function of a value", () => {
	const even = new NumberType({ checks: [new Filter((n) => n % 2 === 0)] });
	assert.equal(even.is(4), true);
	assert.equal(even.is(3), false);
	assert.equal(even.make(3), 0);
	// A check runs only on values of the type's kind.
	assert.equal(even.is("4"), false);
	const ordered = new StructType(
		{ from: new NumberType(), to: new NumberType() },
		{ checks: [new Filter((range) => range.from <= range.to)] },
	);
	assert.equal(ordered.is({ from: 1, to: 2 }), true);
	assert.equal(ordered.is({ from: 2, to: 1 }), false);
	// A value passes when the function gives true or nothing, and not when it says what is wrong.
	const said = new Filter((text) => (text.length >= 2 ? undefined : "two letters or more"));
	assert.equal(said.test("ab"), true);
	assert.equal(said.test("a"), false);
	assert.throws(() => new Filter("even"), TypeError);
});

test("a check is data: its id, what it was made with, and its signature", () => {
	const atLeastTwo = new MinLength(2);
	assert.equal(atLeastTwo.id, "minLength");
	assert.deepEqual(atLeastTwo.args, [2]);
	assert.equal(atLeastTwo.signature(), "minLength(2)");
	assert.equal(new Int().signature(), "int");
	assert.equal(
		new Between({ minimum: 0, maximum: 9 }).signature(),
		'between({"minimum":0,"maximum":9})',
	);
	assert.equal(new Pattern(/^a/i).signature(), "pattern(/^a/i)");
	assert.equal(new Filter(() => true, { identifier: "Even" }).signature(), "Even");
	// A new kind of check is a subclass that says its id and its test.
	class Odd extends Check {
		get id() {
			return "odd";
		}
		test(value) {
			return value % 2 === 1;
		}
	}
	assert.equal(new NumberType({ checks: [new Odd()] }).is(3), true);
	assert.equal(signatureOf(new NumberType({ checks: [new Odd()] })), "Number{odd}");
	assert.throws(() => new Check().id);
	assert.throws(() => new Check().test(1));
});

test("a default that isn't valid makes the value required", () => {
	const names = new ArrayType(new StringType(), { checks: [new MinLength(1)] });
	assert.deepEqual(names.make(["ana"]), ["ana"]);
	assert.throws(() => names.make(undefined), NoDefaultError);
	const positive = new NumberType({
		checks: [new GreaterThanOrEqualTo(0)],
		annotations: { default: -1 },
	});
	assert.throws(() => positive.make("x"), NoDefaultError);
	// And so in a struct that holds it.
	assert.throws(() => new StructType({ names }).make(undefined), NoDefaultError);
});

test("any: every value but undefined", () => {
	const any = new AnyType();
	for (const value of [0, "", false, null, [], {}]) assert.equal(any.is(value), true);
	assert.equal(any.is(undefined), false);
	assert.equal(any.make(undefined), null);
});

test("literals: one of its values, starting as the first", () => {
	const filter = new LiteralsType(["all", "active", "done"]);
	assert.equal(filter.is("done"), true);
	assert.equal(filter.is("gone"), false);
	assert.equal(filter.make("gone"), "all");
	assert.deepEqual(filter.literals, ["all", "active", "done"]);
	assert.equal(new LiteralsType([1, 2, 3]).annotate({ default: 2 }).makeDefault(), 2);
	assert.throws(() => new LiteralsType([]), TypeError);
});

test("null or a value of a type", () => {
	const due = new NullOrType(new NumberType({ checks: [new GreaterThanOrEqualTo(0)] }));
	assert.equal(due.is(null), true);
	assert.equal(due.is(3), true);
	assert.equal(due.is(-3), false);
	assert.equal(due.is(undefined), false);
	assert.equal(due.make("soon"), null);
});

test("a union: a value of any of several types, starting as the first's default", () => {
	const id = new UnionType([
		new NumberType({ checks: [new Int()] }),
		new StringType({ checks: [new MinLength(1)] }),
	]);
	assert.equal(id.is(3), true);
	assert.equal(id.is("a3"), true);
	assert.equal(id.is(""), false);
	assert.equal(id.is(true), false);
	assert.equal(id.make(true), 0);
	assert.equal(id.members.length, 2);
	assert.throws(() => new UnionType([]), TypeError);
});

test("an option a type doesn't take is refused", () => {
	assert.throws(() => new StringType({ minLength: 1 }), /StringType takes no minLength/);
	assert.throws(() => new BooleanType({ default: true }), TypeError);
});

test("they are a record's fields, and hold schema's and component's types", () => {
	const todoSpec = new RecordSpec("Todo", {
		text: new StringType({ annotations: { default: "write" } }),
		minutes: new NumberType({ checks: [new Int(), new GreaterThanOrEqualTo(5)] }),
		state: new LiteralsType(["open", "done"]),
		tags: new ArrayType(new core.StringType(), { checks: [new MaxLength(2)] }),
	});
	const todo = todoSpec.make({ minutes: 2.5, state: "done", tags: ["a", "b", "c"] });
	const { text, minutes, state, tags } = todo;
	assert.deepEqual(
		{ text, minutes, state, tags },
		{ text: "write", minutes: 5, state: "done", tags: [] },
	);

	const scope = new ComponentScope("app");
	const textSpec = component({
		name: "Text",
		model: Schema.Struct({ text: new StringType() }),
	}).make();
	const imageSpec = component({
		name: "Image",
		model: Schema.Struct({ url: new StringType() }),
	}).make();
	const block = new UnionType([new ComponentType(textSpec), new ComponentType(imageSpec)]);
	assert.equal(block.is(imageSpec.make({}, scope)), true);
	assert.equal(block.is(todo), false);
	assert.equal(block.make(null, scope).text, "");
	const cover = new NullOrType(new ComponentType(imageSpec));
	assert.equal(cover.make(textSpec.make({}, scope), scope), null);
});

test("signatureOf: the same text for types valid for the same values", () => {
	const even = (n) => n % 2 === 0;
	const odd = (n) => n % 2 === 1;
	assert.equal(signatureOf(new StringType()), "String");
	// With no checks it is what schema's is.
	assert.equal(signatureOf(new core.StringType()), "String");
	assert.equal(signatureOf(new core.ArrayType(new core.NumberType())), "Array(Number)");
	assert.equal(signatureOf(new ArrayType(new NumberType())), "Array(Number)");
	assert.equal(signatureOf(new core.RecordType(new core.BooleanType())), "Record(Boolean)");
	assert.equal(
		signatureOf(new NumberType({ checks: [new Int(), new GreaterThanOrEqualTo(0)] })),
		"Number{int,greaterThanOrEqualTo(0)}",
	);
	assert.equal(
		signatureOf(new StringType({ checks: [new MaxLength(3), new Pattern(/^a/)] })),
		"String{maxLength(3),pattern(/^a/)}",
	);
	assert.equal(signatureOf(new LiteralsType(["a", 1])), 'Literals(["a",1])');
	assert.equal(
		signatureOf(
			new StructType({
				id: new NullOrType(new StringType()),
				as: new UnionType([new BooleanType(), new AnyType()]),
				by: new RecordType(new NumberType(), { checks: [new MaxProperties(2)] }),
			}),
		),
		"Struct(id:NullOr(String),as:Union(Boolean|Any),by:Record(Number){maxProperties(2)})",
	);
	// What it is annotated with isn't part of it.
	assert.equal(signatureOf(new NumberType().annotate({ default: 3, title: "Count" })), "Number");
	// A filter is: by its identifier, or by which function it is when it has none.
	const checked = signatureOf(new NumberType({ checks: [new Filter(even)] }));
	assert.equal(signatureOf(new NumberType({ checks: [new Filter(even)] })), checked);
	assert.notEqual(signatureOf(new NumberType({ checks: [new Filter(odd)] })), checked);
	assert.match(checked, /^Number\{filter#\d+\}$/);
	const named = (test) => new NumberType({ checks: [new Filter(test, { identifier: "Even" })] });
	assert.equal(signatureOf(named(even)), "Number{Even}");
	assert.equal(signatureOf(named((n) => n % 2 === 0)), signatureOf(named(even)));
	// A type of a later module: its kind, and the spec it is of.
	const spec = component({ name: "Text" }).make();
	assert.equal(signatureOf(new ComponentType(spec)), "Component(Text)");
	class EvenType extends Type {}
	assert.equal(signatureOf(new EvenType()), "EvenType");
});

test("a Struct with a field named as a method of Object.prototype wants it given", () => {
	assert.equal(new StructType({ constructor: new NumberType() }).accepts({ other: 1 }), false);
	assert.equal(new StructType({ constructor: new NumberType() }).accepts({ constructor: 1 }), true);
});
