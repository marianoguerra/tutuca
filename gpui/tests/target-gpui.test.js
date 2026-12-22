// GpuiTarget on a backend with no shell: what it describes, the ids it gives, the states it
// keeps, and the messages an element's events become.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentScope, Host, html, join, PathNode } from "tutuca";
import { makeRoot } from "../../examples/counters/counters.js";
import { defineGpuiViews } from "../../examples/counters/gpui-views.js";
import { defineFormViews, formSpec, makeForm } from "../native/form.js";
import { FakeBackend } from "../src/backend-fake.js";
import { gpui } from "../src/dialect.js";
import { GpuiTarget } from "../src/target.js";

// A root on a fake backend, joined to a host as an app joins them. `described` is what the
// shell would be given now; `renders` how many times it was asked to render.
const app = (root, views) => {
	const backend = new FakeBackend();
	const counts = { renders: 0 };
	const target = new GpuiTarget(backend, () => {
		counts.renders++;
	});
	views(target);
	const host = new Host(root, { requestTurn: (run) => run() });
	join(host, target);
	const byText = (text) => target.find((node) => node.text === text);
	const byKey = (key) => target.find((node) => node.element.attrs.key === key)[0];
	const click = (text, index = 0) => {
		target.describe();
		return target.fire(byText(text)[index].id, "click", { click_count: 1 });
	};
	return { backend, target, host, counts, byText, byKey, click };
};
const counters = () => app(makeRoot(), defineGpuiViews);
const form = () => {
	const scope = new ComponentScope("form");
	scope.registerComponent(formSpec);
	return app(makeForm(scope), defineFormViews);
};
const countsOf = ({ target }) =>
	target.find((node) => node.tag === "div" && node.element.attrs.w === 48).map((node) => node.text);

test("the counters are described as builders, texts as children", () => {
	const { backend, target } = counters();
	assert.equal(
		backend.describe(target.describe()),
		'v_flex(div "Counters", div "Total: 5", h_flex(Button "Add a counter"), v_flex(' +
			'h_flex(Button "-", div "0", Button "+", Button "remove"), ' +
			'h_flex(Button "-", div "5", Button "+", Button "remove")))',
	);
});

test("an attr is a method called with its value, and class the methods that take nothing", () => {
	const { target } = counters();
	const top = target.describe();
	assert.deepEqual(top.argsOf("p"), [24]);
	assert.deepEqual(top.argsOf("size_full"), []);
	// What is read of the theme is the backend's to read: the shell's has one, this one none.
	assert.deepEqual(top.argsOf("bg"), ["theme.colors.background"]);
	assert.equal(top.argsOf("class"), null);
});

test("an attr that is null is not called, and one that is false is called with it", () => {
	const backend = new FakeBackend();
	const target = new GpuiTarget(backend);
	const { div } = gpui.tags;
	target.display(div({ gap: null, w: 0, disabled: false, class: " flex_1  font_bold " }));
	assert.deepEqual(target.describe().calls, [
		["w", 0],
		["disabled", false],
		["flex_1"],
		["font_bold"],
	]);
});

test("each description is of new builders", () => {
	const { target } = counters();
	assert.notEqual(target.describe(), target.describe());
});

test("a click is a message at the component's path, and a turn asks for a render", () => {
	const it = counters();
	assert.equal(it.counts.renders, 1);
	assert.equal(it.click("+"), true);
	assert.deepEqual(countsOf(it), ["1", "5"]);
	assert.equal(it.counts.renders, 2);
	it.click("-", 1);
	assert.deepEqual(countsOf(it), ["1", "4"]);
	assert.equal(it.byText("Total: 5").length, 1);
});

test("an event stops at the innermost element that reacts", () => {
	const it = counters();
	const target = it.target;
	target.describe();
	let stopped = 0;
	target.handlers.get(`${it.byText("+")[0].id} click`)(
		{},
		{
			stop_propagation() {
				stopped++;
			},
		},
	);
	assert.equal(stopped, 1);
});

test("an element's id is the component it is of and its place: it stays when others go", () => {
	const it = counters();
	const second = it.byText("+")[1].id;
	it.click("remove", 0);
	assert.deepEqual(countsOf(it), ["5"]);
	assert.equal(it.byText("+")[0].id, second);
	it.click("Add a counter");
	assert.deepEqual(countsOf(it), ["5", "0"]);
	assert.equal(it.byText("+")[0].id, second);
	assert.notEqual(it.byText("+")[1].id, second);
});

test("a key is the id among those beside it, and two of one key are an error", () => {
	const target = new GpuiTarget(new FakeBackend());
	const { div } = gpui.tags;
	target.display(div({}, div({ key: "a" }), div({ key: "b" })));
	assert.deepEqual(
		target.find(() => true).map((node) => node.id),
		["t.0", "t.0.ka", "t.0.kb"],
	);
	assert.throws(() => target.display(div({}, div({ key: "a" }), div({ key: "a" }))), /key a/);
});

test("a mouse button's event is asked for the left one", () => {
	const target = new GpuiTarget(new FakeBackend());
	const { div } = gpui.tags;
	target.define(formSpec, {});
	target.display(div({ "on:mouse_down": "clear" }));
	const [button, handler] = target.describe().argsOf("on_mouse_down");
	assert.equal(button, "left");
	assert.equal(typeof handler, "function");
});

test("an element of another dialect is an error", () => {
	const target = new GpuiTarget(new FakeBackend());
	assert.throws(() => target.display(html.tags.div({})), /not a GPUI element/);
});

test("an attr the builder has no method for is an error that names it", () => {
	const backend = new FakeBackend();
	const target = new GpuiTarget(backend);
	const element = backend.element;
	backend.element = (...args) => {
		const builder = element(...args);
		builder.missing = new Set(["colour"]);
		return builder;
	};
	target.display(gpui.tags.div({ colour: "red" }));
	assert.throws(() => target.describe(), /div has no colour/);
});

test("an input shows a state made once, kept by id, with its value and placeholder", () => {
	const it = form();
	assert.equal(it.backend.states.length, 1);
	const [state] = it.backend.states;
	assert.equal(state.kind, "InputState");
	assert.equal(state.placeholder, "A name");
	const input = it.target.describe().children[0];
	assert.equal(input.tag, "Input");
	assert.equal(input.state, state);
	// Its value and placeholder are the state's: no methods of the builder.
	assert.equal(input.argsOf("value"), null);
	assert.equal(input.argsOf("placeholder"), null);
	assert.deepEqual(input.argsOf("h"), [28]);
	assert.equal(input.argsOf("on_change"), null);
});

test("typing is a message with the state's value, and what was typed isn't written back", () => {
	const it = form();
	const [state] = it.backend.states;
	it.backend.type(state, "Ada");
	assert.equal(it.host.root.name, "Ada");
	assert.equal(it.byKey("said").text, "Name: Ada");
	assert.deepEqual(state.written, []);
	assert.equal(it.backend.states.length, 1);
});

test("a value the view changes is written to the state, with no message of it", () => {
	const it = form();
	const [state] = it.backend.states;
	it.backend.type(state, "Ada");
	// The state says it changed as it is written: that is the target's doing.
	const setValue = it.backend.setValue.bind(it.backend);
	it.backend.setValue = (to, value) => {
		setValue(to, value);
		it.backend.emit(to, "change");
	};
	it.backend.emit(state, "submit");
	assert.deepEqual([...it.host.root.submitted], ["Ada"]);
	assert.deepEqual(state.written, [""]);
	assert.equal(it.host.root.name, "");
});

test("a state is released with its element", () => {
	const backend = new FakeBackend();
	const target = new GpuiTarget(backend);
	const { div, Input } = gpui.tags;
	target.display(div({}, Input({ key: "a" }), Input({ key: "b" })));
	const [a, b] = backend.states;
	target.display(div({}, Input({ key: "b" })));
	assert.equal(a.released, true);
	assert.equal(b.released, false);
	assert.equal(target.describe().children[0].state, b);
});

test("a control's change says its new value as checked", () => {
	const it = form();
	it.target.describe();
	it.target.fire(it.byKey("done").id, "change", true);
	assert.equal(it.host.root.isDone, true);
	assert.deepEqual(it.target.describe().children[2].argsOf("checked"), [true]);
	it.target.fire(it.byKey("done").id, "change", false);
	assert.deepEqual(it.target.describe().children[2].argsOf("checked"), [false]);
});

test("a draggable element carries its id, and a drop of it is its component's drag", () => {
	const it = form();
	const top = it.target.describe();
	const [paths] = top.children[4].argsOf("drag_paths");
	assert.deepEqual(paths, [`tutuca-drag:${it.byKey("card").id}`]);
	it.target.fire(it.byKey("place").id, "drop", { paths });
	assert.equal(it.host.root.dropped, "card");
	assert.equal(it.byKey("place").text, "Dropped: card");
});

test("a drop of what isn't the target's has no drag", () => {
	const it = form();
	it.target.describe();
	it.target.fire(it.byKey("place").id, "drop", { paths: ["/home/ada/notes.txt"] });
	assert.equal(it.host.root.dropped, "not ours");
});

test("a pointer's place in the element is the event's pointer and rect", () => {
	const target = new GpuiTarget(new FakeBackend());
	const seen = [];
	const { div } = gpui.tags;
	target.display(div({ "on:mouse_move": "clear" }));
	target.react = (_node, type, data) => seen.push([type, data.pointer, data.rect]);
	target.describe();
	target.fire("t.0", "mouse_move", {
		position: { x: 110, y: 220 },
		local_position: { x: 10, y: 20 },
		bounds: { x: 100, y: 200, width: 50, height: 60 },
	});
	assert.deepEqual(seen, [
		["mouse_move", { x: 10, y: 20 }, { left: 0, top: 0, width: 50, height: 60 }],
	]);
});

test("what every target reads is no method of a builder", () => {
	const target = new GpuiTarget(new FakeBackend());
	const { div } = gpui.tags;
	target.display(div({ focused: true, key: "k", dragtype: "card", w: 4 }));
	assert.deepEqual(target.describe().calls, [["w", 4]]);
});

test("an input that becomes a textarea in the same place has a state of its own kind", () => {
	const backend = new FakeBackend();
	const target = new GpuiTarget(backend, () => {});
	const { Input, Textarea } = gpui.tags;
	target.display(Input({ value: "a" }));
	target.display(Textarea({ value: "b" }));
	assert.deepEqual(
		backend.states.map(({ kind, released }) => [kind, released]),
		[
			["InputState", true],
			["TextareaState", false],
		],
	);
});

test("a component shown twice side by side is two elements, each with an id", () => {
	const target = new GpuiTarget(new FakeBackend(), () => {});
	const shown = () => new PathNode([], [gpui.tags.div("x")], "c1");
	target.display(gpui.tags.div(shown(), shown()));
	const ids = target.find((node) => node.text === "x").map((node) => node.id);
	assert.equal(new Set(ids).size, 2);
});
