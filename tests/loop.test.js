import assert from "node:assert/strict";
import { test } from "node:test";
import { Loop } from "../src/loop.js";

const list = { minimum: 5 };
const counts = [7, 2, 9];

test("a loop that says nothing gives every entry, in order", () => {
	assert.deepEqual(new Loop().entries(list, ["a", "b"]), [
		{ key: 0, value: "a", locals: { value: "a", key: 0 }, identity: null },
		{ key: 1, value: "b", locals: { value: "b", key: 1 }, identity: null },
	]);
});

test("a map is gone over as a list is: its keys are where the items are", () => {
	assert.deepEqual(
		new Loop().entries(list, { x: 1, y: 2 }).map(({ key, value }) => [key, value]),
		[
			["x", 1],
			["y", 2],
		],
	);
});

test("filter says which items are shown: the keys stay where the items are", () => {
	const big = new Loop({ filter: (it, count) => count >= it.minimum });
	assert.deepEqual(
		big.entries(list, counts).map((entry) => entry.key),
		[0, 2],
	);
});

test("iter gives the entries shown, in its order, and filter is left out", () => {
	const reversed = new Loop({
		iter: (_it, collection) => [...collection.entries()].reverse(),
		filter: () => false,
	});
	assert.deepEqual(
		reversed.entries(list, counts).map(({ key, value }) => [key, value]),
		[
			[2, 9],
			[1, 2],
			[0, 7],
		],
	);
});

test("enrich gives each item's locals besides value and key", () => {
	const loop = new Loop({ enrich: (it, count) => ({ isBig: count >= it.minimum }) });
	assert.deepEqual(loop.entries(list, [7, 2])[1].locals, { isBig: false, value: 2, key: 1 });
});

test("identity says what each item is known by", () => {
	const loop = new Loop({ identity: (_it, item) => item.id });
	assert.deepEqual(
		loop.entries(list, [{ id: "a" }, { id: "b" }]).map((entry) => entry.identity),
		["a", "b"],
	);
});

test("prepare runs once, and what it gives is handed to the other hooks", () => {
	let prepared = 0;
	const loop = new Loop({
		prepare: (_it, collection) => {
			prepared += 1;
			return Math.max(...collection);
		},
		filter: (_it, count, _key, max) => count < max,
		enrich: (_it, count, _key, max) => ({ below: max - count }),
		identity: (_it, _count, key, max) => `${key}/${max}`,
	});
	assert.deepEqual(loop.entries(list, counts), [
		{ key: 0, value: 7, locals: { below: 2, value: 7, key: 0 }, identity: "0/9" },
		{ key: 1, value: 2, locals: { below: 7, value: 2, key: 1 }, identity: "1/9" },
	]);
	assert.equal(prepared, 1);
});

test("a loop may say what it is of: a field, by name, or another source", () => {
	assert.equal(new Loop().of, null);
	assert.equal(new Loop({ of: "counters" }).of, "counters");
	const source = { collectionIn: () => [], stepFor: () => null };
	assert.equal(new Loop({ of: source }).of, source);
});

test("a collection that is null has nothing to go over", () => {
	assert.deepEqual(new Loop().entries(list, null), []);
});
