import assert from "node:assert/strict";
import { test } from "node:test";
import { Scope } from "../src/scope.js";

test("a scope finds what was registered in it", () => {
	const app = new Scope("app");
	const counter = { name: "Counter" };
	assert.equal(app.register("components", "Counter", counter), counter);
	assert.equal(app.find("components", "Counter"), counter);
	assert.equal(app.find("components", "Other"), null);
	assert.equal(app.find("asks", "Counter"), null);
});

test("a child finds what its parents registered", () => {
	const app = new Scope("app");
	const editor = app.child("editor");
	const toolbar = editor.child("toolbar");
	const now = () => 0;
	app.register("asks", "now", now);
	assert.equal(toolbar.find("asks", "now"), now);
	assert.deepEqual(toolbar.chain(), [toolbar, editor, app]);
	assert.equal(String(toolbar), "app/editor/toolbar");
	assert.equal(toolbar.parent, editor);
	assert.equal(app.parent, null);
});

test("a parent doesn't find what a child registered", () => {
	const app = new Scope("app");
	const editor = app.child("editor");
	editor.register("components", "Cursor", {});
	assert.equal(app.find("components", "Cursor"), null);
});

test("the nearest registration wins", () => {
	const app = new Scope("app");
	const test = app.child("test");
	const realNow = () => Date.now();
	const fixedNow = () => 1000;
	app.register("asks", "now", realNow);
	test.register("asks", "now", fixedNow);
	assert.equal(test.find("asks", "now"), fixedNow);
	assert.equal(test.child("deeper").find("asks", "now"), fixedNow);
	assert.equal(app.find("asks", "now"), realNow);
});

test("sections keep names apart, and a name is registered once per scope", () => {
	const app = new Scope("app");
	app.register("components", "now", "a component");
	app.register("asks", "now", "an ask");
	assert.equal(app.find("components", "now"), "a component");
	assert.equal(app.find("asks", "now"), "an ask");
	assert.throws(() => app.register("asks", "now", "again"));
});

test("a child is of the class of its parent", () => {
	class NamedScope extends Scope {
		get greeting() {
			return `hello from ${this.name}`;
		}
	}
	const child = new NamedScope("app").child("inner");
	assert.ok(child instanceof NamedScope);
	assert.equal(child.greeting, "hello from inner");
	assert.equal(child.child("deeper").parent, child);
});

test("a child is found again by its name", () => {
	const app = new Scope("app");
	const editor = app.child("editor");
	assert.equal(app.child("editor"), editor);
	assert.equal(app.children.get("editor"), editor);
	assert.throws(() => app.child("a/b"), /without "\/"/);
	assert.throws(() => app.child(""), /without "\/"/);
});

test("a scope says where it is as names, which lead back to it from the root", () => {
	const app = new Scope("app");
	const toolbar = app.child("editor").child("toolbar");
	assert.deepEqual(toolbar.names, ["editor", "toolbar"]);
	assert.deepEqual(app.names, []);
	assert.equal(toolbar.root, app);
	assert.equal(app.descend(toolbar.names), toolbar);
	assert.equal(app.descend([]), app);
	// A name not there yet is made: what was saved can be read before its scope is set up.
	assert.equal(app.descend(["later", "on"]).parent, app.child("later"));
});

test("what was registered is taken out by whoever has it, and by nobody else", () => {
	const app = new Scope("app");
	const inner = app.child("inner");
	const [outerNow, innerNow] = [() => 1, () => 2];
	app.register("asks", "now", outerNow);
	inner.register("asks", "now", innerNow);
	assert.equal(inner.unregister("asks", "now", outerNow), false, "another value");
	assert.equal(inner.unregister("asks", "later", innerNow), false);
	assert.equal(inner.unregister("components", "now", innerNow), false);
	assert.equal(inner.find("asks", "now"), innerNow);
	assert.equal(inner.unregister("asks", "now", innerNow), true);
	assert.equal(inner.find("asks", "now"), outerNow);
	assert.doesNotThrow(() => inner.register("asks", "now", innerNow));
});
