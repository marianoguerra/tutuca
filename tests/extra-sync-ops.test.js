import assert from "node:assert/strict";
import { test } from "node:test";
import {
	applyOps,
	DeleteOp,
	InsertOp,
	OpConflictError,
	opFromData,
	RemoveOp,
	SetOp,
	TextOp,
	textSplice,
} from "../src/extra/sync-ops.js";

const start = () => ({ title: "milk", tags: ["a", "b"], byId: { x: { n: 1 } } });

test("each op changes what is at its path", () => {
	const root = applyOps(start(), [
		new SetOp(["byId", "x", "n"], 2),
		new SetOp(["byId", "y"], { n: 3 }),
		new DeleteOp(["byId", "x"]),
		new InsertOp(["tags"], 1, ["c", "d"]),
		new RemoveOp(["tags"], 0, 1),
		new TextOp(["title"], 0, 1, "s"),
		new SetOp(["tags", 0], "C"),
	]);
	assert.deepEqual(root, { title: "silk", tags: ["C", "d", "b"], byId: { y: { n: 3 } } });
});

test("a set at the root gives a new root, and a value is a copy", () => {
	const value = { a: [1] };
	const root = applyOps(start(), [new SetOp([], value)]);
	assert.deepEqual(root, value);
	assert.notEqual(root, value);
	assert.notEqual(root.a, value.a);
});

test("an op that doesn't fit is a conflict", () => {
	const conflicts = [
		[new SetOp(["nope", "n"], 1), /set at nope\/n: there is nothing to set it in at nope/],
		[new SetOp(["tags", 2], "z"), /index 2 is out of range/],
		[new SetOp(["byId", 0], "z"), /key 0 isn't text/],
		[new DeleteOp(["byId", "z"]), /there is no such key/],
		[new DeleteOp(["tags", 0]), /it isn't a key of a map/],
		[new DeleteOp([]), /it isn't a key of a map/],
		[new InsertOp(["title"], 0, ["x"]), /what is there isn't a list/],
		[new InsertOp(["tags"], 3, ["x"]), /index 3 is out of range/],
		[new InsertOp(["tags"], 0, "x"), /it has no values/],
		[new RemoveOp(["tags"], 1, 2), /index 1 is out of range/],
		[new TextOp(["tags"], 0, 0, "x"), /what is there isn't text/],
		[new TextOp(["title"], 3, 2, "x"), /index 3 is out of range/],
		[new TextOp(["title"], 0, 0, 1), /it has no text to put in/],
		// Through own keys only.
		[new SetOp(["byId", "constructor", "n"], 1), /nothing to set it in/],
		[new RemoveOp(["tags", "length"], 0, 0), /isn't a list/],
	];
	for (const [op, message] of conflicts) {
		const root = start();
		assert.throws(() => applyOps(root, [op]), OpConflictError);
		assert.throws(() => applyOps(root, [op]), message);
		assert.deepEqual(root, start());
	}
});

test("__proto__ is a key like another", () => {
	const root = applyOps({ byId: {} }, [new SetOp(["byId", "__proto__"], { n: 1 })]);
	assert.ok(Object.hasOwn(root.byId, "__proto__"));
	assert.equal(Object.getPrototypeOf(root.byId), Object.prototype);
	assert.equal({}.n, undefined);
});

test("an op is data and back", () => {
	const ops = [
		new SetOp(["a"], { n: 1 }),
		new DeleteOp(["a"]),
		new InsertOp(["l"], 0, [1]),
		new RemoveOp(["l"], 0, 1),
		new TextOp(["t"], 1, 2, "x"),
	];
	const data = ops.map((op) => op.toData());
	assert.deepEqual(data, [
		{ op: "set", path: ["a"], value: { n: 1 } },
		{ op: "delete", path: ["a"] },
		{ op: "insert", path: ["l"], index: 0, values: [1] },
		{ op: "remove", path: ["l"], index: 0, count: 1 },
		{ op: "text", path: ["t"], index: 1, remove: 2, insert: "x" },
	]);
	const back = JSON.parse(JSON.stringify(data)).map(opFromData);
	assert.deepEqual(back, ops);
	assert.ok(back[4] instanceof TextOp);
	assert.throws(() => opFromData({ op: "swap", path: [] }), /No op is called swap/);
	assert.throws(() => opFromData({ op: "set" }), OpConflictError);
	assert.throws(() => opFromData(null), OpConflictError);
});

test("textSplice: the one splice that turns a text into another", () => {
	assert.deepEqual(textSplice("hello world", "hello brave world"), {
		index: 6,
		remove: 0,
		insert: "brave ",
	});
	assert.deepEqual(textSplice("abc", "abc"), { index: 3, remove: 0, insert: "" });
	assert.deepEqual(textSplice("aaa", "aa"), { index: 2, remove: 1, insert: "" });
	// A surrogate pair is never cut in two.
	const { index, remove, insert } = textSplice("a😀b", "a😁b");
	assert.deepEqual([index, remove, insert], [1, 2, "😁"]);
});

test("TextOp.fitsText: why the edit can't be made in a text, or null", () => {
	assert.equal(new TextOp(["title"], 3, 1, "x").fitsText("abcd"), null);
	assert.equal(new TextOp(["title"], 4, 0, "x").fitsText("abcd"), null);
	assert.match(new TextOp(["title"], 3, 2, "x").fitsText("abcd"), /out of range/);
	assert.match(new TextOp(["title"], 5, 0, "x").fitsText("abcd"), /out of range/);
	assert.match(new TextOp(["title"], 0, 0, 1).fitsText("abcd"), /no text/);
});

test("TextOp.spliced: a text with the edit made", () => {
	assert.equal(new TextOp(["title"], 4, 4, "eggs").spliced("soy milk"), "soy eggs");
	assert.equal(new TextOp(["title"], 0, 0, "x").spliced(""), "x");
});
