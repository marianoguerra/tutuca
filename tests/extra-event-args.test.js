import assert from "node:assert/strict";
import { test } from "node:test";
// biome-ignore lint/correctness/noUnresolvedImports: jsdom uses conditional exports that Node resolves.
import { JSDOM } from "jsdom";
import {
	Capture,
	CapturingMessage,
	DropHalf,
	DropIndex,
	EventProperty,
	SvgPoint,
} from "../src/extra/event-args.js";
import { AbstractMessage, EventArg } from "../src/message.js";
import { component } from "../src/porcelain/component.js";
import { html, svg } from "../src/porcelain/tags.js";
import { DomTarget } from "../src/target/dom.js";
import { On, Send, ViewContext } from "../src/view.js";

const boxAt = (left, top, width, height) => ({
	getBoundingClientRect: () => ({ left, top, width, height }),
});

test("EventProperty: a property of the DOM event, null when it has none", () => {
	const context = { domEvent: { detail: { id: 3 }, deltaY: 0 } };
	assert.deepEqual(new EventProperty("detail").resolve(context), { id: 3 });
	assert.equal(new EventProperty("deltaY").resolve(context), 0);
	assert.equal(new EventProperty("nope").resolve(context), null);
	assert.equal(new EventProperty("detail").resolve({}), null);
});

test("DropIndex: how many of the matched elements are before the pointer", () => {
	const rows = [boxAt(0, 0, 100, 20), boxAt(0, 20, 100, 20), boxAt(0, 40, 100, 20)];
	const asked = [];
	const domElement = {
		querySelectorAll: (selector) => {
			asked.push(selector);
			return rows;
		},
	};
	const at = (clientY) => new DropIndex(".row").resolve({ domElement, domEvent: { clientY } });
	assert.equal(at(5), 0);
	assert.equal(at(15), 1);
	assert.equal(at(35), 2);
	assert.equal(at(90), 3);
	assert.deepEqual(asked, [".row", ".row", ".row", ".row"]);
	// Without a pointer, after all of them.
	assert.equal(new DropIndex(".row").resolve({ domElement, domEvent: {} }), 3);
	// Along x, for what is laid out in a row.
	const columns = [boxAt(0, 0, 50, 20), boxAt(50, 0, 50, 20)];
	const inRow = { querySelectorAll: () => columns };
	const context = { domElement: inRow, domEvent: { clientX: 60, clientY: 0 } };
	assert.equal(new DropIndex(".column", "x").resolve(context), 1);
});

test("SvgPoint: the pointer in the svg's own coordinates", () => {
	// An svg at 100, 50 on the screen, drawn at twice its viewBox's size.
	const svgElement = {
		tagName: "svg",
		getScreenCTM: () => ({ a: 2, b: 0, c: 0, d: 2, e: 100, f: 50 }),
	};
	const circle = { tagName: "circle", ownerSVGElement: svgElement };
	const at = (target, clientX, clientY) =>
		new SvgPoint().resolve({ domEvent: { target, clientX, clientY } });
	assert.deepEqual(at(circle, 130, 70), { x: 15, y: 10 });
	assert.deepEqual(at(svgElement, 100.5, 50), { x: 0.3, y: 0 });
	// Rotated a quarter turn: the screen's x is the svg's y.
	const turned = { tagName: "svg", getScreenCTM: () => ({ a: 0, b: 1, c: -1, d: 0, e: 0, f: 0 }) };
	assert.deepEqual(at(turned, -4, 3), { x: 3, y: 4 });
	// With no matrix to ask for, from where the svg's box is.
	const plain = { tagName: "svg", ...boxAt(100, 50, 200, 200) };
	assert.deepEqual(at(plain, 130, 70), { x: 30, y: 20 });
	// No pointer, or not in an svg.
	assert.equal(new SvgPoint().resolve({ domEvent: { target: circle } }), null);
	assert.equal(at({ tagName: "div" }, 1, 1), null);
	assert.equal(new SvgPoint().resolve({}), null);
});

test("Capture: its send, and the svg of the event captures the pointer", () => {
	const captured = [];
	const svgElement = { tagName: "svg", setPointerCapture: (id) => captured.push(id) };
	const target = { tagName: "rect", ownerSVGElement: svgElement };
	const capture = new Capture(new Send("press", { key: new EventArg("key") }));
	assert.equal(capture.parts().length, 1);
	const message = capture.eval(new ViewContext({}));
	assert.ok(message instanceof CapturingMessage);
	assert.ok(message instanceof AbstractMessage);
	assert.equal(message.takes({ type: "pointerdown" }), true);
	// Nothing is captured until the event happens.
	assert.deepEqual(captured, []);
	const sent = message.resolve({ event: { key: "a" }, domEvent: { target, pointerId: 7 } });
	assert.deepEqual([sent.name, sent.args], ["press", { key: "a" }]);
	assert.deepEqual(captured, [7]);
	// An event with no pointer captures nothing, and is still sent.
	assert.equal(message.resolve({ event: {}, domEvent: { target } }).name, "press");
	assert.deepEqual(captured, [7]);
});

test("in a DOM target: the arguments read its event and element, a Capture goes in an On", () => {
	const { document } = new JSDOM('<div id="app"></div>').window;
	const container = document.getElementById("app");
	const { div, p } = html.tags;
	const { svg: svgTag, rect } = svg.tags;
	const spec = component({ name: "Board" }).make();
	const target = new DomTarget(container);
	target.define(spec, {
		main: div(
			{
				on: {
					ping: new Send("pinged", { detail: new EventProperty("detail") }),
					drop: new Send("dropped", { index: new DropIndex("p") }),
				},
			},
			p({}, "a"),
			p({}, "b"),
			svgTag(
				{
					on: {
						pointerdown: new On(new Capture(new Send("pressed", { at: new SvgPoint() })), {
							prevent: true,
						}),
					},
				},
				rect({}),
			),
		),
	});
	const arrived = [];
	target.onMessage = (_path, message) => arrived.push([message.name, message.args]);
	target.render(spec.make());
	const { CustomEvent, MouseEvent, Event } = document.defaultView;
	container
		.querySelector("p")
		.dispatchEvent(new CustomEvent("ping", { bubbles: true, detail: { n: 1 } }));
	container.querySelector("div").dispatchEvent(new Event("drop", { bubbles: true }));
	const svgElement = container.querySelector("svg");
	const captured = [];
	svgElement.setPointerCapture = (id) => captured.push(id);
	const press = new MouseEvent("pointerdown", {
		bubbles: true,
		cancelable: true,
		clientX: 12,
		clientY: 8,
	});
	Object.defineProperty(press, "pointerId", { value: 1 });
	container.querySelector("rect").dispatchEvent(press);
	assert.deepEqual(arrived, [
		["pinged", { detail: { n: 1 } }],
		["dropped", { index: 2 }],
		["pressed", { at: { x: 12, y: 8 } }],
	]);
	assert.deepEqual(captured, [1]);
	assert.equal(press.defaultPrevented, true);
});

test("DropHalf: the half of the reacting element the pointer is in", () => {
	const rect = { left: 0, top: 100, width: 200, height: 40 };
	const at = (axis, pointer) => new DropHalf(axis).resolve({ event: { pointer, rect } });
	assert.equal(at("y", { x: 10, y: 110 }), "before");
	assert.equal(at("y", { x: 10, y: 130 }), "after");
	assert.equal(at("x", { x: 10, y: 130 }), "before");
	assert.equal(at("x", { x: 150, y: 130 }), "after");
	assert.equal(at("y", null), "before");
	assert.equal(new DropHalf().resolve({ event: {} }), "before");
});
