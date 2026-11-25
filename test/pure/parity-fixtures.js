// Fixtures for parity-units.js: test-only holders registered in both scopes, and the message
// and pointer cases the shape ports are checked with.
import { component, each, field, pushView, render, renderEach, t, tag } from "../../src/tutuca.js";

const { div, g, span, svg } = tag;

// Holds shapes in an svg and logs what they notify (shapeDown/shapeMove/shapeUp), so their
// pointer handlers (svgPoint() with +capture) run and show what they read.
const logged = (name) => ({
	run(next, args, ctx) {
		ctx.stopNext();
		next.log.push(`${name} ${args.join(" ")}`);
	},
});
export const ShapeHolder = component({
	name: "ShapeHolder",
	fields: { log: t.array(t.string()), shapes: t.array(t.component()) },
	view: div(
		svg({ viewBox: "0 0 640 400", width: "640", height: "400" }, g(renderEach(field("shapes")))),
		each(field("log"), span({ class: "log" }, field("it"))),
	),
	on: {
		shapeDown: { args: [t.string(), t.number(), t.number()], ...logged("down") },
		shapeMove: { args: [t.number(), t.number()], ...logged("move") },
		shapeUp: { args: [], ...logged("up") },
	},
});

// Sends to a shape at the root: styles (valid, an unknown colour, an invalid width), drags and
// moves, in range and past COORD_MAX.
const send = (name, ...args) => ["send", name, args];
export const SHAPE_SENDS = [
	send("setStyle", "#ed1c24", "none", 8),
	send("setStyle", "red", "none", 8),
	send("setStyle", "none", "#000000", 3),
	send("setStyle", "none", "#000000", "4"),
	send("setStyle", "none", "#000000", 0),
	send("dragTo", 50.5, -60),
	send("dragTo", 20000, 0),
	send("moveBy", 5, -3.5),
	send("moveBy", 99999, -99999),
	send("moveBy", -0.1, 0.3),
	send("moveBy", 1e9, 1e9),
];
export const CORNER_FIELDS = [
	{ id: "s1", x0: 200, y0: 100, x1: 40, y1: 20, fill: "#99d9ea" },
	{},
	{ x0: 9990, y0: -9990, x1: 9999.5, y1: -9999 },
	{ x1: 5, y1: 5, width: 3 },
	{ x1: 5, y1: 5, width: "8" },
	{ x1: 5, y1: 5, width: null },
	{ x1: 5, y1: 5, width: -2 },
];
export const POLYLINE_FIELDS = [
	{
		id: "s2",
		points: [190, 205, 280, 130, 370, 205],
		stroke: "#880015",
		fill: "#ed1c24",
		width: 4,
	},
	{ points: [1, 2] },
	{ points: [9999, 0, -9999, 5] },
];
export const TEXT_FIELDS = [
	{},
	{ id: "t1", x: 40, y: 60, text: "Hello", stroke: "none", fill: "#ed1c24", width: 4 },
	{ text: "" },
	{ width: 3, text: "Hi" },
	{ width: "8", text: "Hi" },
];
export const TEXT_SENDS = [
	send("setStyle", "#ed1c24", "none", 8),
	send("setStyle", "red", "none", 8),
	send("setStyle", "none", "#000000", 3),
	send("moveBy", 5, -3.5),
	send("moveBy", 99999, -99999),
	send("setText", "Hi there"),
	send("setText", ""),
	send("setText", 5),
];
// Pointer events on the n-th element matching selector: a press with a position, moves with
// and without one, a release, a cancel and a press with none.
export const pointerOps = (selector, n = 0) => [
	["pfire", "pointerdown", selector, n, { clientX: 12.34, clientY: 56.789, pointerId: 1 }],
	["pfire", "pointermove", selector, n, { clientX: -3.05, clientY: 0.001 }],
	["pfire", "pointermove", selector, n, {}],
	["pfire", "pointerup", selector, n, { clientX: 1, clientY: 2 }],
	["pfire", "pointercancel", selector, n, {}],
	["pfire", "pointerdown", selector, n, {}],
];

// Shows what it holds in its edit view, as a canvas or the books' Editable frames do.
export const EditFrame = component({
	name: "EditFrame",
	fields: { content: t.component() },
	view: div(pushView("edit", render(field("content")))),
});

// The answers a trail Probe's agent tools read (its queries with args, not rendered), for each
// probe it holds: rendered below the probe, so a comparison covers them too.
const PROBE_TOOL_CALLS = [
	["spec", [null]],
	["spec", ["base"]],
	["state", [null]],
	["state", ["base"]],
	["entries", ["all", null, null]],
	["entries", ["event", 2, "base"]],
	["entries", ["walk", 1, null]],
	["entries", ["handled", 50, null]],
	["entry", [1]],
	["entry", [999]],
	["trace", [3]],
	["trace", [999]],
	["busiest", ["all"]],
	["busiest", ["handled"]],
	["busiest", ["passed"]],
];
export const ProbeTools = component({
	name: "ProbeTools",
	fields: { probes: t.array(t.component()) },
	queries: {
		get tools() {
			return this.probes.map((probe) =>
				[
					probe.here,
					probe.agents,
					probe.mail,
					probe.instructions,
					...PROBE_TOOL_CALLS.map(([name, args]) => probe[name](...args)),
				].join("\n----\n"),
			);
		},
	},
	view: div(
		renderEach(field("probes")),
		each(field("tools"), tag.pre({ class: "tools" }, field("it"))),
	),
});

// Shows a drawing and, below it, what its queries give an agent or a page: its summary, its
// content as JSON (what load takes) and its standalone SVG (JS's toSvg() method, the port's
// toSvg query), so a comparison covers them too.
export const DrawingQueries = component({
	name: "DrawingQueries",
	fields: { drawing: t.component() },
	queries: {
		get answers() {
			const d = this.drawing;
			const svg = typeof d.toSvg === "function" ? d.toSvg() : d.toSvg;
			return [d.summary, JSON.stringify(d.content), svg];
		},
	},
	view: div(
		render(field("drawing")),
		each(field("answers"), tag.pre({ class: "answers" }, field("it"))),
	),
});
