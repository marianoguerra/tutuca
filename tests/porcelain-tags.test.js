import assert from "node:assert/strict";
import { test } from "node:test";
import { CapturingMessage } from "../src/extra/event-args.js";
import { toHTML } from "../src/extra/to-html.js";
import { AbstractMessage, Message, Reaction } from "../src/message.js";
import { Element, Text } from "../src/node.js";
import { Dialect, html, mathml, svg, tui } from "../src/porcelain/tags.js";
import { evalView, Send, ViewContext } from "../src/view.js";

const { div, ul, li, p, input, span } = html.tags;

test("a tag function gives the element written out: attrs, events, children, namespace", () => {
	const send = new Send("go");
	assert.deepEqual(
		div({ class: "a", on: { click: send } }, "text", 3, span({})),
		new Element("div", { class: "a" }, { click: send }, [
			new Text("text"),
			new Text("3"),
			new Element("span"),
		]),
	);
	assert.equal(svg.tags.circle({ r: 1 }).ns, "http://www.w3.org/2000/svg");
	assert.equal(mathml.tags.mi({}, "x").ns, "http://www.w3.org/1998/Math/MathML");
	assert.equal(tui.tags.box({}).ns, "tui");
	assert.equal(new Dialect("mine", "urn:mine").tags.thing({}).ns, "urn:mine");
	assert.equal(html.tags["my-element"]({}).tag, "my-element");
});

test("the attrs may be left out, and lists of children are their items", () => {
	assert.equal(toHTML(p("Hello")), "<p>Hello</p>");
	assert.equal(toHTML(p()), "<p></p>");
	assert.equal(
		toHTML(ul(li("a"), [li("b"), [li("c")]], "d")),
		"<ul><li>a</li><li>b</li><li>c</li>d</ul>",
	);
	// A child first is a child: only a plain object is the attrs.
	assert.equal(toHTML(div(span("x"), "y")), "<div><span>x</span>y</div>");
	assert.deepEqual(div(new Send("x")).attrs, {});
});

test("on:type is what the element reacts to; its words make the send a reaction", () => {
	const add = new Send("add");
	const cancel = new Send("cancel");
	const view = input({
		value: "x",
		"on:input": add,
		"on:keydown+enter+prevent": add,
		"on:keydown+escape+ctrl+shift+stop": cancel,
	});
	assert.deepEqual(view.attrs, { value: "x" });
	assert.equal(view.events.input, add);
	const tree = evalView(view, new ViewContext({}));
	assert.ok(tree.events.input instanceof AbstractMessage);
	const [enter, onEscape] = tree.events.keydown;
	assert.ok(enter instanceof Reaction);
	assert.deepEqual(
		[enter.key, enter.held, enter.prevent, enter.stop, enter.message.name],
		["Enter", [], true, false, "add"],
	);
	assert.deepEqual(
		[onEscape.key, onEscape.held, onEscape.prevent, onEscape.stop, onEscape.message.name],
		["Escape", ["ctrl", "shift"], false, true, "cancel"],
	);
	// One written under `on` and another as "on:type" are both there.
	const both = evalView(div({ on: { click: add }, "on:click+alt": cancel }), new ViewContext({}));
	assert.equal(both.events.click.length, 2);
});

test("capture has the send capture the pointer, and a word that isn't one is refused", () => {
	const press = new Send("press");
	const tree = evalView(svg.tags.svg({ "on:pointerdown+capture": press }), new ViewContext({}));
	assert.ok(tree.events.pointerdown.message instanceof CapturingMessage);
	assert.throws(() => div({ "on:click+twice": press }), /on:click\+twice: twice isn't one of/);
});

test("a message under `on` is the send of what it holds, as under on:type", () => {
	const tree = evalView(
		div({ on: { click: new Message("add", { n: 1 }), keydown: [new Message("go")] } }),
		new ViewContext({}),
	);
	assert.ok(tree.events.click instanceof AbstractMessage);
	assert.deepEqual([tree.events.click.name, tree.events.click.args], ["add", { n: 1 }]);
	assert.ok(tree.events.keydown[0] instanceof AbstractMessage);
});
