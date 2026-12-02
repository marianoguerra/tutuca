import assert from "node:assert/strict";
import { test } from "node:test";
import {
	ArrayType,
	BooleanType,
	isPlainObject,
	NumberType,
	RecordType,
	StringType,
	Type,
} from "../src/schema.js";

test("scalars: valid values, defaults, and no conversion", () => {
	assert.equal(new StringType().is("a"), true);
	assert.equal(new StringType().is(1), false);
	assert.equal(new StringType().makeDefault(), "");
	assert.equal(new NumberType().makeDefault(), 0);
	assert.equal(new BooleanType().makeDefault(), false);
	// "3" is not a number: the default takes its place, it is not turned into 3.
	assert.equal(new NumberType().make("3"), 0);
	assert.equal(new NumberType().make(3), 3);
});

test("a list holds items of one type", () => {
	const names = new ArrayType(new StringType());
	assert.equal(names.is(["a", "b"]), true);
	assert.equal(names.is(["a", 1]), false);
	assert.equal(names.is("a"), false);
	assert.deepEqual(names.makeDefault(), []);
});

test("a map holds values of one type", () => {
	const scores = new RecordType(new NumberType());
	assert.equal(scores.is({ ana: 3 }), true);
	assert.equal(scores.is({ ana: "3" }), false);
	assert.equal(scores.is([3]), false);
	assert.deepEqual(scores.makeDefault(), {});
});

test("a plain object is one written as one: not a Date, a Map or an instance of a class", () => {
	assert.equal(isPlainObject({ a: 1 }), true);
	assert.equal(isPlainObject(Object.create(null)), true);
	for (const value of [null, [], new Date(), new Map(), new (class {})(), "a", 1])
		assert.equal(isPlainObject(value), false);
	const empty = new RecordType(new NumberType());
	assert.equal(empty.is(new Date()), false);
	assert.equal(empty.is(new Map()), false);
});

test("types nest", () => {
	const rows = new ArrayType(new RecordType(new NumberType()));
	assert.equal(rows.is([{ x: 0, y: 0 }]), true);
	assert.equal(rows.is([{ x: "0" }]), false);
	assert.deepEqual(rows.make("nope"), []);
});

test("a new type is a subclass", () => {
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
	assert.throws(() => new Type().make(1));
});
