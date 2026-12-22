import assert from "node:assert/strict";
import { test } from "node:test";
// biome-ignore lint/correctness/noUnresolvedImports: jsdom uses conditional exports that Node resolves.
import { JSDOM } from "jsdom";
import { DRAG_EVENTS, DROP_EVENTS, DragTracker } from "../src/target/drag.js";
import { Drag } from "../src/target.js";

// A list whose items can be dragged, and one place to drop them. Paths are the items' ids
// here: the tracker only passes them on.
const makePage = () => {
	const { document } = new JSDOM(
		`<div id="app">
			<p id="a" draggable="true" data-dragtype="card"><b>A</b></p>
			<p id="b" draggable="true">B</p>
			<section id="bin"><span>bin</span></section>
			<i id="still">not draggable</i>
		</div><p id="outside" draggable="true">outside</p>`,
	).window;
	const container = document.getElementById("app");
	const tracker = new DragTracker(container, {
		pathOf: (domElement) => domElement.id,
		dragOf: (path, dragtype) => new Drag(path, dragtype ?? null, `value of ${path}`),
		dropElementOf: (domNode) => domNode.closest?.("#bin") ?? null,
	});
	const fire = (id, type, init = {}) => {
		const event = new document.defaultView.Event(type, { bubbles: true, cancelable: true });
		Object.assign(event, init);
		document.getElementById(id).dispatchEvent(event);
		tracker.before(event);
		tracker.after(event);
		return event;
	};
	const byId = (id) => document.getElementById(id);
	return { tracker, fire, byId };
};

test("the events of a drag", () => {
	assert.deepEqual(DROP_EVENTS, ["dragenter", "dragover", "dragleave", "drop"]);
	assert.deepEqual(DRAG_EVENTS, ["dragstart", "dragend", ...DROP_EVENTS]);
});

test("dragstart remembers what is dragged: the nearest draggable element, its type and value", () => {
	const { tracker, fire, byId } = makePage();
	const data = [];
	const dataTransfer = { setData: (type, value) => data.push([type, value]) };
	fire("a", "dragstart", { dataTransfer });
	assert.ok(tracker.drag instanceof Drag);
	assert.deepEqual({ ...tracker.drag }, { path: "a", type: "card", value: "value of a" });
	assert.equal(byId("a").hasAttribute("data-dragging"), true);
	assert.deepEqual(data, [["text/plain", ""]]);
	assert.equal(dataTransfer.effectAllowed, "move");
	fire("a", "dragend");
	assert.equal(tracker.drag, null);
	assert.equal(byId("a").hasAttribute("data-dragging"), false);
});

test("an element with no type has none, and what isn't draggable or is outside starts no drag", () => {
	const { tracker, fire } = makePage();
	fire("b", "dragstart");
	assert.equal(tracker.drag.type, null);
	fire("b", "dragend");
	fire("still", "dragstart");
	assert.equal(tracker.drag, null);
	fire("outside", "dragstart");
	assert.equal(tracker.drag, null);
});

test("over where a drop may happen the event is prevented and the element marked", () => {
	const { fire, byId } = makePage();
	fire("a", "dragstart");
	const dataTransfer = {};
	const over = fire("bin", "dragover", { dataTransfer });
	assert.equal(over.defaultPrevented, true);
	assert.equal(dataTransfer.dropEffect, "move");
	assert.equal(byId("bin").getAttribute("data-draggingover"), "card");
	// Elsewhere it isn't, and the mark goes.
	assert.equal(fire("b", "dragover").defaultPrevented, false);
	assert.equal(byId("bin").hasAttribute("data-draggingover"), false);
	// Leaving for somewhere inside the container keeps the mark; leaving it altogether doesn't.
	fire("bin", "dragenter");
	fire("bin", "dragleave", { relatedTarget: byId("b") });
	assert.equal(byId("bin").hasAttribute("data-draggingover"), true);
	fire("bin", "dragleave", { relatedTarget: byId("outside") });
	assert.equal(byId("bin").hasAttribute("data-draggingover"), false);
	fire("bin", "dragover");
	assert.equal(fire("bin", "drop").defaultPrevented, true);
	assert.equal(byId("bin").hasAttribute("data-draggingover"), false);
});

test("what is dragged from outside the page is copied, and marked external", () => {
	const { tracker, fire, byId } = makePage();
	const dataTransfer = {};
	fire("bin", "dragenter", { dataTransfer });
	assert.equal(tracker.drag, null);
	assert.equal(dataTransfer.dropEffect, "copy");
	assert.equal(byId("bin").getAttribute("data-draggingover"), "external");
});

test("a drop that takes what is dragged out of the page ends the drag, once it was told", () => {
	const { tracker, fire, byId } = makePage();
	fire("a", "dragstart");
	fire("bin", "drop");
	assert.equal(tracker.drag.path, "a", "still there: its dragend is to come");
	byId("a").remove();
	fire("bin", "drop");
	assert.equal(tracker.drag, null);
});
