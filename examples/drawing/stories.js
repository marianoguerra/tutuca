// The drawing, as stories: where it starts and what is done to it. The pointer is told as the
// canvas and the shapes hear it, points in the canvas's coordinates: on a target that isn't a
// page there is no svg to read a point from. The rest is done as whoever uses it would.
// Its rules are said of any run, and exploring is given a pointer to make runs with.

import { index, path } from "../../dist/tutuca.full.js";
import {
	always,
	answers,
	anyAnswer,
	anyEvent,
	applies,
	arrives,
	asks,
	book,
	byAttr,
	byLabel,
	byText,
	changes,
	clicks,
	has,
	holds,
	move,
	onlyAfter,
	presses,
	sends,
	shows,
	story,
	weighted,
} from "../../dist/tutuca.test.js";
import { defineDrawingViews, drawingSpec, makeHouse, makeScope, saveFile } from "./drawing.js";

const blank = () => makeScope().make(drawingSpec);
const house = () => makeHouse(makeScope());
const at = (x, y) => ({ at: { x, y } });
// Drags from (x0, y0) to (x1, y1) through a point between them.
const drag = (x0, y0, x1, y1) => [
	sends("startAt", at(x0, y0)),
	sends("moveTo", at((x0 + x1) / 2, (y0 + y1) / 2)),
	sends("moveTo", at(x1, y1)),
	sends("end"),
];
const shapeAt = (i) => path(index("shapes", i));
// The shape at that index pressed at a point: it tells its drawing.
const press = (i, x, y) => sends("press", { ...at(x, y), button: 0 }, shapeAt(i));
const last = (root) => root.shapes.at(-1);
const byId = (root, id) => root.shapes.find((shape) => shape.id === id);
const frame = byAttr("tabindex", "0");
const ids = (list) => list.map((shape) => shape.id);
const sameIds = (a, b) => ids(a).sort().join() === ids(b).sort().join();
// The drawings a drawing can be, oldest first: what undo goes back through, itself, and what
// redo goes on to.
const line = (root) => [...root.past, root.shapes, ...root.future];
const endsWith = (whole, tail) =>
	tail.every((shapes, i) => shapes === whole[whole.length - tail.length + i]);
// Where exploring puts the pointer: off every shape of the house, on its wall, and on its sun.
const POINTS = [
	[100, 100],
	[220, 220],
	[520, 80],
];
// What the pointer does next, chosen: it lets go, moves, presses the canvas, or presses a shape.
const pointer = (driver, choices) => {
	const { shapes } = driver.root;
	const kind = choices.pick(shapes.length === 0 ? 3 : 4);
	if (kind === 0) return sends("end");
	const [x, y] = choices.of(POINTS);
	if (kind === 1) return sends("moveTo", at(x, y));
	if (kind === 2) return sends("startAt", at(x, y));
	return press(choices.pick(shapes.length), x, y);
};

export const drawingBook = book("Drawing", {
	hold: [saveFile],
	rules: [
		// Raising, lowering, moving and restyling keep the count, and so keep every shape: none is
		// lost and none is there twice. So do undo and redo, when what they undo is one of those.
		always(
			changes(
				"a step that keeps the count of shapes keeps the shapes",
				(before, after) =>
					before.shapes.length !== after.shapes.length || sameIds(before.shapes, after.shapes),
			),
		),
		// Undo and then redo is the same drawing, and so is any walk back and forth: the drawings
		// are the same ones in the same order, less the oldest when there are too many to keep.
		always(
			changes("undo and redo walk the history, and rewrite none of it", (before, after) => {
				const walked =
					after.shapes !== before.shapes &&
					(after.shapes === before.past.at(-1) || after.shapes === before.future[0]);
				return !walked || endsWith(line(before), line(after));
			}),
		),
		onlyAfter(
			holds("something can be redone", (root) => root.future.length > 0),
			arrives("undo"),
		),
	],
	// On a target that isn't a page an event of the pointer carries no point, so the pointer is
	// a move of its own: a shape is pressed, or the canvas is, and the pointer moves and lets go,
	// at one of a few points. The rest is what is shown and can be clicked or typed.
	moves: [
		weighted(
			[6, anyEvent()],
			[3, move("the pointer presses, moves or lets go at one of a few points", pointer)],
			[2, anyAnswer()],
		),
	],
	// Exploring stops where there are more shapes and more to undo than tell anything new.
	bounds: holds(
		"six shapes and four changes to undo at most",
		(root) => root.shapes.length <= 6 && root.past.length <= 4,
	),
	// Every message a drawing and each kind of shape take is handled by some run.
	cover: "messages",
	stories: [
		story("one of each shape", {
			make: blank,
			acts: [
				clicks(byLabel("Rectangle (R)")),
				clicks(byLabel("#fff200")),
				...drag(40, 40, 200, 160),
				holds(
					"a yellow rectangle",
					(root) => last(root).fill === "#fff200" && last(root).boxWidth === 160,
				),
				presses(frame, "e"),
				sends("setStroke", { paint: "#ed1c24" }),
				clicks(byLabel("none")),
				...drag(300, 60, 420, 180),
				holds(
					"a red outlined ellipse",
					(root) =>
						last(root).stroke === "#ed1c24" && last(root).fill === "none" && last(root).rx === 60,
				),
				presses(frame, "l"),
				clicks(byLabel("8px stroke")),
				...drag(450, 300, 600, 380),
				holds("a thick line", (root) => last(root).width === 8 && last(root).fill === "none"),
				presses(frame, "p"),
				sends("startAt", at(20, 300)),
				sends("moveTo", at(60, 250)),
				sends("end"),
				holds(
					"still drawing the polyline",
					(root) => root.current !== null && root.shapes.length === 3,
				),
				sends("startAt", at(60, 250)),
				sends("moveTo", at(120, 320)),
				sends("startAt", at(120, 320)),
				presses(frame, "Enter"),
				holds(
					"a polyline of three points",
					(root) => last(root).points.join() === "20,300,60,250,120,320",
				),
				shows(byText("Polyline · 4 shapes · 120, 320")),
			],
		}),
		story("a click is not a shape", {
			make: blank,
			acts: [
				presses(frame, "r"),
				sends("startAt", at(50, 50)),
				sends("end"),
				holds("nothing drawn", (root) => root.shapes.length === 0 && root.current === null),
				shows(byLabel("Undo (Ctrl+Z)"), { attrs: { disabled: true } }),
			],
		}),
		story("Escape gives up the shape being drawn", {
			make: blank,
			acts: [
				presses(frame, "p"),
				sends("startAt", at(10, 10)),
				presses(frame, "Escape"),
				holds("given up", (root) => root.current === null && root.shapes.length === 0),
			],
		}),
		story("select, move and restyle, then undo and redo", {
			make: house,
			acts: [
				press(3, 520, 80),
				has({ selected: "s4" }),
				shows(byText("s4 selected · 5 shapes")),
				sends("moveTo", at(500, 100)),
				sends("moveTo", at(480, 120)),
				sends("end"),
				holds(
					"moved down left",
					(root) => byId(root, "s4").x0 === 440 && byId(root, "s4").y0 === 80,
				),
				holds("one move is one change", (root) => root.past.length === 1),
				clicks(byLabel("#ff7f27")),
				has({ fill: "#ff7f27" }, shapeAt(3)),
				presses(frame, "z", { ctrl: true }),
				presses(frame, "z", { ctrl: true }),
				holds(
					"back where it was, yellow",
					(root) => byId(root, "s4").x0 === 480 && byId(root, "s4").fill === "#fff200",
				),
				presses(frame, "y", { meta: true }),
				holds("moved again", (root) => byId(root, "s4").x0 === 440),
			],
		}),
		story("a shape picked up and put down where it was is no change", {
			make: house,
			acts: [
				press(0, 220, 220),
				sends("end"),
				holds(
					"selected, nothing to undo",
					(root) => root.selected === "s1" && root.past.length === 0,
				),
			],
		}),
		story("the ground is picked up, and takes the width and the stroke chosen", {
			make: house,
			acts: [
				press(4, 320, 330),
				sends("end"),
				has({ selected: "s5" }),
				clicks(byLabel("1px stroke")),
				sends("setStroke", { paint: "#b97a57" }),
				has({ width: 1, stroke: "#b97a57", fill: "none" }, shapeAt(4)),
				holds("two changes to undo", (root) => root.past.length === 2),
			],
		}),
		story("order, duplicate and delete", {
			make: house,
			acts: [
				press(2, 280, 300),
				sends("end"),
				clicks(byLabel("Lower (Page Down)")),
				holds("the door went under the wall", (root) => root.shapes[1].id === "s3"),
				presses(frame, "PageUp"),
				presses(frame, "d", { ctrl: true }),
				holds(
					"a copy, selected, offset",
					(root) => root.selected === root.shapes[3].id && root.shapes[3].x0 === 270,
				),
				presses(frame, "Delete"),
				holds("the copy is gone", (root) => root.shapes.length === 5 && root.selected === ""),
				press(1, 280, 140),
				sends("end"),
				presses(frame, "Backspace"),
				holds("no roof", (root) => byId(root, "s2") === undefined),
				clicks(byLabel("Undo (Ctrl+Z)")),
				holds("the roof is back", (root) => byId(root, "s2") !== undefined),
			],
		}),
		story("drawing over a shape starts a new one", {
			make: house,
			acts: [
				presses(frame, "e"),
				press(0, 220, 220),
				sends("moveTo", at(240, 240)),
				sends("end"),
				holds("drawn on top", (root) => root.shapes.length === 6 && last(root).cx === 230),
			],
		}),
		// What a drawing applies to its shapes, whichever they are, applied to each as it would:
		// the wall, the roof, the sun and the ground.
		story("every kind of shape moves, takes a style and follows the pointer", {
			make: house,
			acts: [
				...[0, 1, 3, 4].flatMap((i) => [
					applies(shapeAt(i), "moveBy", { dx: 10, dy: -20 }),
					applies(shapeAt(i), "setStyle", { fill: "none", stroke: "#3f48cc", width: 1 }),
					has({ fill: "none", stroke: "#3f48cc", width: 1 }, shapeAt(i)),
				]),
				has({ x0: 210, y0: 180, x1: 370, y1: 310 }, shapeAt(0)),
				has({ points: [200, 185, 290, 110, 380, 185] }, shapeAt(1)),
				has({ x0: 490, y0: 20, x1: 570, y1: 100 }, shapeAt(3)),
				has({ x0: 10, y0: 310, x1: 650, y1: 310 }, shapeAt(4)),
				...[0, 3, 4].map((i) => applies(shapeAt(i), "dragTo", at(400, 300))),
				has({ x0: 210, y0: 180, x1: 400, y1: 300 }, shapeAt(0)),
				has({ x1: 400, y1: 300 }, shapeAt(3)),
				has({ x1: 400, y1: 300 }, shapeAt(4)),
				// A polyline's last point follows the pointer, and a click leaves one more.
				applies(shapeAt(1), "dragTo", at(400, 300)),
				applies(shapeAt(1), "addPoint", at(420, 320)),
				has({ points: [200, 185, 290, 110, 400, 300, 420, 320] }, shapeAt(1)),
				holds("still five shapes", (root) => root.shapes.length === 5),
			],
		}),
		story("a shape stops at the edge of what can be drawn on", {
			make: house,
			acts: [
				applies(shapeAt(3), "moveBy", { dx: 20000, dy: -20000 }),
				has({ x0: 9920, y0: -10000, x1: 10000, y1: -9920 }, shapeAt(3)),
			],
		}),
		story("New, then undo it", {
			make: house,
			acts: [
				clicks(byText("New")),
				holds("blank", (root) => root.shapes.length === 0),
				clicks(byLabel("Undo (Ctrl+Z)")),
				holds("all back", (root) => root.shapes.length === 5),
			],
		}),
		story("saved as an svg, by whoever saves files", {
			make: house,
			acts: [
				holds("a standalone svg", (root) =>
					root.svgText.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'),
				),
				holds("with every shape", (root) => (root.svgText.match(/^ {2}</gm) ?? []).length === 5),
				clicks(byText("Save .svg")),
				asks(saveFile),
				holds("what is saved is the svg", (_root, driver) =>
					driver.host.held[0]?.args.text.startsWith("<svg"),
				),
				answers(saveFile).ok("drawing.svg"),
				shows(byText("Select and move · 5 shapes · saved drawing.svg")),
			],
		}),
	],
});

// The example a playground, and the test beside this, reads: the drawing's views and its stories.
export default { views: defineDrawingViews, book: drawingBook };
