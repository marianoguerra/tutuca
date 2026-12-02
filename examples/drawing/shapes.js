// The shapes a drawing holds (Rect, Ellipse, Line, Polyline), what a drawing may ask of any of
// them (Shape, an Interface), their paint and coordinate types, and their views. No DOM is
// touched here.
import {
	component,
	eventProperty,
	field,
	Interface,
	message,
	Schema,
	send,
	svg,
	svgPoint,
} from "../../dist/tutuca.full.js";

const { ellipse, line, polyline, rect } = svg.tags;

export const PALETTE = [
	"#000000",
	"#7f7f7f",
	"#c3c3c3",
	"#ffffff",
	"#880015",
	"#ed1c24",
	"#ff7f27",
	"#fff200",
	"#22b14c",
	"#00a2e8",
	"#3f48cc",
	"#a349a4",
	"#b97a57",
	"#ffaec9",
	"#99d9ea",
	"#c8bfe7",
];
const COLOR = /^#[0-9a-f]{6}$/;
// A color or "none", as SVG's fill and stroke take them. One function, so every paint type has
// the same signature, the one Shape says.
export const isPaint = (value) => value === "none" || COLOR.test(value);
export const paint = (fallback) =>
	Schema.String.check(Schema.makeFilter(isPaint, { identifier: "Paint" })).annotate({
		default: fallback,
	});
export const WIDTHS = [1, 2, 4, 8];
export const strokeWidth = () => Schema.Literals([2, 1, 4, 8]);

export const COORD_MAX = 10000;
export const coord = () =>
	Schema.Number.check(Schema.isBetween({ minimum: -COORD_MAX, maximum: COORD_MAX }));
// A point in the canvas's coordinates: what svgPoint() gives, and what a drawing is told.
export const point = () => Schema.Struct({ x: coord(), y: coord() });
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const fit = (value) => clamp(value, -COORD_MAX, COORD_MAX);
// The part of a move that keeps the whole shape within range, so it stops at the edge.
const moveInRange = (shape, dx, dy) => [
	clamp(dx, -COORD_MAX - shape.left, COORD_MAX - shape.left - shape.boxWidth),
	clamp(dy, -COORD_MAX - shape.top, COORD_MAX - shape.top - shape.boxHeight),
];

const moveArgs = Schema.Struct({ dx: Schema.Number, dy: Schema.Number });
const styleArgs = Schema.Struct({
	fill: paint("none"),
	stroke: paint("#000000"),
	width: strokeWidth(),
});
const pointArgs = Schema.Struct({ at: point() });

// What a drawing knows of a shape, whichever it is: where its box is, whether it is too small
// to keep, its SVG text, and what it does with the messages a drawing applies to it.
export const Shape = new Interface("Shape", {
	pure: { moveBy: moveArgs, dragTo: pointArgs, setStyle: styleArgs },
	queries: { left: {}, top: {}, boxWidth: {}, boxHeight: {}, isEmpty: {}, svgText: {} },
	notifies: { pressed: null },
});

const shapeFields = () => ({
	id: Schema.String,
	fill: paint("none"),
	stroke: paint("#000000"),
	width: strokeWidth(),
});
const attrsText = (shape) =>
	`fill="${shape.fill}" stroke="${shape.stroke}" stroke-width="${shape.width}"`;
// Getters kept as getters: spreading an object would read them.
const joined = (...parts) =>
	Object.defineProperties(
		{},
		Object.assign({}, ...parts.map((part) => Object.getOwnPropertyDescriptors(part))),
	);

// What every shape's view says besides its geometry: its paint, and that pressing it is
// something its drawing hears of. The press captures the pointer, so the drag's moves and its
// release reach the canvas, wherever the pointer goes.
const paintAttrs = {
	fill: field("fill"),
	stroke: field("stroke"),
	"stroke-width": field("width"),
	"on:pointerdown+capture": send("press", { at: svgPoint(), button: eventProperty("button") }),
};
// What every shape takes: the shapes of the args are the interface's.
const shapeMessages = { press: null, setStyle: styleArgs, dragTo: pointArgs, moveBy: moveArgs };
const shapeOn = {
	// A shape doesn't know what a press means: the select tool picks it up, the others draw
	// over it. It says so upwards, where it was pressed.
	press: {
		run: (_draft, args, context) => {
			if (args.at === null || args.button > 0) return;
			context.notify(message("pressed", { at: args.at }));
		},
		emits: { notify: ["pressed"] },
	},
	setStyle: {
		pure: true,
		run: (draft, args) => {
			draft.fill = args.fill;
			draft.stroke = args.stroke;
			draft.width = args.width;
		},
	},
};

// Rectangles, ellipses and lines are drawn from one corner to the other.
const cornerQueries = {
	get left() {
		return Math.min(this.x0, this.x1);
	},
	get top() {
		return Math.min(this.y0, this.y1);
	},
	get boxWidth() {
		return Math.abs(this.x1 - this.x0);
	},
	get boxHeight() {
		return Math.abs(this.y1 - this.y0);
	},
	get isEmpty() {
		return this.boxWidth < 1 && this.boxHeight < 1;
	},
};
const cornerShape = (name, queries, view) =>
	component({
		name,
		implements: [Shape],
		model: Schema.Struct({ ...shapeFields(), x0: coord(), y0: coord(), x1: coord(), y1: coord() }),
		messages: shapeMessages,
	}).make({
		queries: joined(cornerQueries, queries),
		on: {
			...shapeOn,
			// While drawing, the far corner follows the pointer.
			dragTo: {
				pure: true,
				run: (draft, { at }) => {
					draft.x1 = at.x;
					draft.y1 = at.y;
				},
			},
			moveBy: {
				pure: true,
				run: (draft, args) => {
					const [dx, dy] = moveInRange(draft, args.dx, args.dy);
					draft.x0 = fit(draft.x0 + dx);
					draft.x1 = fit(draft.x1 + dx);
					draft.y0 = fit(draft.y0 + dy);
					draft.y1 = fit(draft.y1 + dy);
				},
			},
		},
		view,
	});

export const rectSpec = cornerShape(
	"Rect",
	{
		get svgText() {
			return `<rect x="${this.left}" y="${this.top}" width="${this.boxWidth}" height="${this.boxHeight}" ${attrsText(this)}/>`;
		},
	},
	rect({
		x: field("left"),
		y: field("top"),
		width: field("boxWidth"),
		height: field("boxHeight"),
		...paintAttrs,
	}),
);

export const ellipseSpec = cornerShape(
	"Ellipse",
	{
		get cx() {
			return (this.x0 + this.x1) / 2;
		},
		get cy() {
			return (this.y0 + this.y1) / 2;
		},
		get rx() {
			return this.boxWidth / 2;
		},
		get ry() {
			return this.boxHeight / 2;
		},
		get svgText() {
			return `<ellipse cx="${this.cx}" cy="${this.cy}" rx="${this.rx}" ry="${this.ry}" ${attrsText(this)}/>`;
		},
	},
	ellipse({ cx: field("cx"), cy: field("cy"), rx: field("rx"), ry: field("ry"), ...paintAttrs }),
);

export const lineSpec = cornerShape(
	"Line",
	{
		get svgText() {
			return `<line x1="${this.x0}" y1="${this.y0}" x2="${this.x1}" y2="${this.y1}" ${attrsText(this)} stroke-linecap="round"/>`;
		},
	},
	line({
		x1: field("x0"),
		y1: field("y0"),
		x2: field("x1"),
		y2: field("y1"),
		"stroke-linecap": "round",
		...paintAttrs,
	}),
);

// x, y pairs, at least one.
const isPairs = (points) => points.length >= 2 && points.length % 2 === 0;
// Built a point per click; while drawing, the last point follows the pointer.
export const polylineSpec = component({
	name: "Polyline",
	implements: [Shape],
	model: Schema.Struct({
		...shapeFields(),
		points: Schema.Array(coord())
			.check(Schema.makeFilter(isPairs, { identifier: "Pairs" }))
			.annotate({ default: [0, 0] }),
	}),
	messages: { ...shapeMessages, addPoint: pointArgs },
}).make({
	queries: {
		get xs() {
			return this.points.filter((_, i) => i % 2 === 0);
		},
		get ys() {
			return this.points.filter((_, i) => i % 2 === 1);
		},
		get left() {
			return Math.min(...this.xs);
		},
		get top() {
			return Math.min(...this.ys);
		},
		get boxWidth() {
			return Math.max(...this.xs) - this.left;
		},
		get boxHeight() {
			return Math.max(...this.ys) - this.top;
		},
		get isEmpty() {
			return this.points.length < 4 || (this.boxWidth < 1 && this.boxHeight < 1);
		},
		get pointsAttr() {
			const pairs = [];
			for (let i = 0; i < this.points.length; i += 2)
				pairs.push(`${this.points[i]},${this.points[i + 1]}`);
			return pairs.join(" ");
		},
		get svgText() {
			return `<polyline points="${this.pointsAttr}" ${attrsText(this)} stroke-linejoin="round"/>`;
		},
	},
	on: {
		...shapeOn,
		dragTo: {
			pure: true,
			run: (draft, { at }) => {
				draft.points.splice(-2, 2, at.x, at.y);
			},
		},
		addPoint: {
			pure: true,
			run: (draft, { at }) => {
				draft.points.push(at.x, at.y);
			},
		},
		moveBy: {
			pure: true,
			run: (draft, args) => {
				const [dx, dy] = moveInRange(draft, args.dx, args.dy);
				draft.points = draft.points.map((v, i) => fit(v + (i % 2 === 0 ? dx : dy)));
			},
		},
	},
	view: polyline({ points: field("pointsAttr"), "stroke-linejoin": "round", ...paintAttrs }),
});

export const shapeSpecs = [rectSpec, ellipseSpec, lineSpec, polylineSpec];
