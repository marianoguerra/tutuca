import assert from "node:assert/strict";
import { test } from "node:test";
import {
	Browser,
	Dom,
	Environment,
	LEVELS,
	Memory,
	reaches,
	Tree,
} from "../src/extra/environment.js";

test("the levels are in order: each has all the one before it has", () => {
	assert.deepEqual(LEVELS, ["memory", "tree", "dom", "browser"]);
	assert.equal(reaches("tree", "memory"), true);
	assert.equal(reaches("tree", "tree"), true);
	assert.equal(reaches("tree", "dom"), false);
	assert.equal(reaches("browser", "dom"), true);
	assert.throws(() => reaches("tree", "moon"), /No level moon/);
});

test("an environment says its level, and gives a target for each run", () => {
	const memory = new Memory();
	assert.equal(memory.level, "memory");
	assert.equal(memory.target(), null);
	assert.equal(String(memory), "memory");
	let made = 0;
	const tree = new Tree(() => ({ n: ++made }));
	assert.equal(tree.level, "tree");
	assert.deepEqual([tree.target(), tree.target()], [{ n: 1 }, { n: 2 }]);
	const window = { document: {} };
	const dom = new Dom(window, (given) => ({ given }));
	assert.equal(dom.level, "dom");
	assert.equal(dom.target().given, window);
	const page = { url: "about:blank" };
	const browser = new Browser(page, window, (given) => ({ given }));
	assert.equal(browser.level, "browser");
	assert.equal(browser.page, page);
	assert.ok(browser instanceof Dom);
	assert.equal(browser.target().given, window);
	assert.throws(() => new Tree(), /A Tree is given what makes its target/);
	assert.throws(() => new Dom(window), /A Dom is given what makes its target/);
	assert.throws(() => new Environment().level, /Environment doesn't say its level/);
});
