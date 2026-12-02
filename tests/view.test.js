import assert from "node:assert/strict";
import { test } from "node:test";
import { toHTML } from "../src/extra/to-html.js";
import { AbstractMessage, EventArg, EventContext, Reaction } from "../src/message.js";
import { Element, messageAt, PathNode, pathAt, Text } from "../src/node.js";
import { html, svg } from "../src/porcelain/tags.js";
import {
	Call,
	Each,
	evalNodes,
	evalView,
	Field,
	If,
	Local,
	LoopOf,
	On,
	Property,
	Send,
	ViewContext,
	ViewExpression,
	WithLocals,
} from "../src/view.js";

const { div, ul, li, span, input, button, p } = html.tags;

const list = {
	title: "Shopping",
	done: false,
	todos: [
		{ id: "a", text: "milk" },
		{ id: "b", text: "eggs" },
	],
	prices: { milk: 2, eggs: 3 },
};

test("a view with no expressions evaluates to an equal tree", () => {
	const view = div({ class: "box" }, span({}, "hi"));
	const tree = evalView(view, new ViewContext({}));
	assert.deepEqual(tree, view);
	assert.notEqual(tree, view);
});

test("a field as a child is text, as an attr is the value", () => {
	const view = div({ title: new Field("title"), hidden: new Field("done") }, new Field("title"));
	const tree = evalView(view, new ViewContext(list));
	assert.deepEqual(
		tree,
		new Element("div", { title: "Shopping", hidden: false }, {}, [new Text("Shopping")]),
	);
	assert.equal(toHTML(tree), '<div title="Shopping">Shopping</div>');
});

test("a field reads a getter too", () => {
	const it = {
		count: 2,
		get doubled() {
			return this.count * 2;
		},
	};
	assert.equal(
		toHTML(evalView(span({}, new Field("doubled")), new ViewContext(it))),
		"<span>4</span>",
	);
});

test("if picks a part; without an otherwise it gives nothing", () => {
	const view = div(
		{ class: new If(new Field("done"), "done", "open") },
		new If(new Field("done"), span({}, "all done")),
		new If(new Field("done"), "yes", span({}, new Field("title"))),
	);
	assert.equal(
		toHTML(evalView(view, new ViewContext(list))),
		'<div class="open"><span>Shopping</span></div>',
	);
	assert.equal(
		toHTML(evalView(view, new ViewContext({ ...list, done: true }))),
		'<div class="done"><span>all done</span>yes</div>',
	);
});

test("each gives its body once per item, each wrapped in the path node of its step", () => {
	const view = ul({}, new Each("todos", li({}, new Property(new Local("value"), "text"))));
	const tree = evalView(view, new ViewContext(list));
	assert.equal(toHTML(tree), "<ul><li>milk</li><li>eggs</li></ul>");
	assert.equal(tree.children.length, 2);
	assert.ok(tree.children[0] instanceof PathNode);
	assert.equal(String(pathAt(tree, [0, 0])), ".todos[0]");
	assert.equal(String(pathAt(tree, [1, 0])), ".todos[1]");
});

test("each over a map binds the key, and its path nodes hold key steps", () => {
	const view = ul({}, new Each("prices", li({}, new Local("key"), ": ", new Local("value"))));
	const tree = evalView(view, new ViewContext(list));
	assert.equal(toHTML(tree), "<ul><li>milk: 2</li><li>eggs: 3</li></ul>");
	assert.equal(String(pathAt(tree, [1, 0])), '.prices{"eggs"}');
});

test("each over nothing gives nothing, and its body may give several nodes", () => {
	assert.deepEqual(evalNodes(new Each("todos", li()), new ViewContext({ todos: [] })), []);
	assert.equal(
		toHTML(evalView(ul({}, new Each("todos", li())), new ViewContext({ todos: [] }))),
		"<ul></ul>",
	);
	const pair = new Each("todos", [span({}, new Local("key")), span({}, "!")]);
	const pathNodes = evalNodes(pair, new ViewContext(list));
	assert.equal(pathNodes.length, 2);
	assert.equal(pathNodes[0].children.length, 2);
});

test("it stays the same inside each; the item is a local", () => {
	const view = ul({}, new Each("todos", li({}, new Field("title"), "/", new Local("key"))));
	assert.equal(
		toHTML(evalView(view, new ViewContext(list))),
		"<ul><li>Shopping/0</li><li>Shopping/1</li></ul>",
	);
	assert.throws(() => evalView(span({}, new Local("value")), new ViewContext(list)));
});

test("send evals to an abstract message: the view's parts now, the event's later", () => {
	const view = ul(
		{},
		new Each(
			"todos",
			li(
				{},
				input({
					value: new Property(new Local("value"), "text"),
					on: {
						input: new Send("rename", {
							id: new Property(new Local("value"), "id"),
							text: new EventArg("value"),
						}),
					},
				}),
			),
		),
	);
	const tree = evalView(view, new ViewContext(list));
	// ul > PathNode > li > input
	const location = [1, 0, 0];
	const abstract = tree.children[1].children[0].children[0].events.input;
	assert.ok(abstract instanceof AbstractMessage);
	assert.equal(abstract.args.id, "b");
	assert.ok(abstract.args.text instanceof EventArg);

	const message = messageAt(tree, location, "input", new EventContext({ value: "duck eggs" }));
	assert.deepEqual(
		{ ...message },
		{ name: "rename", args: { id: "b", text: "duck eggs" }, expects: null },
	);
	assert.equal(String(pathAt(tree, location)), ".todos[1]");
});

test("an abstract message written directly in a view is kept as it is", () => {
	const clear = new AbstractMessage("clear");
	const tree = evalView(button({ on: { click: clear } }, "Clear"), new ViewContext({}));
	assert.equal(tree.events.click, clear);
});

test("namespaces survive evaluation", () => {
	const { svg: icon, circle } = svg.tags;
	const tree = evalView(p({}, icon({}, circle({ r: new Field("r") }))), new ViewContext({ r: 3 }));
	assert.equal(tree.ns, null);
	assert.equal(tree.children[0].children[0].ns, "http://www.w3.org/2000/svg");
	assert.equal(tree.children[0].children[0].attrs.r, 3);
});

test("a view gives exactly one node to evalView", () => {
	assert.throws(() => evalView(new Each("todos", li()), new ViewContext(list)));
	assert.throws(() => evalView(new If(new Field("done"), span()), new ViewContext(list)));
});

test("a new expression is a subclass with eval", () => {
	class Upper extends ViewExpression {
		constructor(source) {
			super();
			this.source = source;
		}
		eval(context) {
			return this.source.eval(context).toUpperCase();
		}
	}
	const tree = evalView(span({}, new Upper(new Field("title"))), new ViewContext(list));
	assert.equal(toHTML(tree), "<span>SHOPPING</span>");
	assert.throws(() => new ViewExpression().eval(new ViewContext({})));
});

// A context that says the locals of `it`, as a target's does from the component's spec.
class LocalsContext extends ViewContext {
	withLocals(locals) {
		return new LocalsContext(this.it, { ...this.locals, ...locals });
	}
	localsFor(name) {
		return { stats: { total: this.it.items.length, value: "not the item", key: "nor its key" } }[
			name
		];
	}
}

test("WithLocals: the child with the locals `it` has under a name", () => {
	const view = new WithLocals("stats", p({}, new Local("total"), " items"));
	assert.equal(toHTML(evalView(view, new LocalsContext({ items: ["a", "b"] }))), "<p>2 items</p>");
	// A context that knows no locals says so.
	assert.throws(() => evalView(view, new ViewContext({})), /knows no locals/);
});

test("WithLocals leaves value and key to the loop it is in", () => {
	const view = ul(
		{},
		new Each(
			"items",
			new WithLocals(
				"stats",
				li({}, new Local("key"), ":", new Local("value"), "/", new Local("total")),
			),
		),
	);
	assert.equal(
		toHTML(evalView(view, new LocalsContext({ items: ["a", "b"] }))),
		"<ul><li>0:a/2</li><li>1:b/2</li></ul>",
	);
});

test("On: a Send for only some events, as a Reaction; several under one type", () => {
	const view = input({
		on: {
			keydown: [
				new On(new Send("add", { id: new Field("id"), text: new EventArg("value") }), {
					key: "Enter",
					prevent: true,
				}),
				new On(new Send("cancel"), { key: "Escape" }),
			],
		},
	});
	const tree = evalView(view, new ViewContext({ id: 7 }));
	const [add, cancel] = tree.events.keydown;
	assert.ok(add instanceof Reaction);
	assert.equal(add.key, "Enter");
	assert.equal(add.prevent, true);
	assert.ok(add.message instanceof AbstractMessage);
	assert.deepEqual(
		messageAt(tree, [], "keydown", new EventContext({ key: "Enter", value: "milk" })).args,
		{ id: 7, text: "milk" },
	);
	assert.equal(cancel.key, "Escape");
});

test("a call calls a function of it with what its parts give", () => {
	const it = {
		count: 2,
		step: 3,
		items: ["a", "b"],
		plus(n, m = 0) {
			return this.count + n + m;
		},
		labelOf(item, index) {
			return `${index + this.count}:${item}`;
		},
	};
	const html = (view) => toHTML(evalView(view, new ViewContext(it)));
	assert.equal(html(span({}, new Call("plus", 5))), "<span>7</span>");
	assert.equal(html(span({}, new Call("plus", new Field("step"), 10))), "<span>15</span>");
	assert.equal(
		html(span({ title: new Call("plus", new Call("plus", 1)) })),
		'<span title="5"></span>',
	);
	// Inside an each it is still it that is called, with the item among what it is given.
	assert.equal(
		html(
			ul({}, new Each("items", li({}, new Call("labelOf", new Local("value"), new Local("key"))))),
		),
		"<ul><li>2:a</li><li>3:b</li></ul>",
	);
	assert.throws(() => html(span({}, new Call("count"))), /count isn't something to call/);
	assert.throws(() => html(span({}, new Call("nope"))), /nope isn't something to call/);
});

test("parts: what an expression holds, for whoever reads a view without evaluating it", () => {
	const test = new Field("done");
	const yes = span({}, "yes");
	const send = new Send("go", { id: new Field("id"), n: 1 });
	assert.deepEqual(new Field("a").parts(), []);
	assert.deepEqual(new If(test, yes).parts(), [test, yes, null]);
	assert.deepEqual(new Property(test, "x").parts(), [test]);
	assert.deepEqual(new Call("plus", test, 1).parts(), [test, 1]);
	assert.deepEqual(new Call("now").parts(), []);
	assert.deepEqual(new Each("items", yes).parts(), [yes]);
	// What it goes over is a part when it is an expression: a loop, named, isn't one.
	assert.deepEqual(new Each(new LoopOf("all"), yes).parts(), [yes]);
	assert.equal(send.parts().length, 2);
	assert.deepEqual(new On(send).parts(), [send]);
	assert.deepEqual(new WithLocals("stats", yes).parts(), [yes]);
});

test("a local named as a method of Object.prototype is there only when it is given", () => {
	assert.throws(() => new Local("toString").eval(new ViewContext(null)), /No local named toString/);
	assert.equal(new Local("toString").eval(new ViewContext(null, { toString: 1 })), 1);
});
