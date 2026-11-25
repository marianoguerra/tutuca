// The canvas's shapes beyond the drawing's (shapes.js) as a pure-tutuca module: an Arrow, a Line
// with a head at its far end, and a Text, one line of text. They press, move and restyle like
// the drawing's shapes (drawing/shapes.tutuca.ts), so the canvas handles them all alike. What it
// shares with those (clamp, fit, inRange, PAINT, COORD) is repeated here: drawing/shapes.tutuca.ts
// doesn't export them yet, which an A6 value import needs.
//
// The Arrow's head comes from tutuca/data's atan2, cos and sin, the host's Math functions, so
// its points are the original's to the last digit.
//
// Where the original reads the pointer's point off ctx.event (svgPoint) and captures it, the
// view sends svgPoint() on "on:pointerdown+capture", so down and move take the point as an arg.

import { atan2, cos, sin } from "tutuca/data";
import { field, g, line, polygon, send, svgPoint, text } from "tutuca/view";

const SIZE = 20;
// A color like #1f2937, or none, as SVG's fill and stroke take them.
const PAINT = { pattern: "^(none|#[0-9a-f]{6})$" };
const COORD = { min: -10000, max: 10000 };
const COORD_MAX = 10000;
// How far the head's sides open from the shaft, in radians.
const HEAD_ANGLE = 0.45;

function clamp(v: number, lo: number, hi: number): number {
	return Math.min(Math.max(v, lo), hi);
}
function fit(v: number): number {
	return clamp(v, -COORD_MAX, COORD_MAX);
}
// The part of a move along one axis that keeps a shape from start, size long, within range.
function inRange(d: number, start: number, size: number): number {
	return clamp(d, -COORD_MAX - start, COORD_MAX - start - size);
}

export interface ArrowNotifies {
	shapeDown(id: string, x: number, y: number): void;
	shapeMove(x: number, y: number): void;
	shapeUp(): void;
}
// A line from x0, y0 with a head at x1, y1, drawn from one end to the other.
export type Arrow = {
	id: string;
	fill: string;
	stroke: string;
	width: 2 | 1 | 4 | 8;
	x0: number;
	y0: number;
	x1: number;
	y1: number;
	readonly left: number;
	readonly top: number;
	readonly boxWidth: number;
	readonly boxHeight: number;
	readonly isEmpty: boolean;
	readonly headLength: number;
	readonly headPoints: string;
};
export const Arrow = {
	defaults: { id: "", fill: "none", stroke: "#000000", width: 2, x0: 0, y0: 0, x1: 0, y1: 0 },
	constraints: {
		fill: PAINT,
		stroke: PAINT,
		x0: COORD,
		y0: COORD,
		x1: COORD,
		y1: COORD,
	},
	queries: {
		get left(): number {
			return Math.min(this.x0, this.x1);
		},
		get top(): number {
			return Math.min(this.y0, this.y1);
		},
		get boxWidth(): number {
			return Math.abs(this.x1 - this.x0);
		},
		get boxHeight(): number {
			return Math.abs(this.y1 - this.y0);
		},
		get isEmpty(): boolean {
			return this.boxWidth < 1 && this.boxHeight < 1;
		},
		get headLength(): number {
			return 8 + 3 * this.width;
		},
		get headPoints(): string {
			const a = atan2(this.y1 - this.y0, this.x1 - this.x0);
			const l = this.headLength;
			const left = `${this.x1 - l * cos(a - HEAD_ANGLE)},${this.y1 - l * sin(a - HEAD_ANGLE)}`;
			const right = `${this.x1 - l * cos(a + HEAD_ANGLE)},${this.y1 - l * sin(a + HEAD_ANGLE)}`;
			return `${this.x1},${this.y1} ${left} ${right}`;
		},
	},
	on: {
		down: {
			run(next, [point]: [[number, number] | null], ctx) {
				if (point === null) return;
				ctx.notify("shapeDown", [this.id, point[0], point[1]]);
			},
		},
		move: {
			run(next, [point]: [[number, number] | null], ctx) {
				if (point !== null) ctx.notify("shapeMove", [point[0], point[1]]);
			},
		},
		up: {
			run(next, [], ctx) {
				ctx.notify("shapeUp", []);
			},
		},
		setStyle: {
			pure: true,
			constraints: {
				fill: PAINT,
				stroke: PAINT,
			},
			run(next, [fill, stroke, width]: [string, string, 2 | 1 | 4 | 8]) {
				next.fill = fill;
				next.stroke = stroke;
				next.width = width;
			},
		},
		// While drawing, the far end follows the pointer.
		dragTo: {
			pure: true,
			constraints: { x: COORD, y: COORD },
			run(next, [x, y]: [number, number]) {
				next.x1 = x;
				next.y1 = y;
			},
		},
		moveBy: {
			pure: true,
			run(next, [dx, dy]: [number, number]) {
				const mx = inRange(dx, this.left, this.boxWidth);
				const my = inRange(dy, this.top, this.boxHeight);
				next.x0 = fit(this.x0 + mx);
				next.x1 = fit(this.x1 + mx);
				next.y0 = fit(this.y0 + my);
				next.y1 = fit(this.y1 + my);
			},
		},
	},
	view: g(
		{
			"on:pointerdown+capture": send("down", svgPoint()),
			"on:pointermove": send("move", svgPoint()),
			"on:pointerup": send("up"),
			"on:pointercancel": send("up"),
		},
		line({
			x1: field("x0"),
			y1: field("y0"),
			x2: field("x1"),
			y2: field("y1"),
			fill: field("fill"),
			stroke: field("stroke"),
			"stroke-width": field("width"),
			"stroke-linecap": "round",
		}),
		polygon({ points: field("headPoints"), fill: field("stroke"), stroke: "none" }),
	),
};

export interface TextNotifies {
	shapeDown(id: string, x: number, y: number): void;
	shapeMove(x: number, y: number): void;
	shapeUp(): void;
}
// One line of text with its baseline starting at x, y, in the stroke's color (the fill's when
// there's no stroke).
export type Text = {
	id: string;
	fill: string;
	stroke: string;
	width: 2 | 1 | 4 | 8;
	x: number;
	y: number;
	text: string;
	readonly color: string;
	readonly left: number;
	readonly top: number;
	readonly boxWidth: number;
	readonly boxHeight: number;
	readonly isEmpty: boolean;
};
export const Text = {
	defaults: { id: "", fill: "none", stroke: "#000000", width: 2, x: 0, y: 0, text: "Text" },
	constraints: {
		fill: PAINT,
		stroke: PAINT,
		x: COORD,
		y: COORD,
	},
	queries: {
		get color(): string {
			return this.stroke === "none" ? this.fill : this.stroke;
		},
		get left(): number {
			return this.x;
		},
		get top(): number {
			return this.y - SIZE * 0.8;
		},
		// Text isn't measured: an estimate is enough to show the selection.
		get boxWidth(): number {
			return Math.max(1, this.text.length) * SIZE * 0.6;
		},
		get boxHeight(): number {
			return SIZE;
		},
		get isEmpty(): boolean {
			return this.text === "";
		},
	},
	on: {
		down: {
			run(next, [point]: [[number, number] | null], ctx) {
				if (point === null) return;
				ctx.notify("shapeDown", [this.id, point[0], point[1]]);
			},
		},
		move: {
			run(next, [point]: [[number, number] | null], ctx) {
				if (point !== null) ctx.notify("shapeMove", [point[0], point[1]]);
			},
		},
		up: {
			run(next, [], ctx) {
				ctx.notify("shapeUp", []);
			},
		},
		setStyle: {
			pure: true,
			constraints: {
				fill: PAINT,
				stroke: PAINT,
			},
			run(next, [fill, stroke, width]: [string, string, 2 | 1 | 4 | 8]) {
				next.fill = fill;
				next.stroke = stroke;
				next.width = width;
			},
		},
		moveBy: {
			pure: true,
			run(next, [dx, dy]: [number, number]) {
				next.x = this.x + dx;
				next.y = this.y + dy;
			},
		},
		setText: {
			pure: true,
			run(next, [value]: [string]) {
				next.text = value;
			},
		},
	},
	view: text(
		{
			x: field("x"),
			y: field("y"),
			fill: field("color"),
			"font-size": `${SIZE}`,
			"font-family": "sans-serif",
			style: "user-select:none;cursor:default",
			"on:pointerdown+capture": send("down", svgPoint()),
			"on:pointermove": send("move", svgPoint()),
			"on:pointerup": send("up"),
			"on:pointercancel": send("up"),
		},
		field("text"),
	),
};
