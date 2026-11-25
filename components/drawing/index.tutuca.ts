// components/drawing/index.js (Drawing) as a pure-tutuca module: a small vector drawing editor
// in SVG, simple like MS Paint and vector like Inkscape: rectangle, ellipse, line and polyline
// tools, a select tool to pick and move shapes, raise, lower, duplicate and delete, fill and
// stroke from a palette (click for fill, right click for stroke), stroke widths, undo and redo,
// and export as an .svg file. Pointer events turn into messages with coordinates (startAt,
// moveTo, end), so drawing can be scripted and tested.
//
// Where JS reads ctx.event, the view sends what the handler needs: the pointer's point in the
// svg's viewBox (svgPoint(), with +capture, as shapes.tutuca.ts does) and its button, a key
// event's key and modifiers. The key handler prevents the key's default only when it handled the
// key (ctx.preventDefault()), and setStroke always does, as JS's ctx.event?.preventDefault().
// What JS reads by reflection of a held shape (specOf(s).name, s.points, s.x0) is nameOf and
// fieldsOf here. Where JS calls another message's run (key, down, shapeDown), both call the same
// helper, given the draft. JS's toSvg() method is a query, toSvg.
import { fieldsOf, get, itemsOf, matches, nameOf, range } from "tutuca/data";
import {
	button,
	div,
	each,
	eventKey,
	eventProperty,
	field,
	g,
	rect,
	render,
	renderEach,
	send,
	span,
	svg,
	svgPoint,
	targetValue,
	when,
} from "tutuca/view";
import type { Ellipse, Line, Polyline, Rect } from "./shapes.tutuca.ts";
import { COORD, COORD_MAX, evenPairs, PAINT, PALETTE } from "./shapes.tutuca.ts";
import { swatchStyle, TOOL_OFF, TOOL_ON, toolButton, toolButtons } from "./tools.tutuca.ts";

/** A shape a drawing holds (JS: t.component(SHAPES)). */
export type Shape = Rect | Ellipse | Line | Polyline;
const NO_PARAMS: string[] = [];
export type ToolId = "select" | "rect" | "ellipse" | "line" | "polyline";
export type ShapeKind = "rect" | "ellipse" | "line" | "polyline";
/** A shape as data: its kind and fields, corners for a rect, an ellipse or a line, points for a
 * polyline (the others null). */
export type ShapeData = {
	kind: ShapeKind;
	id: string;
	fill: string;
	stroke: string;
	width: 2 | 1 | 4 | 8;
	x0: number | null;
	y0: number | null;
	x1: number | null;
	y1: number | null;
	points: number[] | null;
};
/** The canvas and its shapes as data, back to front: what load takes and content gives. */
export type DrawingData = { width: number; height: number; shapes: ShapeData[] };

const TOOLS: Tool[] = [
	{ id: "select", icon: "⬉", label: "Select and move (S)", shape: "" },
	{ id: "rect", icon: "▭", label: "Rectangle (R)", shape: "Rect" },
	{ id: "ellipse", icon: "◯", label: "Ellipse (E)", shape: "Ellipse" },
	{ id: "line", icon: "╱", label: "Line (L)", shape: "Line" },
	{
		id: "polyline",
		icon: "⌇",
		label: "Polyline: click points, double click or Enter to finish (P)",
		shape: "Polyline",
	},
];
const MAX_HISTORY = 50;
const SIZE = { int: true, min: 16, max: 4000 };
const PAINT_TEXT = "^(none|#[0-9a-f]{6})$";
const NO_BOX = { x: 0, y: 0, w: 0, h: 0 };

// The named checks of the drawing's types: drawing for what load takes (JS: drawingData's
// types and its shapes' checks), twoPairs for the points an agent adds a polyline with.
export const checks = {
	twoPairs(ps: number[]): boolean {
		return evenPairs(ps, 2);
	},
	drawing(d: DrawingData): boolean {
		return isSize(d.width) && isSize(d.height) && d.shapes.every((s) => isShapeData(s));
	},
};
function isSize(v: number): boolean {
	return Math.floor(v) === v && v >= 16 && v <= 4000;
}
function isCoord(v: number | null): boolean {
	return v === null || (v >= -COORD_MAX && v <= COORD_MAX);
}
function isShapeData(s: Readonly<ShapeData>): boolean {
	return (
		matches(s.fill, PAINT_TEXT) &&
		matches(s.stroke, PAINT_TEXT) &&
		isCoord(s.x0) &&
		isCoord(s.y0) &&
		isCoord(s.x1) &&
		isCoord(s.y1) &&
		(s.points === null ||
			(evenPairs(s.points, 2) && s.points.every((v) => v >= -COORD_MAX && v <= COORD_MAX)))
	);
}

// -- tools and shapes, read -----------------------------------------------------

function toolOf(id: string): Tool {
	return TOOLS.find((tool) => tool.id === id) ?? { id, icon: "", label: "", shape: "" };
}
/** The tool of that id, or null for none. */
function toolNamed(id: string): ToolId | null {
	if (id === "select") return "select";
	if (id === "rect") return "rect";
	if (id === "ellipse") return "ellipse";
	if (id === "line") return "line";
	if (id === "polyline") return "polyline";
	return null;
}
/** The tool a key picks (JS: TOOL_KEYS), or null. */
function toolKey(key: string): ToolId | null {
	if (key === "s") return "select";
	if (key === "r") return "rect";
	if (key === "e") return "ellipse";
	if (key === "l") return "line";
	if (key === "p") return "polyline";
	return null;
}
/** A label up to its first ":" or "(", trimmed (JS: label.split(/[:(]/)[0].trim()). */
function beforeMark(text: string): string {
	const a = text.indexOf(":");
	const b = text.indexOf("(");
	const cut = a < 0 ? b : b < 0 ? a : Math.min(a, b);
	return (cut < 0 ? text : text.slice(0, cut)).trim();
}
function num(v: unknown): number {
	return typeof v === "number" ? v : 0;
}
function kindOf(s: Readonly<Shape>): ShapeKind {
	const name = nameOf(s);
	if (name === "Ellipse") return "ellipse";
	if (name === "Line") return "line";
	if (name === "Polyline") return "polyline";
	return "rect";
}
/** A polyline's points (JS: s.points). */
function pointsOf(s: Readonly<Shape>): number[] {
	return itemsOf(get(fieldsOf(s), "points")).map((v) => num(v));
}
/** A rect's, an ellipse's or a line's corner (JS: s.x0, ...). */
function cornerOf(s: Readonly<Shape>, key: string): number {
	return num(get(fieldsOf(s), key));
}
function hasUniqueIds(ids: readonly string[]): boolean {
	return ids.every((id, i) => ids.indexOf(id) === i);
}
function idsOf(shapes: Readonly<Shape[]>): string[] {
	return shapes.map((s) => s.id);
}
function shapeAt(self: Readonly<Drawing>, id: string): number {
	return self.shapes.findIndex((s) => s.id === id);
}
// What an agent draws with: shapes by id, in canvas coordinates, colors as #rrggbb or none.
function shapeLine(s: Readonly<Shape>): string {
	const kind: string = kindOf(s);
	const where =
		kind === "polyline"
			? `points ${pointsOf(s).join(",")}`
			: kind === "line"
				? `from (${cornerOf(s, "x0")}, ${cornerOf(s, "y0")}) to (${cornerOf(s, "x1")}, ${cornerOf(s, "y1")})`
				: `at (${s.left}, ${s.top}), ${s.boxWidth}×${s.boxHeight}`;
	return `${s.id} ${kind} ${where}, fill ${s.fill}, stroke ${s.stroke} ${s.width}px`;
}
function shapeDataOf(s: Readonly<Shape>): ShapeData {
	const kind = kindOf(s);
	const line = kind === "polyline";
	return {
		kind,
		id: s.id,
		fill: s.fill,
		stroke: s.stroke,
		width: s.width,
		x0: line ? null : cornerOf(s, "x0"),
		y0: line ? null : cornerOf(s, "y0"),
		x1: line ? null : cornerOf(s, "x1"),
		y1: line ? null : cornerOf(s, "y1"),
		points: line ? pointsOf(s) : null,
	};
}

// -- making shapes --------------------------------------------------------------

/** A shape of kind (a component's name), made of its style and corners or points. */
function makeShape(
	ctx: Readonly<MakeCtx>,
	name: string,
	id: string,
	fill: string,
	stroke: string,
	width: 2 | 1 | 4 | 8,
	corners: readonly number[],
	points: readonly number[],
): Shape {
	if (name === "Polyline") return ctx.make("Polyline", { id, fill, stroke, width, points });
	const [x0, y0, x1, y1] = [corners[0] ?? 0, corners[1] ?? 0, corners[2] ?? 0, corners[3] ?? 0];
	if (name === "Ellipse") return ctx.make("Ellipse", { id, fill, stroke, width, x0, y0, x1, y1 });
	if (name === "Line") return ctx.make("Line", { id, fill, stroke, width, x0, y0, x1, y1 });
	return ctx.make("Rect", { id, fill, stroke, width, x0, y0, x1, y1 });
}
/** A copy of s with another id (JS: ctx.make(specOf(s).name, { ...s, id })). */
function copyOf(ctx: Readonly<MakeCtx>, s: Readonly<Shape>, id: string): Shape {
	const corners = ["x0", "y0", "x1", "y1"].map((k) => cornerOf(s, k));
	return makeShape(ctx, nameOf(s) ?? "", id, s.fill, s.stroke, s.width, corners, pointsOf(s));
}

// -- what the messages do, given the draft ---------------------------------------

// Every change to the shapes goes through here, so it can be undone.
function remember(self: Readonly<Drawing>, next: Drawing): void {
	next.past = [...self.past.slice(-(MAX_HISTORY - 1)), self.shapes];
	next.future = [];
}
function commit(self: Readonly<Drawing>, next: Drawing, shape: Readonly<Shape>): void {
	next.current = null;
	if (shape.isEmpty) return;
	remember(self, next);
	next.shapes.push(shape);
}
function deselectMissing(next: Drawing): void {
	if (!next.shapes.some((s) => s.id === next.selected)) next.selected = "";
}
// Paint and width apply to the selection too, as one undoable change; null keeps its own.
function restyle(
	self: Readonly<Drawing>,
	next: Drawing,
	fill: string | null,
	stroke: string | null,
	width: 2 | 1 | 4 | 8 | null,
): void {
	const i = self.selectedIndex;
	const s = self.shapes[i];
	const at = next.shapes[i];
	if (i < 0 || s === undefined || at === undefined) return;
	remember(self, next);
	next.shapes[i] = tutuca.apply(
		at,
		"setStyle",
		fill ?? s.fill,
		stroke ?? s.stroke,
		width ?? s.width,
	);
}
function setTool(next: Drawing, tool: ToolId): void {
	next.tool = tool;
	next.current = null;
	if (tool !== "select") next.selected = "";
}
/** Pressing at x, y: the select tool deselects, a polyline being drawn takes another point (its
 * last one follows the pointer). True when a new shape is to be started there. */
function startAt(self: Readonly<Drawing>, next: Drawing, x: number, y: number): boolean {
	if (self.tool === "select") {
		next.selected = "";
		return false;
	}
	const c = next.current;
	if (c !== null && self.tool === "polyline") {
		const r = tutuca.applyNamed(c, "addPoint", [x, y]);
		if (r.ok !== undefined) next.current = r.ok;
		return false;
	}
	return true;
}
/** The shape the tool starts at x, y. */
function started(
	ctx: Readonly<MakeCtx>,
	self: Readonly<Drawing>,
	x: number,
	y: number,
	id: string,
): Shape {
	const kind = toolOf(self.tool).shape;
	const fill = kind === "Line" ? "none" : self.fill;
	return makeShape(ctx, kind, id, fill, self.stroke, self.strokeWidth, [x, y, x, y], [x, y, x, y]);
}
function moveTo(self: Readonly<Drawing>, next: Drawing, x: number, y: number): void {
	next.cursor = `${Math.round(x)}, ${Math.round(y)}`;
	const c = next.current;
	const from = self.dragFrom;
	const i = self.selectedIndex;
	const at = next.shapes[i];
	if (c !== null) next.current = tutuca.apply(c, "dragTo", x, y);
	else if (from !== null && self.selection !== null && at !== undefined) {
		next.shapes[i] = tutuca.apply(at, "moveBy", x - (from[0] ?? 0), y - (from[1] ?? 0));
		next.dragFrom = [x, y];
	}
}
// Ends a drag; a polyline goes on until finish.
function end(self: Readonly<Drawing>, next: Drawing): void {
	next.dragFrom = null;
	const c = self.current;
	if (c === null || self.tool === "polyline") return;
	commit(self, next, c);
}
function finish(ctx: Readonly<MakeCtx>, self: Readonly<Drawing>, next: Drawing): void {
	const shape = self.current;
	if (shape === null) return;
	if (nameOf(shape) !== "Polyline") {
		commit(self, next, shape);
		return;
	}
	// Without the point following the pointer, and the repeats a double click adds.
	const points = pointsOf(shape).slice(0, -2);
	const kept: number[] = [];
	for (const p of range(0, (points.length - (points.length % 2)) / 2)) {
		const [x, y] = [points[2 * p] ?? 0, points[2 * p + 1] ?? 0];
		const n = kept.length;
		if (kept[n - 2] !== x || kept[n - 1] !== y) kept.push(x, y);
	}
	const line = makeShape(
		ctx,
		"Polyline",
		shape.id,
		shape.fill,
		shape.stroke,
		shape.width,
		[],
		kept,
	);
	commit(self, next, line);
}
function cancel(next: Drawing): void {
	next.current = null;
	next.dragFrom = null;
	next.selected = "";
}
function raise(self: Readonly<Drawing>, next: Drawing): void {
	const i = self.selectedIndex;
	const [a, b] = [self.shapes[i], self.shapes[i + 1]];
	if (i < 0 || a === undefined || b === undefined) return;
	remember(self, next);
	next.shapes[i] = b;
	next.shapes[i + 1] = a;
}
function lower(self: Readonly<Drawing>, next: Drawing): void {
	const i = self.selectedIndex;
	const [a, b] = [self.shapes[i - 1], self.shapes[i]];
	if (i <= 0 || a === undefined || b === undefined) return;
	remember(self, next);
	next.shapes[i - 1] = b;
	next.shapes[i] = a;
}
// Toward the side with room, so a copy at the edge still shows apart.
function nudge(far: number): number {
	return far + 10 <= COORD_MAX ? 10 : -10;
}
// A copy a little down and right, above the original, which becomes the selection.
function duplicate(
	ctx: Readonly<MakeCtx>,
	self: Readonly<Drawing>,
	next: Drawing,
	id: string,
): void {
	const s = self.selection;
	if (s === null) return;
	remember(self, next);
	const at = self.selectedIndex + 1;
	const copy = tutuca.apply(
		copyOf(ctx, s, id),
		"moveBy",
		nudge(s.left + s.boxWidth),
		nudge(s.top + s.boxHeight),
	);
	next.shapes.splice(at, 0, copy);
	next.selected = id;
}
function remove(self: Readonly<Drawing>, next: Drawing): void {
	const i = self.selectedIndex;
	if (i < 0) return;
	remember(self, next);
	next.shapes.splice(i, 1);
	next.selected = "";
}
function undo(self: Readonly<Drawing>, next: Drawing): void {
	const last = self.past[self.past.length - 1];
	if (last === undefined) return;
	next.future = [self.shapes, ...self.future];
	next.shapes = last;
	next.past = self.past.slice(0, -1);
	deselectMissing(next);
}
function redo(self: Readonly<Drawing>, next: Drawing): void {
	const first = self.future[0];
	if (first === undefined) return;
	next.past = [...self.past.slice(-(MAX_HISTORY - 1)), self.shapes];
	next.shapes = first;
	next.future = self.future.slice(1);
	deselectMissing(next);
}
function clear(self: Readonly<Drawing>, next: Drawing): void {
	next.current = null;
	next.selected = "";
	if (self.shapes.length === 0) return;
	remember(self, next);
	next.shapes = [];
}

// -- the drawing ----------------------------------------------------------------

export interface DrawingAsks {
	saveFile(name: string, text: string, type: string): string;
}
export type Drawing = {
	width: number;
	height: number;
	tool: ToolId;
	/** For new shapes, and the selected one. */
	fill: string;
	stroke: string;
	strokeWidth: 2 | 1 | 4 | 8;
	shapes: (Rect | Ellipse | Line | Polyline)[];
	/** The selected shape's id, or "". */
	selected: string;
	/** The shape being drawn. */
	current: Rect | Ellipse | Line | Polyline | null;
	/** Where moving the selection was last. */
	dragFrom: number[] | null;
	/** Undo stays per tab. */
	past: (Rect | Ellipse | Line | Polyline)[][];
	future: (Rect | Ellipse | Line | Polyline)[][];
	cursor: string;
	readonly content: DrawingData;
	readonly summary: string;
	readonly toSvg: string;
	readonly viewBox: string;
	readonly selectedIndex: number;
	readonly selection: Shape | null;
	readonly hasSelection: boolean;
	readonly noSelection: boolean;
	readonly selectionBox: { x: number; y: number; w: number; h: number };
	readonly selX: number;
	readonly selY: number;
	readonly selW: number;
	readonly selH: number;
	readonly toolButtons: ToolButton[];
	readonly widthButtons: { value: string; label: string; cls: string; bar: string }[];
	readonly swatches: { paint: string; style: string; label: string }[];
	readonly fillStyle: string;
	readonly strokeStyle: string;
	readonly cannotUndo: boolean;
	readonly cannotRedo: boolean;
	readonly hasCurrent: boolean;
	readonly canvasStyle: string;
	readonly status: string;
};
export const Drawing = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Drawing",
			icon: "🎨",
			description: "Shapes you draw, move and layer.",
		},
		"https://tutuca.dev/meta/agent": {
			prompt:
				"An SVG drawing: shapes from back to front, in canvas coordinates (x right, y down, from the top left corner, inside its width and height). Rectangles and ellipses fill the box between two corners, lines go from one point to the other, polylines join points [x0, y0, x1, y1, ...]. Colors are #rrggbb (lowercase) or none; stroke widths are 1, 2, 4 or 8. Draw scenes from simple shapes, back ones first; check the summary after.",
			tools: [
				{
					name: "add_shape",
					kind: "message",
					target: null,
					description:
						"Add a rect, ellipse or line between two corners (a line between two points), in front of the rest.",
					params: ["kind", "x0", "y0", "x1", "y1", "fill", "stroke", "width"],
					result: null,
				},
				{
					name: "add_polyline",
					kind: "message",
					target: null,
					description: "Add a polyline through points [x0, y0, x1, y1, ...], in front of the rest.",
					params: ["points", "fill", "stroke", "width"],
					result: null,
				},
				{
					name: "move_shape",
					kind: "message",
					target: null,
					description: "Move a shape by dx, dy.",
					params: ["id", "dx", "dy"],
					result: null,
				},
				{
					name: "style_shape",
					kind: "message",
					target: null,
					description: "Change a shape's colors and stroke width.",
					params: ["id", "fill", "stroke", "width"],
					result: null,
				},
				{
					name: "layer_shape",
					kind: "message",
					target: null,
					description: "Move a shape to the front or back, or one step up or down.",
					params: ["id", "to"],
					result: null,
				},
				{
					name: "remove_shape",
					kind: "message",
					target: null,
					description: "Remove a shape.",
					params: ["id"],
					result: null,
				},
				{
					name: "undo",
					kind: "message",
					target: null,
					description: "Undo the last change.",
					params: NO_PARAMS,
					result: null,
				},
				{
					name: "redo",
					kind: "message",
					target: null,
					description: "Redo what was undone.",
					params: NO_PARAMS,
					result: null,
				},
				{
					name: "clear",
					kind: "message",
					target: null,
					description: "Remove every shape.",
					params: NO_PARAMS,
					result: null,
				},
			],
		},
		"https://tutuca.dev/meta/data": {
			load: "load",
			data: "content",
			samples: {
				sun: {
					width: 320,
					height: 200,
					shapes: [
						{
							kind: "rect",
							id: "sky",
							fill: "#99d9ea",
							stroke: "none",
							width: 1,
							x0: 0,
							y0: 0,
							x1: 320,
							y1: 200,
							points: null,
						},
						{
							kind: "ellipse",
							id: "sun",
							fill: "#ffc90e",
							stroke: "#ff7f27",
							width: 2,
							x0: 220,
							y0: 30,
							x1: 280,
							y1: 90,
							points: null,
						},
					],
				},
			},
		},
		// The cls of toolButtons and widthButtons.
		"https://tutuca.dev/meta/classes": { classes: `${TOOL_ON} ${TOOL_OFF}` },
	},
	defaults: {
		width: 640,
		height: 400,
		tool: "select",
		fill: "#99d9ea",
		stroke: "#000000",
		strokeWidth: 2,
		shapes: [],
		selected: "",
		current: null,
		dragFrom: null,
		past: [],
		future: [],
		cursor: "",
	},
	constraints: {
		width: SIZE,
		height: SIZE,
		fill: PAINT,
		stroke: PAINT,
		dragFrom: { minLength: 2, maxLength: 2, items: COORD },
		past: { minLength: 0, maxLength: 50 },
	},
	sync: {
		tool: "local",
		selected: "none",
		current: "none",
		dragFrom: "none",
		past: "none",
		future: "none",
		cursor: "none",
	},
	invariants: {
		uniqueIds(): boolean {
			return hasUniqueIds(idsOf(this.shapes));
		},
		// Undo and redo bring snapshots back as the shapes.
		uniqueIdsInHistory(): boolean {
			return (
				this.past.every((shapes) => hasUniqueIds(idsOf(shapes))) &&
				this.future.every((shapes) => hasUniqueIds(idsOf(shapes)))
			);
		},
		// The shape being drawn is committed as a new one, also after undo or redo.
		currentIsNew(): boolean {
			const c = this.current;
			if (c === null) return true;
			const id = c.id;
			const snapshots = [this.shapes, ...this.past, ...this.future];
			return !snapshots.some((shapes) => shapes.some((s) => s.id === id));
		},
		// Only a drawing tool draws, and only its kind of shape.
		currentMatchesTool(): boolean {
			const c = this.current;
			return c === null || nameOf(c) === toolOf(this.tool).shape;
		},
		// Its points so far, then the one that follows the pointer.
		drawnPolylineHasPointer(): boolean {
			const c = this.current;
			return c === null || nameOf(c) !== "Polyline" || pointsOf(c).length >= 4;
		},
		selectionExists(): boolean {
			return this.selected === "" || this.shapes.some((s) => s.id === this.selected);
		},
	},
	queries: {
		// The canvas and its shapes as data, back to front: what load takes.
		get content(): DrawingData {
			return {
				width: this.width,
				height: this.height,
				shapes: this.shapes.map((s) => shapeDataOf(s)),
			};
		},
		// The canvas and each shape, back to front, for an agent.
		get summary(): string {
			const shapes = this.shapes.map((s) => shapeLine(s)).join("\n");
			return `${this.width}×${this.height} canvas, ${this.shapes.length} shapes:\n${shapes === "" ? "none" : shapes}`;
		},
		// The drawing as a standalone SVG document.
		get toSvg(): string {
			const body = this.shapes.map((s) => `  ${s.toSvg}\n`).join("");
			return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${this.viewBox}" width="${this.width}" height="${this.height}">\n${body}</svg>\n`;
		},
		get viewBox(): string {
			return `0 0 ${this.width} ${this.height}`;
		},
		get selectedIndex(): number {
			return this.shapes.findIndex((s) => s.id === this.selected);
		},
		get selection(): Shape | null {
			return this.shapes[this.selectedIndex] ?? null;
		},
		get hasSelection(): boolean {
			return this.selection !== null;
		},
		get noSelection(): boolean {
			return !this.hasSelection;
		},
		// The selection's box, with a margin so it doesn't hide thin shapes.
		get selectionBox(): { x: number; y: number; w: number; h: number } {
			const s = this.selection;
			if (s === null) return NO_BOX;
			const m = s.width / 2 + 4;
			return { x: s.left - m, y: s.top - m, w: s.boxWidth + 2 * m, h: s.boxHeight + 2 * m };
		},
		get selX(): number {
			return this.selectionBox.x;
		},
		get selY(): number {
			return this.selectionBox.y;
		},
		get selW(): number {
			return this.selectionBox.w;
		},
		get selH(): number {
			return this.selectionBox.h;
		},
		get toolButtons(): ToolButton[] {
			return TOOLS.map((tool) => toolButton(tool, this.tool));
		},
		get widthButtons(): { value: string; label: string; cls: string; bar: string }[] {
			return [1, 2, 4, 8].map((w) => ({
				value: String(w),
				label: `${w}px stroke`,
				cls: w === this.strokeWidth ? TOOL_ON : TOOL_OFF,
				bar: `display:block;width:1.2rem;background:currentColor;height:${w}px`,
			}));
		},
		get swatches(): { paint: string; style: string; label: string }[] {
			return ["none", ...PALETTE].map((p) => ({
				paint: p,
				style: swatchStyle(p),
				label: `${p}: click for fill, right click for stroke`,
			}));
		},
		get fillStyle(): string {
			return swatchStyle(this.fill);
		},
		get strokeStyle(): string {
			return swatchStyle(this.stroke);
		},
		get cannotUndo(): boolean {
			return this.past.length === 0;
		},
		get cannotRedo(): boolean {
			return this.future.length === 0;
		},
		get hasCurrent(): boolean {
			return this.current !== null;
		},
		get canvasStyle(): string {
			// Scales with its width.
			return `cursor:${this.tool === "select" ? "default" : "crosshair"};touch-action:none;background:#ffffff;height:auto`;
		},
		get status(): string {
			const s = this.selection;
			const what = s === null ? beforeMark(toolOf(this.tool).label) : `${s.id} selected`;
			const where = this.cursor === "" ? "" : ` · ${this.cursor}`;
			const n = this.shapes.length;
			return `${what} · ${n} ${n === 1 ? "shape" : "shapes"}${where}`;
		},
	},
	loops: {
		shapes: {
			key(key: number, shape: Shape): string {
				return shape.id;
			},
		},
	},
	view: div(
		{ class: "flex flex-col gap-2 rounded-box border border-base-300 bg-base-200 p-2 select-none" },
		div(
			{ class: "flex flex-wrap items-center gap-2" },
			div({ class: "join", role: "toolbar", "aria-label": "Tools" }, toolButtons()),
			div(
				{ class: "join", role: "group", "aria-label": "Stroke width" },
				each(
					field("widthButtons"),
					button(
						{
							class: field("cls"),
							title: field("label"),
							value: field("value"),
							"on:click": send("setWidth", targetValue()),
						},
						span({ style: field("bar") }),
					),
				),
			),
			div(
				{ class: "join", role: "group", "aria-label": "Selection" },
				button(
					{
						class: "btn btn-sm join-item",
						disabled: field("noSelection"),
						title: "Raise (Page Up)",
						"on:click": send("raise"),
					},
					"Raise",
				),
				button(
					{
						class: "btn btn-sm join-item",
						disabled: field("noSelection"),
						title: "Lower (Page Down)",
						"on:click": send("lower"),
					},
					"Lower",
				),
				button(
					{
						class: "btn btn-sm join-item",
						disabled: field("noSelection"),
						title: "Duplicate (Ctrl+D)",
						"on:click": send("duplicate"),
					},
					"Duplicate",
				),
				button(
					{
						class: "btn btn-sm join-item",
						disabled: field("noSelection"),
						title: "Delete (Del)",
						"on:click": send("remove"),
					},
					"Delete",
				),
			),
			div(
				{ class: "join" },
				button(
					{
						class: "btn btn-sm join-item",
						disabled: field("cannotUndo"),
						title: "Undo (Ctrl+Z)",
						"on:click": send("undo"),
					},
					"↶",
				),
				button(
					{
						class: "btn btn-sm join-item",
						disabled: field("cannotRedo"),
						title: "Redo (Ctrl+Y)",
						"on:click": send("redo"),
					},
					"↷",
				),
			),
			button({ class: "btn btn-sm", "on:click": send("clear") }, "New"),
			button({ class: "btn btn-sm", "on:click": send("exportSvg") }, "Save .svg"),
		),
		div(
			{ class: "flex flex-wrap items-center gap-2" },
			div(
				{ class: "flex items-center gap-1 text-xs", title: "Fill and stroke" },
				"Fill",
				span({ class: "size-5 border border-base-content/40", style: field("fillStyle") }),
				"Stroke",
				span({ class: "size-5 border border-base-content/40", style: field("strokeStyle") }),
			),
			div(
				{ class: "flex flex-wrap gap-0.5" },
				each(
					field("swatches"),
					button({
						class: "size-5 border border-base-content/30",
						style: field("style"),
						title: field("label"),
						"aria-label": field("paint"),
						value: field("paint"),
						"on:click": send("setFill", targetValue()),
						"on:contextmenu": send("setStroke", targetValue()),
					}),
				),
			),
		),
		div(
			{
				class: "overflow-auto rounded border border-base-300 bg-base-300 p-2 outline-none",
				tabindex: "0",
				"on:keydown": send(
					"key",
					eventKey(),
					eventProperty("ctrlKey"),
					eventProperty("metaKey"),
					eventProperty("shiftKey"),
				),
			},
			svg(
				{
					class: "block max-w-full shadow",
					viewBox: field("viewBox"),
					width: field("width"),
					height: field("height"),
					style: field("canvasStyle"),
					role: "img",
					"aria-label": "Drawing canvas",
					"on:pointerdown+capture": send("down", svgPoint(), eventProperty("button")),
					"on:pointermove": send("move", svgPoint()),
					"on:pointerup": send("up"),
					"on:pointercancel": send("up"),
					"on:dblclick": send("finish"),
				},
				g({}, renderEach(field("shapes"), "shapes")),
				when(field("hasCurrent"), render(field("current")), ""),
				when(
					field("hasSelection"),
					rect({
						x: field("selX"),
						y: field("selY"),
						width: field("selW"),
						height: field("selH"),
						fill: "none",
						stroke: "#3f48cc",
						"stroke-width": "1",
						"stroke-dasharray": "4 3",
						"pointer-events": "none",
					}),
					"",
				),
			),
		),
		div({ class: "px-1 text-xs tabular-nums opacity-70", "aria-live": "polite" }, field("status")),
	),
	on: {
		setTool: {
			run(next, [tool]: [string]) {
				const id = toolNamed(tool);
				if (id !== null) setTool(next, id);
			},
		},
		setWidth: {
			run(next, [width]: [string]) {
				const w = Number(width);
				if (w === 1 || w === 2 || w === 4 || w === 8) {
					next.strokeWidth = w;
					restyle(this, next, null, null, w);
				}
			},
		},
		setFill: {
			run(next, [p]: [string]) {
				if (!matches(p, PAINT_TEXT)) return;
				next.fill = p;
				restyle(this, next, p, null, null);
			},
		},
		// A right click on a swatch, as Inkscape's shift click.
		setStroke: {
			run(next, [p]: [string], ctx) {
				ctx.preventDefault();
				if (!matches(p, PAINT_TEXT)) return;
				next.stroke = p;
				restyle(this, next, null, p, null);
			},
		},
		// Drawing, by coordinates.
		startAt: {
			constraints: { x: COORD, y: COORD },
			run(next, [x, y]: [number, number], ctx) {
				if (startAt(this, next, x, y)) next.current = started(ctx, this, x, y, `s-${ctx.uuid()}`);
			},
		},
		moveTo: {
			constraints: { x: COORD, y: COORD },
			run(next, [x, y]: [number, number]) {
				moveTo(this, next, x, y);
			},
		},
		end: {
			run(next, []: []) {
				end(this, next);
			},
		},
		finish: {
			post(prev, next, []: []) {
				return next.current === null;
			},
			run(next, []: [], ctx) {
				finish(ctx, this, next);
			},
		},
		cancel: {
			run(next, []: []) {
				cancel(next);
			},
		},
		// Pointer events, turned into the messages above.
		down: {
			run(next, [point, which]: [[number, number] | null, number], ctx) {
				if (point === null || which > 0) return;
				const [x, y] = point;
				if (startAt(this, next, x, y)) next.current = started(ctx, this, x, y, `s-${ctx.uuid()}`);
			},
		},
		move: {
			run(next, [point]: [[number, number] | null]) {
				if (point !== null) moveTo(this, next, point[0], point[1]);
			},
		},
		up: {
			run(next, []: []) {
				end(this, next);
			},
		},
		// From a pressed shape: the select tool picks it up, the others draw over it.
		shapeDown: {
			constraints: { x: COORD, y: COORD },
			run(next, [id, x, y]: [string, number, number], ctx) {
				ctx.stopNext();
				if (this.tool !== "select") {
					if (startAt(this, next, x, y)) next.current = started(ctx, this, x, y, `s-${ctx.uuid()}`);
					return;
				}
				if (!this.shapes.some((s) => s.id === id)) return;
				remember(this, next); // So moving it can be undone.
				next.selected = id;
				next.dragFrom = [x, y];
			},
		},
		shapeMove: {
			constraints: { x: COORD, y: COORD },
			run(next, [x, y]: [number, number], ctx) {
				ctx.stopNext();
				moveTo(this, next, x, y);
			},
		},
		shapeUp: {
			run(next, []: [], ctx) {
				ctx.stopNext();
				end(this, next);
			},
		},
		raise: {
			run(next, []: []) {
				raise(this, next);
			},
		},
		lower: {
			run(next, []: []) {
				lower(this, next);
			},
		},
		duplicate: {
			run(next, []: [], ctx) {
				if (this.selection !== null) duplicate(ctx, this, next, `s-${ctx.uuid()}`);
			},
		},
		remove: {
			run(next, []: []) {
				remove(this, next);
			},
		},
		// The agent's: shapes made and changed by id, each change undoable.
		// A drawing as content gives it, in place of this one; undoable.
		load: {
			pure: true,
			constraints: { data: { check: "drawing" } },
			pre(prev, [data]: [DrawingData]) {
				return hasUniqueIds(data.shapes.map((s) => s.id));
			},
			why: "two shapes have the same id",
			run(next, [data]: [DrawingData], ctx) {
				remember(this, next);
				next.width = data.width;
				next.height = data.height;
				next.selected = "";
				next.current = null;
				next.shapes = data.shapes.map((s) => {
					const name =
						s.kind === "polyline"
							? "Polyline"
							: s.kind === "ellipse"
								? "Ellipse"
								: s.kind === "line"
									? "Line"
									: "Rect";
					const corners = [s.x0 ?? 0, s.y0 ?? 0, s.x1 ?? 0, s.y1 ?? 0];
					return makeShape(ctx, name, s.id, s.fill, s.stroke, s.width, corners, s.points ?? []);
				});
			},
		},
		add_shape: {
			constraints: {
				x0: COORD,
				y0: COORD,
				x1: COORD,
				y1: COORD,
				fill: PAINT,
				stroke: PAINT,
			},
			run(
				next,
				[kind, x0, y0, x1, y1, fill, stroke, width]: [
					"rect" | "ellipse" | "line",
					number,
					number,
					number,
					number,
					string,
					string,
					2 | 1 | 4 | 8,
				],
				ctx,
			) {
				const name = kind === "ellipse" ? "Ellipse" : kind === "line" ? "Line" : "Rect";
				const id = `s-${ctx.uuid()}`;
				remember(this, next);
				next.shapes.push(makeShape(ctx, name, id, fill, stroke, width, [x0, y0, x1, y1], []));
			},
		},
		add_polyline: {
			constraints: {
				points: { check: "twoPairs", items: COORD },
				fill: PAINT,
				stroke: PAINT,
			},
			run(next, [points, fill, stroke, width]: [number[], string, string, 2 | 1 | 4 | 8], ctx) {
				const id = `s-${ctx.uuid()}`;
				remember(this, next);
				next.shapes.push(ctx.make("Polyline", { id, points, fill, stroke, width }));
			},
		},
		move_shape: {
			pure: true,
			pre(prev, [id]: [string, number, number]) {
				return shapeAt(prev, id) !== -1;
			},
			why(prev, [id]: [string, number, number]): string {
				return `there's no shape ${id}`;
			},
			run(next, [id, dx, dy]: [string, number, number]) {
				const i = shapeAt(this, id);
				const at = next.shapes[i];
				if (at === undefined) return;
				remember(this, next);
				next.shapes[i] = tutuca.apply(at, "moveBy", dx, dy);
			},
		},
		style_shape: {
			pure: true,
			constraints: { fill: PAINT, stroke: PAINT },
			pre(prev, [id]: [string, string, string, 2 | 1 | 4 | 8]) {
				return shapeAt(prev, id) !== -1;
			},
			why(prev, [id]: [string, string, string, 2 | 1 | 4 | 8]): string {
				return `there's no shape ${id}`;
			},
			run(next, [id, fill, stroke, width]: [string, string, string, 2 | 1 | 4 | 8]) {
				const i = shapeAt(this, id);
				const at = next.shapes[i];
				if (at === undefined) return;
				remember(this, next);
				next.shapes[i] = tutuca.apply(at, "setStyle", fill, stroke, width);
			},
		},
		layer_shape: {
			pure: true,
			pre(prev, [id]: [string, "front" | "back" | "up" | "down"]) {
				return shapeAt(prev, id) !== -1;
			},
			why(prev, [id]: [string, "front" | "back" | "up" | "down"]): string {
				return `there's no shape ${id}`;
			},
			run(next, [id, to]: [string, "front" | "back" | "up" | "down"]) {
				const i = shapeAt(this, id);
				const last = this.shapes.length - 1;
				const j =
					to === "front"
						? last
						: to === "back"
							? 0
							: to === "up"
								? Math.min(i + 1, last)
								: Math.max(i - 1, 0);
				const shape = this.shapes[i];
				if (i === j || shape === undefined) return;
				remember(this, next);
				const shapes = this.shapes.filter((s, k) => k !== i);
				shapes.splice(j, 0, shape);
				next.shapes = shapes;
			},
		},
		remove_shape: {
			pure: true,
			pre(prev, [id]: [string]) {
				return shapeAt(prev, id) !== -1;
			},
			why(prev, [id]: [string]): string {
				return `there's no shape ${id}`;
			},
			run(next, [id]: [string]) {
				remember(this, next);
				next.shapes.splice(shapeAt(this, id), 1);
				if (this.selected === id) next.selected = "";
			},
		},
		undo: {
			pure: true,
			run(next, []: []) {
				undo(this, next);
			},
		},
		redo: {
			pure: true,
			run(next, []: []) {
				redo(this, next);
			},
		},
		clear: {
			pure: true,
			post(prev, next, []: []) {
				return next.shapes.length === 0;
			},
			run(next, []: []) {
				clear(this, next);
			},
		},
		key: {
			run(next, [k, ctrl, meta, shift]: [string, boolean, boolean, boolean], ctx) {
				const key = k.toLowerCase();
				if (ctrl === true || meta === true) {
					if (key === "z" && shift !== true) undo(this, next);
					else if (key === "y" || key === "z") redo(this, next);
					else if (key === "d") {
						if (this.selection !== null) duplicate(ctx, this, next, `s-${ctx.uuid()}`);
					} else return;
				} else if (key === "delete" || key === "backspace") remove(this, next);
				else if (key === "pageup") raise(this, next);
				else if (key === "pagedown") lower(this, next);
				else if (key === "enter") finish(ctx, this, next);
				else if (key === "escape") cancel(next);
				else {
					const tool = toolKey(key);
					if (tool === null) return;
					setTool(next, tool);
				}
				ctx.preventDefault();
			},
		},
		exportSvg: {
			run(next, []: [], ctx) {
				ctx.ask("saveFile", ["drawing.svg", this.toSvg, "image/svg+xml"]);
			},
		},
	},
	answers: {
		saveFile: {
			ok(next, [kind]: [string]) {},
			error(next, [error]: [unknown]) {},
			unhandled(next, []: []) {},
		},
	},
};
