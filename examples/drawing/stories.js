// The drawing, as stories: where it starts and what is done to it. The pointer is told as the
// canvas and the shapes hear it, points in the canvas's coordinates: on a target that isn't a
// page there is no svg to read a point from. The rest is done as whoever uses it would.

import { index, path } from "../../dist/tutuca.full.js";
import {
	answers,
	asks,
	book,
	byAttr,
	byLabel,
	byText,
	clicks,
	holds,
	presses,
	sends,
	shows,
	story,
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
// The shape at that index pressed at a point: it tells its drawing.
const press = (i, x, y) => sends("press", { ...at(x, y), button: 0 }, path(index("shapes", i)));
const last = (root) => root.shapes.at(-1);
const byId = (root, id) => root.shapes.find((shape) => shape.id === id);
const frame = byAttr("tabindex", "0");

export const drawingBook = book("Drawing", {
	hold: [saveFile],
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
				holds("the sun is selected", (root) => root.selected === "s4"),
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
				holds("an orange sun", (root) => byId(root, "s4").fill === "#ff7f27"),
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
