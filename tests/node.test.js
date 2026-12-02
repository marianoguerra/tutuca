import assert from "node:assert/strict";
import { test } from "node:test";
import { toHTML } from "../src/extra/to-html.js";
import { AbstractMessage, EventArg, EventContext, Message, Reaction } from "../src/message.js";
import { Element, messageAt, nodeAt, PathNode, pathAt, Text, textOf } from "../src/node.js";
import { IndexStep, KeyStep } from "../src/path.js";
import { Dialect, html, mathml, svg, tui } from "../src/porcelain/tags.js";

// <ul>, each <li> wrapped in the PathNode of the todo it shows, each todo's tags wrapped in theirs.
const rename = new AbstractMessage("rename", { text: new EventArg("value") });
const tree = new Element("ul", { class: "todos" }, {}, [
	new PathNode(
		[new IndexStep("todos", 0)],
		[new Element("li", {}, {}, [new Element("input", { value: "milk" }, { input: rename })])],
	),
	new PathNode(
		[new IndexStep("todos", 1)],
		[
			new Element("li", {}, {}, [
				new Text("eggs"),
				new PathNode([new KeyStep("tags", "urgent")], [new Element("b", {}, {}, [new Text("!")])]),
			]),
		],
	),
]);

test("nodeAt follows child indexes, a path node being a level", () => {
	assert.equal(nodeAt(tree, []), tree);
	assert.equal(nodeAt(tree, [0]) instanceof PathNode, true);
	assert.equal(nodeAt(tree, [0, 0]).tag, "li");
	assert.equal(nodeAt(tree, [1, 0, 1, 0]).tag, "b");
	assert.equal(nodeAt(tree, [5, 0]), undefined);
});

test("textOf: what a node shows, with everything in it, through the path nodes", () => {
	const tree = new Element("p", {}, {}, [
		new Text("a"),
		new PathNode([], [new Element("b", {}, {}, [new Text(1)])]),
	]);
	assert.equal(textOf(tree), "a1");
	assert.equal(textOf(new Text("x")), "x");
});

test("pathAt is the steps of the path nodes around a location", () => {
	assert.equal(String(pathAt(tree, [])), "·");
	assert.equal(String(pathAt(tree, [0])), "·");
	assert.equal(String(pathAt(tree, [0, 0])), ".todos[0]");
	assert.equal(String(pathAt(tree, [0, 0, 0])), ".todos[0]");
	assert.equal(String(pathAt(tree, [1, 0, 0])), ".todos[1]");
	assert.equal(String(pathAt(tree, [1, 0, 1, 0, 0])), '.todos[1].tags{"urgent"}');
});

test("messageAt evals the element's abstract message for an event", () => {
	const message = messageAt(tree, [0, 0, 0], "input", new EventContext({ value: "oat milk" }));
	assert.ok(message instanceof Message);
	assert.equal(message.name, "rename");
	assert.deepEqual(message.args, { text: "oat milk" });
});

test("messageAt is null where nothing reacts to the event", () => {
	const context = new EventContext({});
	assert.equal(messageAt(tree, [0, 0, 0], "click", context), null);
	assert.equal(messageAt(tree, [0, 0], "input", context), null);
	assert.equal(messageAt(tree, [0], "input", context), null);
	assert.equal(messageAt(tree, [1, 0, 0], "input", context), null);
});

test("a dialect's tags are functions named for the tag", () => {
	const { ul, li } = html.tags;
	const node = ul({ class: "todos" }, li({ on: { input: rename } }, "milk", 2));
	assert.ok(node instanceof Element);
	assert.equal(node.tag, "ul");
	assert.deepEqual(node.attrs, { class: "todos" });
	assert.deepEqual(node.events, {});
	assert.equal(node.ns, null);
	const item = node.children[0];
	assert.deepEqual(item.attrs, {});
	assert.equal(item.events.input, rename);
	assert.deepEqual(item.children, [new Text("milk"), new Text("2")]);
	assert.deepEqual(html.tags.br(), new Element("br"));
});

test("each dialect puts its namespace on its elements", () => {
	const { button } = html.tags;
	const { svg: svgRoot, circle } = svg.tags;
	const node = button({}, svgRoot({ viewBox: "0 0 2 2" }, circle({ r: 1 })), "Add");
	assert.equal(node.ns, null);
	assert.equal(node.children[0].ns, "http://www.w3.org/2000/svg");
	assert.equal(node.children[0].children[0].ns, "http://www.w3.org/2000/svg");
	assert.equal(mathml.tags.mi({}, "x").ns, "http://www.w3.org/1998/Math/MathML");
	assert.equal(tui.tags.box().ns, "tui");
	assert.equal(
		toHTML(node),
		'<button><svg viewBox="0 0 2 2"><circle r="1"></circle></svg>Add</button>',
	);
});

test("a new dialect is one line", () => {
	const canvas = new Dialect("canvas", "canvas");
	const { rect } = canvas.tags;
	assert.deepEqual(rect({ w: 10 }), new Element("rect", { w: 10 }, {}, [], "canvas"));
});

test("a path node may have an identity, which showing as text ignores", () => {
	const keyed = new PathNode([new IndexStep("todos", 0)], [new Text("a")], 42);
	assert.equal(keyed.identity, 42);
	assert.equal(new PathNode([]).identity, null);
	assert.equal(toHTML(keyed), "a");
});

test("messageAt: of an element's reactions, the first that takes the event", () => {
	const { input } = html.tags;
	const tree = input({
		on: {
			keydown: [
				new Reaction(new AbstractMessage("add", { text: new EventArg("value") }), { key: "Enter" }),
				new Reaction(new AbstractMessage("cancel"), { key: "Escape" }),
			],
		},
	});
	const at = (key) => messageAt(tree, [], "keydown", new EventContext({ key, value: "milk" }));
	assert.deepEqual(at("Enter"), new Message("add", { text: "milk" }));
	assert.deepEqual(at("Escape"), new Message("cancel"));
	assert.equal(at("a"), null);
});
