import assert from "node:assert/strict";
import { test } from "node:test";
import { TextTarget, toHTML } from "../src/extra/to-html.js";
import { AbstractMessage, EventArg } from "../src/message.js";
import { Element, PathNode, Text } from "../src/node.js";
import { IndexStep, KeyStep } from "../src/path.js";
import { html } from "../src/porcelain/tags.js";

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

test("toHTML shows elements, attrs and text; path nodes and events leave no trace", () => {
	assert.equal(
		toHTML(tree),
		'<ul class="todos"><li><input value="milk"></input></li><li>eggs<b>!</b></li></ul>',
	);
});

test("toHTML escapes, and leaves out attrs that are off", () => {
	const node = new Element("p", { title: 'a "b" <c>', hidden: true, open: false, x: null }, {}, [
		new Text("1 < 2 & 3"),
	]);
	assert.equal(toHTML(node), '<p title="a &quot;b&quot; &lt;c&gt;" hidden>1 &lt; 2 &amp; 3</p>');
});

test("toHTML: an attr named as the DOM's property is written as its attribute", () => {
	const { label } = html.tags;
	assert.equal(
		toHTML(
			label(
				{
					className: "big",
					htmlFor: "name",
					"aria-hidden": false,
					"aria-busy": true,
					hidden: false,
				},
				"Name",
			),
		),
		'<label class="big" for="name" aria-hidden="false" aria-busy="true">Name</label>',
	);
});

test("an attr named as a method of Object.prototype is written by its name", () => {
	assert.equal(
		toHTML(new Element("div", { constructor: "x" }, {}, [])),
		'<div constructor="x"></div>',
	);
});

test("TextTarget keeps the tree it displays as HTML text, and is the target of its name", () => {
	const { p } = html.tags;
	const target = new TextTarget();
	assert.deepEqual([target.name, target.text], ["text", ""]);
	target.display(p({ class: "big" }, "Hello"));
	assert.equal(target.text, '<p class="big">Hello</p>');
	assert.equal(new TextTarget("dom").name, "dom");
});
