import assert from "node:assert/strict";
import { test } from "node:test";
import { TextTarget, toHTML } from "../src/extra/to-html.js";
import { AbstractMessage } from "../src/message.js";
import { PathNode } from "../src/node.js";
import { component } from "../src/porcelain/component.js";
import { html } from "../src/porcelain/tags.js";
import { PushView, RenderEach } from "../src/target.js";
import { Among, Walker, walkViews } from "../src/util/walk.js";
import {
	Each,
	evalView,
	Field,
	If,
	Local,
	On,
	Send,
	ViewContext,
	ViewExpression,
} from "../src/view.js";

const { div, ul, li, input, span } = html.tags;

// Notes everything it visits, by what it is.
class Notes extends Walker {
	seen = [];
	element(element) {
		this.seen.push(`<${element.tag}>`);
		super.element(element);
	}
	attr(element, name, value) {
		this.seen.push(`@${name}`);
		super.attr(element, name, value);
	}
	event(element, type, value) {
		this.seen.push(`!${type}`);
		super.event(element, type, value);
	}
	viewExpression(viewExpression) {
		this.seen.push(viewExpression.constructor.name);
		super.viewExpression(viewExpression);
	}
	constant(value) {
		if (typeof value === "string") this.seen.push(JSON.stringify(value));
	}
}
const notesOf = (view) => {
	const walker = new Notes();
	walker.visit(view);
	return walker.seen;
};

test("a walker visits an element's attrs, events and children, in that order", () => {
	const view = div({ class: "box", on: { click: new Send("go") } }, "hi", span({}, new Field("n")));
	assert.deepEqual(notesOf(view), [
		"<div>",
		"@class",
		'"box"',
		"!click",
		"Send",
		'"hi"',
		"<span>",
		"Field",
	]);
});

test("it goes into what each expression holds, and into path nodes and lists", () => {
	const view = ul(
		{},
		new Each("items", li({}, new If(new Field("done"), "yes", new Local("value")))),
		new PathNode([], [new PushView(new Field("mode"), new RenderEach("items"))]),
		input({
			on: { keydown: [new On(new Send("add", { id: new Field("id") }), { key: "Enter" })] },
		}),
	);
	assert.deepEqual(notesOf(view), [
		"<ul>",
		"Each",
		"<li>",
		"If",
		"Field",
		'"yes"',
		"Local",
		"PushView",
		"Field",
		"RenderEach",
		"<input>",
		"!keydown",
		"On",
		"Send",
		"Field",
	]);
});

test("what has nothing to go into is a constant: text, numbers, null, a message", () => {
	const seen = [];
	class Constants extends Walker {
		constant(value) {
			seen.push(value);
		}
	}
	const message = new AbstractMessage("go");
	new Constants().visit(div({ title: 3, on: { click: message } }, null));
	assert.deepEqual(seen, [3, message, null]);
});

test("an expression of one's own is walked by the parts it says", () => {
	class Twice extends ViewExpression {
		constructor(child) {
			super();
			this.child = child;
		}
		parts() {
			return [this.child];
		}
	}
	assert.deepEqual(notesOf(new Twice(span({}, "x"))), ["Twice", "<span>", '"x"']);
});

test("walkViews visits every view of a target, or hands each to the walker's view", () => {
	const noteSpec = component({ name: "Note" }).make();
	const folderSpec = component({ name: "Folder" }).make();
	const target = new TextTarget();
	target.define(noteSpec, { main: span({}, "note"), edit: input({}) });
	target.define(folderSpec, { main: div({}) });
	const walker = new Notes();
	walkViews(target, walker);
	assert.deepEqual(walker.seen, ["<span>", '"note"', "<input>", "<div>"]);
	const named = [];
	walkViews(target, { view: (spec, viewName) => named.push(`${spec.name}.${viewName}`) });
	assert.deepEqual(named, ["Note.main", "Note.edit", "Folder.main"]);
});

test("Among gives what its source gives, and says what that may be", () => {
	const { li } = html.tags;
	const source = new Field("itemClass");
	const among = new Among(source, ["", "done", "editing"]);
	assert.deepEqual(among.parts(), [source, "", "done", "editing"]);
	const show = (it) => toHTML(evalView(li({ class: among }), new ViewContext(it)));
	assert.equal(show({ itemClass: "done" }), '<li class="done"></li>');
	assert.equal(show({ itemClass: "" }), '<li class=""></li>');
	// What isn't among them is refused: the list is what is true.
	assert.throws(() => show({ itemClass: "gone" }), /"gone" isn't among \["","done","editing"\]/);
	// Whoever goes over the view meets each of them.
	const seen = [];
	class Constants extends Walker {
		constant(value) {
			seen.push(value);
		}
	}
	new Constants().visit(li({ class: among }));
	assert.deepEqual(seen, ["", "done", "editing"]);
});
