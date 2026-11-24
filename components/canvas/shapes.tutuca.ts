// The canvas's Text (shapes.js) as a pure-tutuca module: one line of text that presses, moves and
// restyles like the drawing's shapes (drawing/shapes.tutuca.ts), so the canvas handles them all
// alike. A module can't import another's values, so what it shares with those is repeated here.
//
// shapes.js's Arrow isn't here: its head's points come from Math.atan2, Math.cos and Math.sin,
// which pure-js leaves out, and a rewrite with the shaft's unit vector gives points that differ
// from the original's in the last digits (by up to about 1e-13), so the rendered head isn't the
// same.
//
// Where the original reads the pointer's point off ctx.event (svgPoint) and captures it, the
// view sends svgPoint() on "on:pointerdown+capture", so down and move take the point as an arg.

import { field, send, svgPoint, text } from "tutuca/view";

const SIZE = 20;
// A color like #1f2937, or none, as SVG's fill and stroke take them.
const PAINT = { pattern: "^(none|#[0-9a-f]{6})$" };
const COORD = { min: -10000, max: 10000 };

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
