import assert from "node:assert/strict";
import { test } from "node:test";
import { assignsToThis, contextUsedBy, worldReadsIn } from "../src/extra/lint-source.js";

test("the calls whose results differ between runs, with what to call instead", () => {
	assert.deepEqual(
		worldReadsIn((draft) => {
			draft.at = Date.now() + Math.random();
		}).map(({ call, instead }) => [call, instead]),
		[
			["Date.now()", "context.now()"],
			["Math.random()", "context.random()"],
		],
	);
	assert.deepEqual(
		worldReadsIn((draft, _args, context) => {
			draft.at = context.now();
		}),
		[],
	);
});

test("a query that assigns to this, and one that compares", () => {
	assert.equal(
		assignsToThis(function () {
			this.count += 1;
		}),
		true,
	);
	assert.equal(
		assignsToThis(function () {
			return this.count === 1;
		}),
		false,
	);
});

test("the context a function uses for more than making components, by what it calls it", () => {
	assert.equal(
		contextUsedBy((_draft, { a = "),(" }, ctx) => ctx.send(a)),
		"ctx",
	);
	assert.equal(
		contextUsedBy((draft, _args, context) => {
			draft.it = context.make("It");
		}),
		null,
	);
	assert.equal(
		contextUsedBy((draft) => {
			draft.n = 1;
		}),
		null,
	);
});
