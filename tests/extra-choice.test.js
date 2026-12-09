import assert from "node:assert/strict";
import { test } from "node:test";
import {
	Choices,
	Discard,
	every,
	Failure,
	isSimpler,
	mustHold,
	runWith,
	shrink,
	trial,
} from "../src/extra/choice.js";

test("choices follow from a seed, and are kept as they are taken", () => {
	const taken = (seed) => {
		const choices = Choices.random(seed);
		for (const n of [2, 10, 1000, 3]) choices.pick(n);
		return choices.taken;
	};
	assert.deepEqual(taken(7), taken(7));
	assert.notDeepEqual(taken(7), taken(8));
	const choices = Choices.random(1);
	for (let i = 0; i < 200; i += 1) assert.ok(choices.pick(5) < 5);
	assert.deepEqual(choices.sizes.slice(0, 2), [5, 5]);
	assert.ok(choices.int(3, 9) >= 3);
	assert.ok(["a", "b"].includes(choices.of(["a", "b"])));
	assert.equal(typeof choices.bool(), "boolean");
	assert.throws(() => choices.pick(0), Discard);
	assert.throws(() => choices.of([]), /nothing to choose from/);
});

test("a list is run again: what is too high is the highest there is, and past its end the first", () => {
	const choices = Choices.replay([2, 9, 1]);
	assert.deepEqual(
		[choices.pick(5), choices.pick(4), choices.pick(2), choices.pick(7)],
		[2, 3, 1, 0],
	);
	assert.deepEqual(choices.taken, [2, 3, 1, 0]);
	assert.deepEqual(
		runWith((c) => c.int(10, 20) + c.pick(3), [4, 2]),
		{
			choices: [4, 2],
			value: 16,
			error: null,
			discarded: false,
		},
	);
	assert.equal(
		runWith(() => {
			throw new Discard();
		}, []).discarded,
		true,
	);
});

test("a simpler list is shorter, or as long and lower where they first differ", () => {
	assert.equal(isSimpler([9], [0, 0]), true);
	assert.equal(isSimpler([1, 5], [2, 0]), true);
	assert.equal(isSimpler([1, 5], [1, 5]), false);
	assert.equal(isSimpler([2], [1]), false);
});

test("what fails is made as simple as can be: shorter, then lower", () => {
	// It fails when some choice is 7 or more: the simplest is one choice, of 7.
	const fails = (list) => (list.some((n) => n >= 7) ? list : null);
	assert.deepEqual(shrink([3, 12, 0, 9, 4, 11, 2], fails), [7]);
	// It fails when the choices add up to 10 or more.
	const sums = (list) => (list.reduce((sum, n) => sum + n, 0) >= 10 ? list : null);
	const simplest = shrink([8, 3, 9, 6], sums);
	assert.equal(
		simplest.reduce((sum, n) => sum + n, 0),
		10,
	);
	assert.equal(simplest.length, 2);
	// What a list really took, when it is run, is what is kept.
	const taken = shrink([5, 5, 5], (list) => (list.length > 0 ? [list[0]] : null));
	assert.deepEqual(taken, [0]);
	assert.deepEqual(
		shrink([4, 4], () => null),
		[4, 4],
	);
});

test("a trial tries a body on many runs, and gives the simplest that failed", () => {
	assert.equal(
		trial((choices) => {
			assert.ok(choices.int(0, 100) <= 100);
		}),
		null,
	);
	// A list of numbers with one of 50 or more: the simplest is the one number, 50.
	const failure = trial((choices) => {
		const list = [];
		for (let i = choices.int(0, 6); i > 0; i -= 1) list.push(choices.int(0, 100));
		if (list.some((n) => n >= 50)) throw new Error(`too high: ${list}`);
	});
	assert.ok(failure instanceof Failure);
	assert.deepEqual(failure.choices, [1, 50]);
	assert.equal(failure.error.message, "too high: 50");
	assert.match(String(failure), /^Failed with the choices \[1, 50\]: too high: 50$/);
	// The same seed finds the same.
	const again = (seed) =>
		trial(
			(choices) => {
				if (choices.int(0, 1000) % 7 === 3) throw new Error("no");
			},
			{ seed },
		).choices;
	assert.deepEqual(again(3), again(3));
	assert.equal(again(3)[0] % 7, 3);
	// What is given up counts for nothing.
	assert.equal(
		trial((choices) => {
			if (choices.bool()) throw new Discard();
		}),
		null,
	);
	assert.throws(
		() =>
			mustHold((choices) => {
				if (choices.pick(3) === 2) throw new Error("two");
			}),
		/Failed with the choices \[2\]: two/,
	);
	assert.doesNotThrow(() => mustHold(() => {}));
});

test("every way a body can choose is gone through once, in the order of its choices", () => {
	const pairs = [...every((choices) => [choices.pick(2), choices.of(["a", "b", "c"])])];
	assert.deepEqual(
		pairs.map(({ value }) => value.join("")),
		["0a", "0b", "0c", "1a", "1b", "1c"],
	);
	assert.deepEqual(pairs[4].choices, [1, 1]);
	// What is chosen may depend on what was: each way is still gone through once.
	const lists = [
		...every((choices) => {
			const list = [];
			for (let i = choices.int(0, 2); i > 0; i -= 1) list.push(choices.bool());
			return list.map((b) => (b ? "t" : "f")).join("");
		}),
	].map(({ value }) => value);
	assert.deepEqual(lists, ["", "f", "t", "ff", "ft", "tf", "tt"]);
	// What is given up is left out, and `most` ends it.
	const odd = [
		...every((choices) => {
			const n = choices.pick(6);
			if (n % 2 === 0) throw new Discard();
			return n;
		}),
	].map(({ value }) => value);
	assert.deepEqual(odd, [1, 3, 5]);
	assert.equal([...every((choices) => choices.pick(100), { most: 4 })].length, 4);
	assert.deepEqual(
		[...every(() => "one")].map(({ value }) => value),
		["one"],
	);
});
