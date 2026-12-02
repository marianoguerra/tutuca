import assert from "node:assert/strict";
import { test } from "node:test";
import { Seeded } from "../src/extra/seeded.js";

test("a clock that moves when told, ids that count up, numbers that follow from the seed", () => {
	const seeded = new Seeded({ seed: 3, start: 100 });
	assert.equal(seeded.now(), 100);
	assert.equal(seeded.advance(50), 150);
	assert.equal(seeded.now(), 150);
	assert.deepEqual(
		[seeded.uuid(), seeded.uuid()],
		["00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002"],
	);
	const rolls = [seeded.random(), seeded.random(), seeded.random()];
	for (const roll of rolls) assert.ok(roll >= 0 && roll < 1);
	assert.equal(new Set(rolls).size, 3);
	// The same seed gives the same numbers, and another seed others.
	const again = new Seeded({ seed: 3 });
	assert.deepEqual([again.random(), again.random(), again.random()], rolls);
	assert.notEqual(new Seeded({ seed: 4 }).random(), rolls[0]);
});

test("given is what a host takes of it", () => {
	const seeded = new Seeded();
	const { now, uuid, random } = seeded.given;
	assert.equal(now(), 0);
	seeded.advance(5);
	assert.equal(now(), 5);
	assert.equal(uuid(), "00000000-0000-4000-8000-000000000001");
	assert.equal(typeof random(), "number");
});
