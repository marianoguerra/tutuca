// A small vector drawing editor in SVG, simple like MS Paint and vector like Inkscape:
// rectangle, ellipse, line and polyline tools, a select tool to pick and move shapes, raise,
// lower, duplicate and delete, fill and stroke from a palette (click for fill, right click for
// stroke), stroke widths, undo and redo, and saving as an .svg file. The pointer is told as
// points in the canvas's coordinates (startAt, moveTo, end), so drawing is scripted and tested
// with no page. No DOM is touched here, and nothing here knows who saves a file.
import {
	$if,
	abstractPath,
	among,
	apply,
	ask,
	ComponentScope,
	call,
	component,
	defineViews,
	eventProperty,
	field,
	html,
	infoOf,
	on,
	render,
	renderEach,
	Schema,
	send,
	svg,
	svgPoint,
	update,
} from "../../dist/tutuca.full.js";
import {
	COORD_MAX,
	ellipseSpec,
	isPaint,
	lineSpec,
	PALETTE,
	paint,
	point,
	polylineSpec,
	rectSpec,
	Shape,
	shapeSpecs,
	strokeWidth,
	WIDTHS,
} from "./shapes.js";

// Who saves a file is the page's to say: { name, text, type } gives the name it was saved as.
export const saveFile = ask("saveFile");

const TOOLS = [
	{ id: "select", icon: "⬉", label: "Select and move (S)", spec: null, key: "s" },
	{ id: "rect", icon: "▭", label: "Rectangle (R)", spec: rectSpec, key: "r" },
	{ id: "ellipse", icon: "◯", label: "Ellipse (E)", spec: ellipseSpec, key: "e" },
	{ id: "line", icon: "╱", label: "Line (L)", spec: lineSpec, key: "l" },
	{
		id: "polyline",
		icon: "⌇",
		label: "Polyline: click points, double click or Enter to finish (P)",
		spec: polylineSpec,
		key: "p",
	},
];
const toolOf = (id) => TOOLS.find((tool) => tool.id === id);
const MAX_HISTORY = 50;
const ON = "btn btn-sm btn-square btn-primary join-item";
const OFF = "btn btn-sm btn-square join-item";
const shapes = () => Schema.Array(Schema.Implements(Shape));

const indexOf = (drawing, id) => drawing.shapes.findIndex((shape) => shape.id === id);
const hasUniqueIds = (list) => new Set(list.map((shape) => shape.id)).size === list.length;
const fieldsOf = (shape) =>
	Object.fromEntries(Object.keys(infoOf(shape).spec.fields).map((name) => [name, shape[name]]));

// Every change to the shapes can be undone, and no handler has to remember to say so: each runs
// on the drawing, and when the shapes it gives aren't the ones it had, those go on the past.
// Moving the selection is one change however many moves it takes: the shapes it began with
// are kept in `before` until it ends. What a handler is given last is the drawing as it was.
const remembering = (change) => ({
	replace: true,
	run: (drawing, args, context) => {
		const next = update(drawing, (draft) => change(draft, args, context, drawing));
		if (next.before !== null) return next;
		const had = drawing.before ?? drawing.shapes;
		if (next.shapes === had) return next;
		return update(next, (draft) => {
			draft.past = [...drawing.past.slice(-(MAX_HISTORY - 1)), had];
			draft.future = [];
		});
	},
});

// Where the pointer went down, with the tool in hand.
const startAt = (draft, at, context) => {
	if (draft.tool === "select") {
		draft.selected = "";
		return;
	}
	// A polyline being drawn takes another point; its last one follows the pointer.
	if (draft.current !== null && draft.tool === "polyline") {
		apply(draft.current, "addPoint", { at });
		return;
	}
	const { spec } = toolOf(draft.tool);
	const style = {
		fill: spec === lineSpec ? "none" : draft.fill,
		stroke: draft.stroke,
		width: draft.strokeWidth,
	};
	const where =
		spec === polylineSpec
			? { points: [at.x, at.y, at.x, at.y] }
			: { x0: at.x, y0: at.y, x1: at.x, y1: at.y };
	draft.current = context.make(spec, { id: `s-${context.uuid()}`, ...style, ...where });
};
// The shape being drawn joins the others, unless it is too small to see.
const commit = (draft) => {
	const shape = draft.current;
	draft.current = null;
	if (!shape.isEmpty) draft.shapes.push(shape);
};
// Paint and width go to the selection too.
const restyle = (draft, changes) => {
	const i = indexOf(draft, draft.selected);
	if (i < 0) return;
	const { fill, stroke, width } = draft.shapes[i];
	apply(draft.shapes[i], "setStyle", { fill, stroke, width, ...changes });
};
const deselectMissing = (draft) => {
	if (indexOf(draft, draft.selected) < 0) draft.selected = "";
};

// A paint's swatch: its color, or white struck through in red for none.
const NONE_STYLE = "background:repeating-linear-gradient(45deg,#fff 0 3px,#ef4444 3px 5px)";
export const swatchStyle = (paint) => (paint === "none" ? NONE_STYLE : `background:${paint}`);

const { div, span, button } = html.tags;
const { g, rect } = svg.tags;
const svgTag = svg.tags.svg;

// Every button of the toolbar is one height: a square for an icon, as wide as its text for words.
const SWATCH = "size-6 shrink-0 rounded-sm border border-base-content/30";
const action = (label, title, sent, disabled) =>
	button(
		{
			class: label.length === 1 ? OFF : "btn btn-sm join-item",
			disabled,
			title,
			"aria-label": title,
			"on:click": send(sent),
		},
		label,
	);
// The keys of the canvas, each a reaction: Ctrl (or ⌘) ones first, so Ctrl+D isn't D.
const withMod = (key, sent) => [
	on(send(sent), { key, held: ["ctrl"], prevent: true }),
	on(send(sent), { key, held: ["meta"], prevent: true }),
];
const KEYS = [
	...withMod("z", "undo"),
	...withMod("Z", "redo"),
	...withMod("y", "redo"),
	...withMod("d", "duplicate"),
	...["Delete", "Backspace"].map((key) => on(send("remove"), { key, prevent: true })),
	on(send("raise"), { key: "PageUp", prevent: true }),
	on(send("lower"), { key: "PageDown", prevent: true }),
	on(send("finish"), { key: "Enter", prevent: true }),
	on(send("cancel"), { key: "Escape" }),
	...TOOLS.map((tool) => on(send("setTool", { tool: tool.id }), { key: tool.key })),
];
const pointerAt = { at: svgPoint() };

const drawingView = div(
	{ class: "flex flex-col gap-2 rounded-box border border-base-300 bg-base-200 p-2 select-none" },
	div(
		{ class: "flex flex-wrap items-center justify-center gap-2" },
		div(
			{ class: "join", role: "toolbar", "aria-label": "Tools" },
			TOOLS.map((tool) =>
				button(
					{
						class: among(call("toolClass", tool.id), [ON, OFF]),
						title: tool.label,
						"aria-label": tool.label,
						"on:click": send("setTool", { tool: tool.id }),
					},
					tool.icon,
				),
			),
		),
		div(
			{ class: "join", role: "group", "aria-label": "Stroke width" },
			WIDTHS.map((width) =>
				button(
					{
						class: among(call("widthClass", width), [ON, OFF]),
						title: `${width}px stroke`,
						"aria-label": `${width}px stroke`,
						"on:click": send("setWidth", { width }),
					},
					span({
						style: `display:block;width:1.2rem;background:currentColor;height:${width}px`,
					}),
				),
			),
		),
		div(
			{ class: "join", role: "group", "aria-label": "Selection" },
			action("Raise", "Raise (Page Up)", "raise", field("noSelection")),
			action("Lower", "Lower (Page Down)", "lower", field("noSelection")),
			action("Duplicate", "Duplicate (Ctrl+D)", "duplicate", field("noSelection")),
			action("Delete", "Delete (Del)", "remove", field("noSelection")),
		),
		div(
			{ class: "join" },
			action("↶", "Undo (Ctrl+Z)", "undo", field("cannotUndo")),
			action("↷", "Redo (Ctrl+Y)", "redo", field("cannotRedo")),
		),
		div(
			{ class: "join", role: "group", "aria-label": "File" },
			action("New", "New drawing", "clear", false),
			action("Save .svg", "Save as an .svg file", "exportSvg", false),
		),
	),
	// Fill, stroke and the palette: one line as wide as it needs, in the middle.
	div(
		{ class: "flex items-center justify-center gap-3 text-xs" },
		div(
			{ class: "flex items-center gap-1", title: "Fill and stroke" },
			"Fill",
			span({ class: SWATCH, style: field("fillStyle") }),
			"Stroke",
			span({ class: SWATCH, style: field("strokeStyle") }),
		),
		div(
			{ class: "flex flex-nowrap gap-1", role: "group", "aria-label": "Palette" },
			["none", ...PALETTE].map((color) =>
				button({
					class: SWATCH,
					style: swatchStyle(color),
					title: `${color}: click for fill, right click for stroke`,
					"aria-label": color,
					"on:click": send("setFill", { paint: color }),
					"on:contextmenu+prevent": send("setStroke", { paint: color }),
				}),
			),
		),
	),
	div(
		{
			class: "overflow-auto rounded border border-base-300 bg-base-300 p-2 outline-none",
			tabindex: "0",
			on: { keydown: KEYS },
		},
		svgTag(
			{
				class: "mx-auto block max-w-full shadow",
				viewBox: field("viewBox"),
				width: field("width"),
				height: field("height"),
				style: field("canvasStyle"),
				role: "img",
				"aria-label": "Drawing canvas",
				"on:pointerdown+capture": send("startAt", {
					...pointerAt,
					button: eventProperty("button"),
				}),
				"on:pointermove": send("moveTo", pointerAt),
				"on:pointerup": send("end"),
				"on:pointercancel": send("end"),
				"on:dblclick": send("finish"),
			},
			g(renderEach("shapes")),
			// The shape being drawn is under the pointer: the canvas hears the clicks, not it.
			$if(field("hasCurrent"), g({ "pointer-events": "none" }, render(abstractPath("current")))),
			$if(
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
			),
		),
	),
	div({ class: "px-1 text-xs tabular-nums opacity-70", "aria-live": "polite" }, field("status")),
);

export const drawingSpec = component({
	name: "Drawing",
	model: Schema.Struct({
		width: Schema.Int.check(Schema.isBetween({ minimum: 16, maximum: 4000 })).annotate({
			default: 640,
		}),
		height: Schema.Int.check(Schema.isBetween({ minimum: 16, maximum: 4000 })).annotate({
			default: 400,
		}),
		tool: Schema.Literals(TOOLS.map((tool) => tool.id)).annotate({ "tutuca/sync": "local" }),
		// For new shapes, and the selected one.
		fill: paint("#99d9ea").annotate({ "tutuca/sync": "local" }),
		stroke: paint("#000000").annotate({ "tutuca/sync": "local" }),
		strokeWidth: strokeWidth().annotate({ "tutuca/sync": "local" }),
		// Back to front.
		shapes: shapes(),
		// The selected shape's id, or "".
		selected: Schema.String.annotate({ "tutuca/sync": "local" }),
		// The shape being drawn.
		current: Schema.NullOr(Schema.Implements(Shape)).annotate({ "tutuca/sync": "none" }),
		// While the selection is being moved: where the pointer was last, and the shapes before.
		dragFrom: Schema.NullOr(point()).annotate({ "tutuca/sync": "none" }),
		before: Schema.NullOr(shapes()).annotate({ "tutuca/sync": "none" }),
		past: Schema.Array(shapes())
			.check(Schema.isMaxLength(MAX_HISTORY))
			.annotate({ "tutuca/sync": "none" }),
		future: Schema.Array(shapes()).annotate({ "tutuca/sync": "none" }),
		// Where the pointer is, as text, and what saving said last.
		cursor: Schema.String.annotate({ "tutuca/sync": "none" }),
		saved: Schema.String.annotate({ "tutuca/sync": "none" }),
	}),
	// What a handler looks at before it takes it (a tool there is, a width, a paint) is said
	// loosely: the handler refuses it by doing nothing. What comes with a button that may not be
	// said (startAt, pressed) isn't said at all.
	messages: {
		setTool: { tool: Schema.String },
		setWidth: { width: Schema.Union([Schema.Number, Schema.String]) },
		setFill: { paint: Schema.String },
		setStroke: { paint: Schema.String },
		startAt: null,
		moveTo: { at: Schema.NullOr(Schema.Struct({ x: Schema.Number, y: Schema.Number })) },
		end: {},
		finish: {},
		cancel: {},
		pressed: null,
		raise: {},
		lower: {},
		duplicate: {},
		remove: {},
		clear: {},
		undo: {},
		redo: {},
		exportSvg: {},
	},
	queries: {
		viewBox: Schema.String,
		selection: Schema.NullOr(Schema.Implements(Shape)),
		hasSelection: Schema.Boolean,
		noSelection: Schema.Boolean,
		selectionBox: Schema.Struct({
			x: Schema.Number,
			y: Schema.Number,
			w: Schema.Number,
			h: Schema.Number,
		}),
		selX: Schema.Number,
		selY: Schema.Number,
		selW: Schema.Number,
		selH: Schema.Number,
		toolClass: { args: [Schema.String], returns: Schema.String },
		widthClass: { args: [Schema.Number], returns: Schema.String },
		fillStyle: Schema.String,
		strokeStyle: Schema.String,
		cannotUndo: Schema.Boolean,
		cannotRedo: Schema.Boolean,
		hasCurrent: Schema.Boolean,
		canvasStyle: Schema.String,
		status: Schema.String,
		svgText: Schema.String,
	},
}).make({
	invariants: {
		uniqueIds() {
			return hasUniqueIds(this.shapes);
		},
		selectionExists() {
			return this.selected === "" || indexOf(this, this.selected) >= 0;
		},
		// Only a drawing tool draws, and only its kind of shape.
		currentMatchesTool() {
			return this.current === null || infoOf(this.current).spec === toolOf(this.tool).spec;
		},
	},
	queries: {
		get viewBox() {
			return `0 0 ${this.width} ${this.height}`;
		},
		get selection() {
			return this.shapes[indexOf(this, this.selected)] ?? null;
		},
		get hasSelection() {
			return this.selection !== null;
		},
		get noSelection() {
			return this.selection === null;
		},
		// The selection's box, with a margin so it doesn't hide thin shapes.
		get selectionBox() {
			const s = this.selection;
			if (s === null) return { x: 0, y: 0, w: 0, h: 0 };
			const m = s.width / 2 + 4;
			return { x: s.left - m, y: s.top - m, w: s.boxWidth + 2 * m, h: s.boxHeight + 2 * m };
		},
		get selX() {
			return this.selectionBox.x;
		},
		get selY() {
			return this.selectionBox.y;
		},
		get selW() {
			return this.selectionBox.w;
		},
		get selH() {
			return this.selectionBox.h;
		},
		toolClass(id) {
			return id === this.tool ? ON : OFF;
		},
		widthClass(width) {
			return width === this.strokeWidth ? ON : OFF;
		},
		get fillStyle() {
			return swatchStyle(this.fill);
		},
		get strokeStyle() {
			return swatchStyle(this.stroke);
		},
		get cannotUndo() {
			return this.past.length === 0;
		},
		get cannotRedo() {
			return this.future.length === 0;
		},
		get hasCurrent() {
			return this.current !== null;
		},
		get canvasStyle() {
			const cursor = this.tool === "select" ? "default" : "crosshair";
			return `cursor:${cursor};touch-action:none;background:#ffffff;height:auto`;
		},
		get status() {
			const s = this.selection;
			const what =
				s === null ? toolOf(this.tool).label.split(/[:(]/)[0].trim() : `${s.id} selected`;
			const count = `${this.shapes.length} ${this.shapes.length === 1 ? "shape" : "shapes"}`;
			return [what, count, this.cursor, this.saved].filter((part) => part !== "").join(" · ");
		},
		// The drawing as a standalone SVG document.
		get svgText() {
			const body = this.shapes.map((shape) => `  ${shape.svgText}\n`).join("");
			return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${this.viewBox}" width="${this.width}" height="${this.height}">\n${body}</svg>\n`;
		},
	},
	on: {
		setTool: (draft, { tool }) => {
			if (toolOf(tool) === undefined) return;
			draft.tool = tool;
			draft.current = null;
			if (tool !== "select") draft.selected = "";
		},
		setWidth: remembering((draft, { width }) => {
			const w = Number(width);
			if (!WIDTHS.includes(w)) return;
			draft.strokeWidth = w;
			restyle(draft, { width: w });
		}),
		setFill: remembering((draft, { paint }) => {
			if (!isPaint(paint)) return;
			draft.fill = paint;
			restyle(draft, { fill: paint });
		}),
		// A right click on a swatch, as Inkscape's shift click.
		setStroke: remembering((draft, { paint }) => {
			if (!isPaint(paint)) return;
			draft.stroke = paint;
			restyle(draft, { stroke: paint });
		}),

		// The pointer, in the canvas's coordinates. `at` is null where there is no point to read,
		// and a button other than the main one draws nothing.
		startAt: remembering((draft, { at, button = 0 }, context) => {
			if (at !== null && button === 0) startAt(draft, at, context);
		}),
		moveTo: remembering((draft, { at }) => {
			if (at === null) return;
			draft.cursor = `${Math.round(at.x)}, ${Math.round(at.y)}`;
			if (draft.current !== null) apply(draft.current, "dragTo", { at });
			else if (draft.dragFrom !== null) {
				const i = indexOf(draft, draft.selected);
				const dx = at.x - draft.dragFrom.x;
				const dy = at.y - draft.dragFrom.y;
				if (i >= 0) apply(draft.shapes[i], "moveBy", { dx, dy });
				draft.dragFrom = at;
			}
		}),
		// Ends a drag; a polyline goes on until finish.
		end: remembering((draft) => {
			draft.dragFrom = null;
			draft.before = null;
			if (draft.current !== null && draft.tool !== "polyline") commit(draft);
		}),
		finish: remembering((draft) => {
			if (draft.current === null) return;
			const { points } = draft.current;
			if (points !== undefined) {
				// Without the point following the pointer, and the repeats a double click adds.
				const kept = [];
				for (let i = 0; i < points.length - 2; i += 2)
					if (kept.at(-2) !== points[i] || kept.at(-1) !== points[i + 1])
						kept.push(points[i], points[i + 1]);
				draft.current.points = kept;
			}
			commit(draft);
		}),
		cancel: remembering((draft) => {
			draft.current = null;
			draft.dragFrom = null;
			draft.before = null;
			draft.selected = "";
		}),
		// A shape was pressed: the select tool picks it up, the others draw over it. Which one
		// is the step the notification came by: an item of shapes, or the one being drawn.
		pressed: remembering((draft, { at }, context, was) => {
			context.stopNotification();
			if (draft.tool !== "select") {
				startAt(draft, at, context);
				return;
			}
			const step = context.sourceStep;
			if (step?.field !== "shapes") return;
			draft.selected = was.shapes[step.index].id;
			draft.dragFrom = at;
			draft.before = was.shapes;
		}),

		raise: remembering((draft) => {
			const i = indexOf(draft, draft.selected);
			if (i < 0 || i === draft.shapes.length - 1) return;
			draft.shapes.splice(i, 2, draft.shapes[i + 1], draft.shapes[i]);
		}),
		lower: remembering((draft) => {
			const i = indexOf(draft, draft.selected);
			if (i <= 0) return;
			draft.shapes.splice(i - 1, 2, draft.shapes[i], draft.shapes[i - 1]);
		}),
		// A copy a little down and right, above the original, which becomes the selection.
		duplicate: remembering((draft, _args, context, was) => {
			const i = indexOf(was, was.selected);
			if (i < 0) return;
			const original = was.shapes[i];
			const copy = context.make(infoOf(original).spec, {
				...fieldsOf(original),
				id: `s-${context.uuid()}`,
			});
			// Toward the side with room, so a copy at the edge still shows apart.
			const nudge = (far) => (far + 10 <= COORD_MAX ? 10 : -10);
			const dx = nudge(original.left + original.boxWidth);
			const dy = nudge(original.top + original.boxHeight);
			draft.shapes.splice(i + 1, 0, apply(copy, "moveBy", { dx, dy }));
			draft.selected = copy.id;
		}),
		remove: remembering((draft) => {
			const i = indexOf(draft, draft.selected);
			if (i < 0) return;
			draft.shapes.splice(i, 1);
			draft.selected = "";
		}),
		clear: remembering((draft) => {
			draft.current = null;
			draft.selected = "";
			draft.shapes = [];
		}),
		undo: (draft) => {
			if (draft.past.length === 0) return;
			draft.future.unshift(draft.shapes);
			draft.shapes = draft.past.pop();
			deselectMissing(draft);
		},
		redo: (draft) => {
			if (draft.future.length === 0) return;
			draft.past.push(draft.shapes);
			if (draft.past.length > MAX_HISTORY) draft.past.shift();
			draft.shapes = draft.future.shift();
			deselectMissing(draft);
		},

		exportSvg: {
			run: (draft, _args, context) => {
				draft.saved = "";
				context.ask(saveFile, { name: "drawing.svg", text: draft.svgText, type: "image/svg+xml" });
			},
			emits: { ask: [saveFile] },
		},
	},
	answers: {
		saveFile: {
			ok: (draft, name) => {
				draft.saved = `saved ${name}`;
			},
			error: (draft, error) => {
				draft.saved = `not saved: ${error?.message ?? error}`;
			},
			unhandled: (draft) => {
				draft.saved = "nobody saves files here";
			},
		},
	},
	view: drawingView,
});

export const specs = [drawingSpec, ...shapeSpecs];
// The scope the drawing and its shapes are made in, and who saves a file there.
export const makeScope = (save) => {
	const scope = new ComponentScope("drawing");
	for (const spec of specs) scope.registerComponent(spec);
	if (save !== undefined) scope.registerAskHandler(saveFile, save);
	return scope;
};
export const defineDrawingViews = (target) => defineViews(target, ...specs);

// A house in the sun, as shapes.
export const makeHouse = (scope, values = {}) =>
	scope.make(drawingSpec, {
		shapes: [
			scope.make(rectSpec, {
				id: "s1",
				...{ x0: 200, y0: 200, x1: 360, y1: 330 },
				...{ stroke: "#880015", fill: "#ffaec9", width: 4 },
			}),
			scope.make(polylineSpec, {
				id: "s2",
				points: [190, 205, 280, 130, 370, 205],
				...{ stroke: "#880015", fill: "#ed1c24", width: 4 },
			}),
			scope.make(rectSpec, {
				id: "s3",
				...{ x0: 260, y0: 260, x1: 300, y1: 330 },
				...{ stroke: "#000000", fill: "#b97a57", width: 2 },
			}),
			scope.make(ellipseSpec, {
				id: "s4",
				...{ x0: 480, y0: 40, x1: 560, y1: 120 },
				...{ stroke: "#ff7f27", fill: "#fff200", width: 4 },
			}),
			scope.make(lineSpec, {
				id: "s5",
				...{ x0: 0, y0: 330, x1: 640, y1: 330 },
				...{ stroke: "#22b14c", fill: "none", width: 8 },
			}),
		],
		...values,
	});
