// The shapes a drawing holds (shapes.js: Rect, Ellipse, Line, Polyline) as a pure-tutuca module:
// their paint, their corners or points, and how a pointer draws them.
//
// Where the original reads the pointer's point off ctx.event (svgPoint) and captures it, the
// view sends svgPoint() on "on:pointerdown+capture", so down and move take the point as an arg.
// shapes.js's named checks are data here: paint is a pattern, a polyline has at least one
// point (minLength 2, so one with none isn't made, as in JS), and its points being even x, y
// pairs in range is an invariant (made, then reported, where JS doesn't make it), so what's
// generated for them isn't said. A stroke width is
// one of 2, 1, 4 or 8 (widthType's enum). toSvg and isEmpty are queries.

import { range } from "tutuca/data";
import { ellipse, field, line, polyline, rect, send, svgPoint } from "tutuca/view";

const COORD_MAX = 10000;
// A color like #1f2937, or none, as SVG's fill and stroke take them.
const PAINT = { pattern: "^(none|#[0-9a-f]{6})$" };
// A coordinate, -COORD_MAX to COORD_MAX.
const COORD = { min: -10000, max: 10000 };
// Math.min() and Math.max() of no numbers, as the original's spread gives them.
const INFINITY = 1 / 0;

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
function paintAttrs(fill: string, stroke: string, width: number): string {
	return `fill="${fill}" stroke="${stroke}" stroke-width="${width}"`;
}
function evenPairs(ps: readonly number[], minPairs: number): boolean {
	return (
		ps.length >= minPairs * 2 &&
		ps.length % 2 === 0 &&
		ps.every((v) => v >= -COORD_MAX && v <= COORD_MAX)
	);
}

// Pressing a shape selects it or starts a new shape over it, as the tool says.
// The canvas captures the pointer (+capture), so a drag's moves and release reach it, not the
// shape. Where nothing captures it, shapes pass them on, so a drag always ends.
const POINTER_EVENTS = {
	"on:pointerdown+capture": send("down", svgPoint()),
	"on:pointermove": send("move", svgPoint()),
	"on:pointerup": send("up"),
	"on:pointercancel": send("up"),
};

export interface RectNotifies {
	shapeDown(id: string, x: number, y: number): void;
	shapeMove(x: number, y: number): void;
	shapeUp(): void;
}
export type Rect = {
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
	readonly toSvg: string;
};
export const Rect = {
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
		get toSvg(): string {
			return `<rect x="${this.left}" y="${this.top}" width="${this.boxWidth}" height="${this.boxHeight}" ${paintAttrs(this.fill, this.stroke, this.width)}/>`;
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
		// While drawing, the far corner follows the pointer.
		dragTo: {
			pure: true,
			constraints: { x: COORD, y: COORD },
			run(next, [x, y]: [number, number]) {
				next.x1 = x;
				next.y1 = y;
			},
		},
		// fit only absorbs rounding: inRange already keeps the shape in range.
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
	view: rect({
		x: field("left"),
		y: field("top"),
		width: field("boxWidth"),
		height: field("boxHeight"),
		fill: field("fill"),
		stroke: field("stroke"),
		"stroke-width": field("width"),
		...POINTER_EVENTS,
	}),
};

export interface EllipseNotifies {
	shapeDown(id: string, x: number, y: number): void;
	shapeMove(x: number, y: number): void;
	shapeUp(): void;
}
export type Ellipse = {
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
	readonly cx: number;
	readonly cy: number;
	readonly rx: number;
	readonly ry: number;
	readonly isEmpty: boolean;
	readonly toSvg: string;
};
export const Ellipse = {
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
		get cx(): number {
			return (this.x0 + this.x1) / 2;
		},
		get cy(): number {
			return (this.y0 + this.y1) / 2;
		},
		get rx(): number {
			return this.boxWidth / 2;
		},
		get ry(): number {
			return this.boxHeight / 2;
		},
		get isEmpty(): boolean {
			return this.boxWidth < 1 && this.boxHeight < 1;
		},
		get toSvg(): string {
			return `<ellipse cx="${this.cx}" cy="${this.cy}" rx="${this.rx}" ry="${this.ry}" ${paintAttrs(this.fill, this.stroke, this.width)}/>`;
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
	view: ellipse({
		cx: field("cx"),
		cy: field("cy"),
		rx: field("rx"),
		ry: field("ry"),
		fill: field("fill"),
		stroke: field("stroke"),
		"stroke-width": field("width"),
		...POINTER_EVENTS,
	}),
};

export interface LineNotifies {
	shapeDown(id: string, x: number, y: number): void;
	shapeMove(x: number, y: number): void;
	shapeUp(): void;
}
export type Line = {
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
	readonly toSvg: string;
};
export const Line = {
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
		get toSvg(): string {
			return `<line x1="${this.x0}" y1="${this.y0}" x2="${this.x1}" y2="${this.y1}" ${paintAttrs(this.fill, this.stroke, this.width)} stroke-linecap="round"/>`;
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
	view: line({
		x1: field("x0"),
		y1: field("y0"),
		x2: field("x1"),
		y2: field("y1"),
		fill: field("fill"),
		stroke: field("stroke"),
		"stroke-width": field("width"),
		"stroke-linecap": "round",
		...POINTER_EVENTS,
	}),
};

export interface PolylineNotifies {
	shapeDown(id: string, x: number, y: number): void;
	shapeMove(x: number, y: number): void;
	shapeUp(): void;
}
// Built a point per click; while drawing, the last point follows the pointer.
export type Polyline = {
	id: string;
	fill: string;
	stroke: string;
	width: 2 | 1 | 4 | 8;
	points: number[];
	readonly pointsAttr: string;
	readonly xs: number[];
	readonly ys: number[];
	readonly left: number;
	readonly top: number;
	readonly boxWidth: number;
	readonly boxHeight: number;
	readonly isEmpty: boolean;
	readonly toSvg: string;
};
export const Polyline = {
	defaults: { id: "", fill: "none", stroke: "#000000", width: 2, points: [] },
	constraints: {
		fill: PAINT,
		stroke: PAINT,
		// At least one x, y pair, so a polyline with none isn't made (its default [] doesn't meet
		// it), as shapes.js's "pairs" check has it.
		points: { minLength: 2 },
	},
	invariants: {
		// x, y pairs, each coordinate in range: what minLength can't say (an odd count, a point
		// out of range) is checked here, not as it's made, until a field takes a named check.
		pairs() {
			return evenPairs(this.points, 1);
		},
	},
	queries: {
		get pointsAttr(): string {
			const n = this.points.length;
			return range(0, (n - (n % 2)) / 2)
				.map((i) => `${this.points[2 * i] ?? 0},${this.points[2 * i + 1] ?? 0}`)
				.join(" ");
		},
		get xs(): number[] {
			return this.points.filter((_, i) => i % 2 === 0);
		},
		get ys(): number[] {
			return this.points.filter((_, i) => i % 2 === 1);
		},
		get left(): number {
			return this.xs.reduce((m, v) => Math.min(m, v), INFINITY);
		},
		get top(): number {
			return this.ys.reduce((m, v) => Math.min(m, v), INFINITY);
		},
		get boxWidth(): number {
			return this.xs.reduce((m, v) => Math.max(m, v), -INFINITY) - this.left;
		},
		get boxHeight(): number {
			return this.ys.reduce((m, v) => Math.max(m, v), -INFINITY) - this.top;
		},
		get isEmpty(): boolean {
			return this.points.length < 4 || (this.boxWidth < 1 && this.boxHeight < 1);
		},
		get toSvg(): string {
			return `<polyline points="${this.pointsAttr}" ${paintAttrs(this.fill, this.stroke, this.width)} stroke-linejoin="round"/>`;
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
		// While drawing, the last point follows the pointer.
		dragTo: {
			pure: true,
			constraints: { x: COORD, y: COORD },
			run(next, [x, y]: [number, number]) {
				next.points.splice(-2, 2, x, y);
			},
		},
		addPoint: {
			pure: true,
			constraints: { x: COORD, y: COORD },
			run(next, [x, y]: [number, number]) {
				next.points.push(x, y);
			},
		},
		moveBy: {
			pure: true,
			run(next, [dx, dy]: [number, number]) {
				const mx = inRange(dx, this.left, this.boxWidth);
				const my = inRange(dy, this.top, this.boxHeight);
				next.points = this.points.map((v, i) => fit(v + (i % 2 === 0 ? mx : my)));
			},
		},
	},
	view: polyline({
		points: field("pointsAttr"),
		fill: field("fill"),
		stroke: field("stroke"),
		"stroke-width": field("width"),
		"stroke-linejoin": "round",
		...POINTER_EVENTS,
	}),
};
