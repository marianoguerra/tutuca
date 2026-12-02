import assert from "node:assert/strict";
import { test } from "node:test";
import { MetaSchema } from "../src/extra/meta.js";
import {
	ArrayType,
	GreaterThanOrEqualTo,
	Int,
	LiteralsType,
	MinLength,
	NullOrType,
	NumberType,
	StringType,
	StructType,
} from "../src/extra/schema.js";
import { component } from "../src/porcelain/component.js";

const CARD = "https://example.com/meta/card";
const card = new MetaSchema(
	CARD,
	new StructType({
		title: new StringType({ checks: [new MinLength(1)] }),
		size: new StructType({
			width: new NumberType({
				checks: [new Int(), new GreaterThanOrEqualTo(1)],
				annotations: { default: 2 },
			}),
			height: new NumberType({ checks: [new Int(), new GreaterThanOrEqualTo(1)] }),
		}),
		kind: new LiteralsType(["tool", "view"]),
		icon: new NullOrType(new StringType()),
		tags: new ArrayType(new StructType({ name: new StringType(), weight: new NumberType() })),
	}),
);

const describedBy = (meta) => component({ name: "Thing", meta: { [CARD]: meta } }).make();

test("a schema is a URI and a struct", () => {
	assert.equal(card.uri, CARD);
	assert.throws(() => new MetaSchema("card", new StructType({})), /key is a URI: card/);
	assert.throws(() => new MetaSchema(CARD, new StringType()), /is a StructType/);
});

test("of: what a component says, with what it leaves out as the schema starts it", () => {
	const spec = describedBy({ title: "Notes", size: { height: 3 }, tags: [{ name: "text" }] });
	assert.deepEqual(card.of(spec), {
		title: "Notes",
		size: { width: 2, height: 3 },
		kind: "tool",
		icon: null,
		tags: [{ name: "text", weight: 0 }],
	});
	// A component says what its spec says.
	assert.deepEqual(card.of(spec.make()), card.of(spec));
	assert.equal(Object.isFrozen(card.of(spec).size), true);
	// What the spec was given is left as it was.
	assert.deepEqual(spec.metaFor(CARD).size, { height: 3 });
});

test("of: a component that says nothing gives what has a default", () => {
	const silent = component({ name: "Silent" }).make();
	assert.equal(card.has(silent), false);
	assert.equal(card.has(describedBy({})), true);
	// title has no default that is valid: it stays out.
	assert.deepEqual(card.of(silent), {
		size: { width: 2, height: 1 },
		kind: "tool",
		icon: null,
		tags: [],
	});
	assert.deepEqual(card.problems(silent), []);
});

test("problems: unknown keys, invalid values and keys with no default left out", () => {
	assert.deepEqual(card.problems(describedBy({ title: "Notes" })), []);
	assert.deepEqual(
		card.problems(describedBy({ title: "Notes", size: { width: 0 }, color: "red" })),
		[
			`Thing's meta ${CARD} has no key color`,
			`Thing's meta ${CARD}: size isn't a Struct(width:Number{int,greaterThanOrEqualTo(1)},height:Number{int,greaterThanOrEqualTo(1)})`,
		],
	);
	assert.deepEqual(card.problems(describedBy({ kind: "toy" })), [
		`Thing's meta ${CARD} lacks title, which has no default`,
		`Thing's meta ${CARD}: kind isn't a Literals(["tool","view"])`,
	]);
	assert.deepEqual(card.problems(describedBy("Notes")), [
		`Thing's meta ${CARD} is an object with the schema's keys`,
	]);
});

test("a spec may say something under keys no schema is for", () => {
	const spec = component({ name: "Thing", meta: { [CARD]: { title: "Notes" }, other: 1 } }).make();
	assert.deepEqual(card.problems(spec), []);
	assert.equal(spec.metaFor("other"), 1);
});
