import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentSpec, ComponentType } from "../src/component.js";
import { SpecTypes, typesIn } from "../src/extra/lint-types.js";
import { AbstractPath, FieldStep, IndexStep } from "../src/path.js";
import { ArrayType, StringType } from "../src/schema.js";

const item = new ComponentSpec("Item", { fields: { title: new StringType() } });
const items = new ArrayType(new ComponentType(item));
const list = new ComponentSpec("List", { fields: { items } });
const types = new SpecTypes();

test("where a path leads, and why it leads nowhere", () => {
	const led = types.leadsTo(list, new AbstractPath([new IndexStep("items", 0)]));
	assert.equal(types.specOfType(led.type), item);
	assert.equal(led.problem, null);
	const lost = types.leadsTo(list, new AbstractPath([new FieldStep("gone")]));
	assert.equal(lost.problem, "List has no field gone (it has items)");
});

test("what a type holds, and every type in it", () => {
	assert.equal(types.specOfType(types.itemTypeOf(items)), item);
	assert.equal(types.itemTypeOf(new StringType()), null);
	assert.equal(types.specOfType(new StringType()), null);
	assert.deepEqual(
		typesIn(items).map((type) => type.kind),
		["Array", "Component"],
	);
});
