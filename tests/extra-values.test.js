import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentScope } from "../src/component.js";
import { Choices, Discard, every } from "../src/extra/choice.js";
import {
	ArrayType,
	Between,
	BooleanType,
	Filter,
	Int,
	LiteralsType,
	MaxLength,
	MinLength,
	NullOrType,
	NumberType,
	Pattern,
	RecordType,
	StringType,
	StructType,
} from "../src/extra/schema.js";
import { VALUE_SIZES, Values } from "../src/extra/values.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { infoOf } from "../src/record.js";

const itemSpec = component({
	name: "Item",
	model: Schema.Struct({ title: Schema.String, count: Schema.Number }),
}).make({});
const listSpec = component({
	name: "List",
	model: Schema.Struct({ items: Schema.Array(Schema.Component(itemSpec)), open: Schema.Boolean }),
}).make({});
const scope = new ComponentScope("app");
scope.registerComponent(itemSpec);
scope.registerComponent(listSpec);

const TYPES = [
	new StringType(),
	new StringType({ checks: [new MinLength(2), new MaxLength(4)] }),
	new StringType({ checks: [new Pattern(/^[ab]+$/)] }),
	new NumberType(),
	new NumberType({ checks: [new Int(), new Between({ minimum: 3, maximum: 9 })] }),
	new BooleanType(),
	new LiteralsType(["todo", "done"]),
	new NullOrType(new StringType()),
	new ArrayType(new NumberType({ checks: [new Int()] })),
	new RecordType(new BooleanType()),
	new StructType({ name: new StringType(), tags: new ArrayType(new LiteralsType(["a", "b"])) }),
];

const GIVEN_UP = Symbol("given up");
const given = (make) => {
	try {
		return make();
	} catch (error) {
		if (error instanceof Discard) return GIVEN_UP;
		throw error;
	}
};

test("a value made for a type is one the type takes, at each size", () => {
	assert.deepEqual(VALUE_SIZES, ["small", "wide"]);
	for (const size of VALUE_SIZES) {
		const values = new Values({ scope, size });
		for (const type of TYPES)
			for (let seed = 1; seed <= 40; seed += 1) {
				// A small value is tried once: what its type refuses then is given up, not made.
				const made = given(() => values.value(type, Choices.random(seed)));
				if (made === GIVEN_UP && size === "small") continue;
				assert.ok(type.is(made), `${size} ${type.kind}: ${JSON.stringify(made)}`);
			}
	}
});

test("the same choices make the same value, and the lowest the simplest", () => {
	const values = new Values({ scope });
	const struct = TYPES.at(-1);
	const taken = Choices.random(9);
	const made = values.value(struct, taken);
	assert.deepEqual(values.value(struct, Choices.replay(taken.taken)), made);
	const least = (type) => values.value(type, Choices.replay([]));
	assert.equal(least(new StringType()), "");
	assert.equal(least(new NumberType()), 0);
	assert.equal(least(TYPES[4]), 3);
	assert.equal(least(new BooleanType()), false);
	assert.equal(least(new NullOrType(new StringType())), null);
	assert.deepEqual(least(new ArrayType(new NumberType())), []);
	assert.deepEqual(least(struct), { name: "", tags: [] });
	// Numbers are chosen from the one nearest zero outwards.
	const numbers = [0, 1, 2, 3, 4].map((n) =>
		values.value(new NumberType({ checks: [new Int()] }), Choices.replay([n])),
	);
	assert.deepEqual(numbers, [0, 1, -1, 2, -2]);
});

test("small values can be gone through every way", () => {
	const values = new Values({ scope, size: "small" });
	const all = (type) =>
		[...every((choices) => values.value(type, choices))].map(({ value }) => value);
	assert.deepEqual(all(new BooleanType()), [false, true]);
	assert.deepEqual(all(new NumberType({ checks: [new Int()] })), [0, 1, -1]);
	assert.deepEqual(all(new StringType()), ["", "a", "b", "aa", "ab", "ba", "bb"]);
	assert.deepEqual(all(new LiteralsType(["todo", "done"])), ["todo", "done"]);
	assert.equal(all(new ArrayType(new BooleanType())).length, 7);
});

test("what making can't follow is made again, and then given up", () => {
	const even = new NumberType({
		checks: [new Int(), new Filter((n) => n % 2 === 0, { id: "even" })],
	});
	const values = new Values({ scope });
	for (let seed = 1; seed <= 20; seed += 1)
		assert.equal(Math.abs(values.value(even, Choices.random(seed)) % 2), 0);
	const never = new NumberType({ checks: [new Filter(() => false, { id: "never" })] });
	assert.throws(() => values.value(never, Choices.random(1)), Discard);
	assert.throws(() => new Values({ scope, size: "huge" }), /No size huge: small or wide/);
	assert.throws(() => new Values({ scope, depth: 2 }), /Values takes no depth/);
});

test("an instance of a spec is made in the scope, with what it holds", () => {
	const values = new Values({ scope });
	assert.deepEqual(
		values.specs.map((spec) => spec.name),
		["Item", "List"],
	);
	assert.equal(values.specNamed("Item"), itemSpec);
	assert.throws(() => values.specNamed("Gone"), /No component named Gone/);
	let held = 0;
	for (let seed = 1; seed <= 30; seed += 1) {
		const list = values.instance(listSpec, Choices.random(seed));
		assert.equal(infoOf(list).spec, listSpec);
		assert.equal(typeof list.open, "boolean");
		for (const item of list.items) {
			assert.equal(infoOf(item).spec, itemSpec);
			assert.equal(typeof item.title, "string");
		}
		held += list.items.length;
	}
	assert.ok(held > 0);
	assert.deepEqual(values.instance(listSpec, Choices.replay([])).items.length, 0);
});

test("numbers with no whole one between their bounds are made, unless they must be whole", () => {
	const values = new Values({ scope: new ComponentScope("none") });
	const between = Schema.isBetween({ minimum: 0.2, maximum: 0.8 });
	const type = Schema.Number.check(between);
	for (let seed = 0; seed < 50; seed += 1) {
		const made = values.value(type, Choices.random(seed));
		assert.ok(made >= 0.2 && made <= 0.8, String(made));
	}
	const whole = Schema.Number.check(between, Schema.isInt());
	assert.throws(() => values.value(whole, Choices.random(1)), Discard);
});
