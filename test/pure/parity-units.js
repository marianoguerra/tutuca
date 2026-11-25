// The pure-tutuca ports and the JavaScript modules they port (docs/pure-porting-report.md),
// one entry per unit, for parity.test.js (run by parity-helpers.js's runUnit). An entry says:
// - name: the unit (its JS module); js: the JS modules whose components it needs (jsSpecs():
//   more, by name); port: the .tutuca.ts files, the unit's own first (each one's .tutuca
//   imports load too); books: "module" or "module#export" storybook books (their stories are
//   starts, their sequences replayed);
// - asks(): ask handlers registered in both scopes (a fresh object for each); wrappers:
//   test-only JS holders registered in both (parity-fixtures.js); bookOnly: { Name: why }, a
//   book's own frame registered in the port's scope too;
// - cases: more starts, { name, component, fields } or { name, make(C) }, with ops driven first
//   (see Pair.op) and fuzz options; storiesFromJs: stories made in JS and remade in the port;
// - fuzz / storyFuzz / caseFuzz: options for the seeded fuzzing (steps, seed, events, drags,
//   skip); renders: compare every other render target too;
// - noDefaults / skipStories / skipSequences: starts left out, each { name: why } (a sequence
//   may be { why, from }: compared up to that step); onlyStories: just those;
// - known: { html, issues, portArgs }: named normalisations of a documented difference, each
//   with why; divergences: [{ name, why, check }], a difference asserted as such.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { kindHandlers } from "../../components/canvas/layout.js";
import { notebook, trackerCell } from "../../components/composition/index.js";
import { houseDrawing } from "../../components/drawing/stories.js";
import {
	apiOperation,
	httpExchange,
	httpRequest,
	httpResponse,
} from "../../components/http/index.js";
import { schemaEditor } from "../../components/json-schema/editor.js";
import { studio } from "../../components/json-schema/studio.js";
import { sampleBoard } from "../../components/kanban/stories.js";
import { followUpRequest, inferenceResponse } from "../../components/llm/index.js";
import { SAMPLE_TRANSCRIPT } from "../../components/llm/transcript.js";
import {
	NOW as TRACKER_NOW,
	sample as trackerSample,
} from "../../components/thing-tracker/fixtures.js";
import { sampleApp, TODAY as TODO_TODAY } from "../../components/todo/fixtures.js";
import { CheckingProbe } from "../../components/trail/check.js";
import { rowsOf } from "../../components/trail/tree.js";
import { explorerOf, worldOf } from "../../components/tree-spec/model.js";
import { makeApp } from "../../components/tutuca-dev/path-tree-app.js";
import { exampleOf, examples } from "../../demos/paths/examples.js";
import { STARTER, shelf } from "../../demos/workshop/shelf.js";
import { componentAsks } from "../../src/pure/index.js";
import { apply, component, Scope } from "../../src/tutuca.js";
import {
	CORNER_FIELDS,
	DrawingQueries,
	EditFrame,
	POLYLINE_FIELDS,
	ProbeTools,
	pointerOps,
	SHAPE_SENDS,
	ShapeHolder,
	TEXT_FIELDS,
	TEXT_SENDS,
} from "./parity-fixtures.js";
import { issuesOf } from "./parity-helpers.js";

// The tree spec's exported scenarios (demos/tree-spec/scenarios), each [name, json], and the
// policies a World is loaded under.
const SCENARIOS_DIR = new URL("../../demos/tree-spec/scenarios/", import.meta.url);
const TREE_SCENARIOS = readdirSync(SCENARIOS_DIR)
	.filter((f) => f.endsWith(".json") && f !== "index.json")
	.sort()
	.map((f) => [f.slice(0, -5), JSON.parse(readFileSync(new URL(f, SCENARIOS_DIR), "utf8"))]);
const TREE_POLICIES = ["by-path", "by-path-checked", "by-identity", "anchored"];
// The port's scope (portScopeOf's has own), for a start made differently on each side.
const isPortScope = (scope) => scope.own !== undefined;

// A send of dropFile, which JS reads the drop event's files for: the port takes them as an arg
// (droppedFiles()), and a send has none.
const DROP_ARGS = {
	why: "the port's dropFile takes the drop's files as an arg, droppedFiles() (JS reads ctx.event); a send has none",
	map: (args) => (args.length === 0 ? [[]] : args),
};
// JSON values a root loads: each kind, nested, and keys in order.
const JSON_LOADS = [
	null,
	true,
	-0,
	1.5e300,
	"text",
	[],
	{},
	[1, [2, [3, { a: null }]], "x"],
	{ b: 1, a: { c: [true, false] }, "": "" },
];
// Files dropped from outside the page. The page reads them (FILE_TEXTS by name; geo fails), and
// answers come later too, as a story's do.
const FILE_TEXTS = {
	"a.json": '[1, { "b": true }]',
	"X.JSON": "not json",
	"b.json": '{"z": [1, 2]}',
	"s.json": '{"type": "object", "properties": {"a": {"type": "string"}}}',
	"t.json": "[1, 2]",
};
const readFiles = () => ({
	readText: ([file]) => {
		if (!(file.name in FILE_TEXTS)) throw new Error(`can't read ${file.name}`);
		return FILE_TEXTS[file.name];
	},
});
const dropsOn = (selector) => [
	["dropFiles", selector, [{ name: "a.json", type: "application/json" }]],
	["dropFiles", selector, [{ name: "notes.txt", type: "text/plain" }]],
	[
		"dropFiles",
		selector,
		[
			{ name: "notes.txt", type: "text/plain" },
			{ name: "X.JSON", type: "" },
		],
	],
	["dropFiles", selector, [{ name: "geo", type: "application/geo+json" }]],
	["dropFiles", selector, []],
	["dropFiles", selector, [{ name: "s.json", type: "" }]],
	["dropFiles", selector, [{ name: "t.json", type: "" }]],
	["answer", "readText", "ok", ['{"z": [1, 2]}']],
	["answer", "readText", "error", [new Error("gone")]],
	["answer", "readText", "unhandled", []],
	["dropFiles", selector, [{ name: "b.json", type: "application/json" }]],
];
const DROPS = dropsOn(".json-root");

// Schemas a SchemaRoot loads: every kind, nested, paged, and what isn't a schema.
const SCHEMA_LOADS = [
	true,
	false,
	{},
	{ type: "string", title: "Name", minLength: 1, maxLength: "9", pattern: "^a", format: "email" },
	{ type: "number", minimum: 0, maximum: Number.POSITIVE_INFINITY, multipleOf: 0.5 },
	{ type: "integer", minimum: "1e999" },
	{ type: "integer", minimum: "x" },
	{ type: ["string", 1, "null"], description: "either" },
	{ enum: [1, "a", null, [true], { b: {} }] },
	{ enum: Array.from({ length: 60 }, (_, i) => i) },
	{ const: { a: [1, 2] } },
	{ const: null },
	{ $ref: "#/$defs/x" },
	{ not: { type: "null" } },
	{ allOf: [{ type: "string" }, { maxLength: 3 }], anyOf: [] },
	{ oneOf: Array.from({ length: 51 }, () => ({ type: "boolean" })) },
	{ anyOf: [true, false, {}] },
	{ type: "frob" },
	{
		required: ["a", "z"],
		properties: { a: { type: "array", items: { type: "object" } }, b: { items: false } },
		additionalProperties: { type: "boolean" },
	},
	{
		type: "object",
		properties: Object.fromEntries(Array.from({ length: 55 }, (_, i) => [`p${i}`, {}])),
	},
	{ type: "array", minItems: 2 },
	{ title: 3, description: true, type: "null" },
	[1],
	"text",
	null,
	7,
];

// The rows of the paths workspace example's path tree, each a TourStep's fields.
const TOUR_ROWS = (() => {
	const workspace = examples.find((e) => e.id === "workspace");
	const scope = new Scope();
	scope.register(workspace.components);
	return rowsOf(workspace.make(scope.components)).map(({ row }) => row);
})();

// A Probe of a trail log at the place at: an agent's (named, based at the root, another agent
// beside it, a message in its inbox), as trail.js's place makes one.
const probeFields = ({ log, nodes }, at) => {
	const keys = Object.keys(nodes);
	return {
		at,
		base: keys[0],
		name: "Ada",
		icon: "🧭",
		profile: "Explorer",
		brief: "Look around.",
		nodes,
		log,
		others: [
			{ name: "Bob", icon: "🐛", profile: "Bug fixer", base: "·", at: "·", atKey: keys[1] ?? "" },
		],
		inbox: [{ from: "Bob", text: "hello" }],
	};
};
// Its tools' messages, and their answers, on a trail log's Probe at its root.
const probeOps = ({ log, nodes }, component) => {
	const places = Object.values(nodes);
	const withQuery = places.find((node) => node.spec?.queries.length > 0);
	const withMessage = places.find((node) => node.spec?.messages.length > 0);
	return [
		["send", "pickKind", [0]],
		["send", "toggle", [0]],
		["send", "toggle", [0]],
		["send", "toggle", [1]],
		["send", "pickKind", [0]],
		["send", "pickKind", [2]],
		["send", "pickKind", [9]],
		["send", "up"],
		["send", "down", [1]],
		["send", "pickKind", [0]],
		["send", "toggle", [0]],
		["send", "down", [99]],
		["send", "up"],
		["send", "up"],
		["send", "goTo", [` ${places.at(-1).label} `]],
		["send", "goTo", ["nowhere"]],
		["send", "goTo", ["count"]],
		["send", "home"],
		["send", "tell", ["Bob", "the counters look fine"]],
		["send", "tell", ["Ada", "me"]],
		["send", "tell", ["Eve", "x"]],
		["send", "takeMail"],
		["send", "runQuery", ["nope", [], null]],
		["send", "goTo", [withQuery?.label ?? "·"]],
		["send", "runQuery", [withQuery?.spec.queries[0].name ?? "nope", [], null]],
		["send", "runQuery", ["nope", [], "base"]],
		["answer", "queryApp", "ok", [{ value: { total: 3 } }]],
		["answer", "queryApp", "ok", [{ error: "it threw" }]],
		["answer", "queryApp", "ok", [null]],
		["answer", "queryApp", "error", [new Error("down")]],
		["answer", "queryApp", "unhandled"],
		["send", "goTo", [withMessage?.label ?? "·"]],
		["send", "sendMessage", [withMessage?.spec.messages[0].name ?? "nope", [1], null]],
		["send", "sendMessage", ["nope", [], "base"]],
		["answer", "sendToApp", "ok", [{ entries: log.slice(0, 2), state: { count: 1 } }]],
		["answer", "sendToApp", "ok", [{ error: "no such message" }]],
		["answer", "sendToApp", "ok", [{}]],
		["answer", "sendToApp", "error", ["plain"]],
		["answer", "sendToApp", "unhandled"],
		...(component === "CheckingProbe"
			? [
					["send", "checkComponentAt", ["export const X = {};", null]],
					["send", "checkComponentAt", ["x", "base"]],
					["answer", "checkApp", "ok", [{ text: "It checks." }]],
					["answer", "checkApp", "ok", [{ error: "that place is gone" }]],
					["answer", "checkApp", "ok", [{}]],
					["answer", "checkApp", "error", [new Error("no pure-js")]],
					["answer", "checkApp", "unhandled"],
				]
			: []),
	];
};
// For each trail log: a Probe sent its messages and answered, then probes at every place (and
// gone, and none; an inspector's, with no name) with their agent tools' answers shown.
const probeCases = (component) =>
	TRAIL_LOGS.flatMap(([name, trailLog]) => [
		{
			name: `a ${component} on the ${name} trail log, sent its tools' messages`,
			component,
			fields: probeFields(trailLog, Object.keys(trailLog.nodes)[0]),
			ops: probeOps(trailLog, component),
			fuzz: { steps: 40 },
		},
		{
			name: `${component}s at each place of the ${name} trail log, with their tools' answers`,
			make: (C) =>
				C.ProbeTools({
					probes: [
						...[...Object.keys(trailLog.nodes), "gone", ""].map((at) =>
							C[component](probeFields(trailLog, at)),
						),
						C[component]({ ...trailLog, at: Object.keys(trailLog.nodes).at(-1) }),
					],
				}),
			fuzz: { steps: 60 },
		},
	]);

// Every component the examples use, by name (the first of a name wins).
const specsOfExamples = (list) => Object.assign({}, ...list.map((e) => e.components).reverse());

const TRAIL_LOGS = [1, 4, 12].map((n) => [
	`log-${n}`,
	JSON.parse(
		readFileSync(new URL(`./parity-fixtures/trail-log-${n}.json`, import.meta.url), "utf8"),
	),
]);

// A module with a type error (a line, a column and an underline in the report).
const SHELF_BROKEN = `export type Broken = { n: number };
export const Broken = { defaults: { n: "one" }, view: 1 };
`;

const RENDER_MAKES = {
	counter: (C) => C.Counter(),
	composed: (C) =>
		C.Cart({
			lines: [
				C.Line({ name: "Coffee beans", price: 12.5, quantity: 2 }),
				C.Line({ name: "Filters", price: 3 }),
				C.Line({ name: "Mug", price: 9.75 }),
			],
		}),
	"todo-list": (C) => C.TodoList(),
};

// Events the drawing's fuzzing adds: pointer presses, moves and releases at points (and a right
// button's press), a double click, a right click, and the keys it handles, with and without
// Ctrl, ⌘ and Shift.
const DRAWING_EVENTS = [
	["pointerdown", { clientX: 30, clientY: 45, pointerId: 1 }],
	["pointerdown", { clientX: 70.25, clientY: 12, pointerId: 1 }],
	["pointerdown", { clientX: 5, clientY: 5, button: 2, pointerId: 1 }],
	["pointermove", { clientX: 90, clientY: 130.55 }],
	["pointermove", { clientX: 64, clientY: 8 }],
	["pointerup", { clientX: 90, clientY: 130 }],
	["pointercancel", {}],
	["dblclick", { clientX: 1, clientY: 1 }],
	["contextmenu", {}],
	...["r", "E", "l", "p", "s", "x", "Delete", "Backspace", "PageUp", "PageDown", "Escape"].map(
		(key) => ["keydown", { key }],
	),
	["keydown", { key: "z", ctrlKey: true }],
	["keydown", { key: "Z", ctrlKey: true, shiftKey: true }],
	["keydown", { key: "y", metaKey: true }],
	["keydown", { key: "d", ctrlKey: true }],
	["keydown", { key: "q", metaKey: true }],
];
// The house of the drawing's stories, sun first, as data load takes.
const SUN = {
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
		{
			kind: "line",
			id: "l",
			fill: "none",
			stroke: "#000000",
			width: 8,
			x0: 1,
			y0: 2,
			x1: 3,
			y1: 4,
			points: null,
		},
		{
			kind: "polyline",
			id: "p",
			fill: "none",
			stroke: "#000000",
			width: 4,
			x0: null,
			y0: null,
			x1: null,
			y1: null,
			points: [1, 2, 30, 40, 5, 60],
		},
	],
};
const drawingSend = (name, ...args) => ["send", name, args];
// The agent's messages and loads, on the house.
const DRAWING_AGENT_OPS = [
	drawingSend("add_shape", "rect", 1, 2, 30, 40, "none", "#000000", 2),
	drawingSend("add_shape", "ellipse", 10, 10, 50, 30, "#fff200", "none", 8),
	drawingSend("add_shape", "line", 0, 0, 0, 0, "none", "#000000", 1),
	drawingSend("add_shape", "circle", 0, 0, 1, 1, "none", "#000000", 1),
	drawingSend("add_shape", "rect", 0, 0, 20000, 1, "none", "#000000", 1),
	drawingSend("add_shape", "rect", 0, 0, 1, 1, "blue", "#000000", 1),
	drawingSend("add_shape", "rect", 0, 0, 1, 1, "none", "#000000", 3),
	drawingSend("add_shape", "rect", 0, 0, 1, 1),
	drawingSend("add_polyline", [0, 0, 10, 10, 20, 0], "none", "#3f48cc", 4),
	drawingSend("add_polyline", [0, 0], "none", "#3f48cc", 4),
	drawingSend("add_polyline", [0, 0, 1], "none", "#3f48cc", 4),
	drawingSend("add_polyline", [0, 0, 1, 20000], "none", "#3f48cc", 4),
	drawingSend("move_shape", "s1", 10, -5),
	drawingSend("move_shape", "s9", 10, -5),
	drawingSend("move_shape", "s4", 1e9, -1e9),
	drawingSend("style_shape", "s2", "#ffffff", "none", 1),
	drawingSend("style_shape", "s2", "#fff", "none", 1),
	drawingSend("style_shape", "nope", "#ffffff", "none", 1),
	drawingSend("layer_shape", "s1", "front"),
	drawingSend("layer_shape", "s1", "front"),
	drawingSend("layer_shape", "s1", "back"),
	drawingSend("layer_shape", "s3", "up"),
	drawingSend("layer_shape", "s3", "down"),
	drawingSend("layer_shape", "s3", "sideways"),
	drawingSend("layer_shape", "nope", "up"),
	drawingSend("remove_shape", "s3"),
	drawingSend("remove_shape", "s3"),
	drawingSend("load", SUN),
	drawingSend("undo"),
	drawingSend("load", { ...SUN, width: 15 }),
	drawingSend("load", { ...SUN, height: 400.5 }),
	drawingSend("load", { ...SUN, shapes: [SUN.shapes[0], SUN.shapes[0]] }),
	drawingSend("load", { ...SUN, shapes: [{ ...SUN.shapes[3], points: [1, 2, 3] }] }),
	drawingSend("load", { ...SUN, shapes: [{ ...SUN.shapes[3], points: null }] }),
	drawingSend("load", { ...SUN, shapes: [{ ...SUN.shapes[1], x0: null, fill: "#abcdef" }] }),
	drawingSend("load", { ...SUN, shapes: [{ ...SUN.shapes[1], x0: 20001 }] }),
	drawingSend("load", { ...SUN, shapes: [{ ...SUN.shapes[1], stroke: "orange" }] }),
	drawingSend("load", { ...SUN, shapes: [{ ...SUN.shapes[1], kind: "star" }] }),
	drawingSend("load", { ...SUN, shapes: [] }),
	drawingSend("undo"),
	drawingSend("redo"),
	drawingSend("undo"),
];
const DRAWING_CASES = [
	{
		name: "a drawing drawn with the pointer: each tool, a polyline finished with a double click",
		make: (C) => C.Drawing({ width: 320, height: 240 }),
		ops: [
			["fire", "click", '[value="rect"]'],
			["fire", "pointerdown", "svg", { clientX: 10, clientY: 20, pointerId: 1 }],
			["fire", "pointermove", "svg", { clientX: 60.04, clientY: 90.06 }],
			["fire", "pointerup", "svg", {}],
			["fire", "click", '[value="ellipse"]'],
			["fire", "pointerdown", "rect", { clientX: 15, clientY: 25, pointerId: 1 }],
			["fire", "pointermove", "svg", { clientX: 80, clientY: 30 }],
			["fire", "pointerup", "svg", {}],
			["fire", "click", '[value="polyline"]'],
			["fire", "pointerdown", "svg", { clientX: 100, clientY: 100, pointerId: 1 }],
			["fire", "pointermove", "svg", { clientX: 120, clientY: 80 }],
			["fire", "pointerup", "svg", {}],
			["fire", "pointerdown", "svg", { clientX: 120, clientY: 80, pointerId: 1 }],
			["fire", "pointerdown", "svg", { clientX: 120, clientY: 80, pointerId: 1 }],
			["fire", "pointermove", "svg", { clientX: 140, clientY: 120 }],
			["fire", "dblclick", "svg", {}],
			["fire", "pointerdown", "svg", { clientX: 1, clientY: 1, button: 2, pointerId: 1 }],
			["fire", "pointerdown", "svg", {}],
			["fire", "click", '[value="select"]'],
			["fire", "pointerdown", "ellipse", { clientX: 30, clientY: 40, pointerId: 1 }],
			["fire", "pointermove", "ellipse", { clientX: 35, clientY: 50 }],
			["fire", "pointermove", "svg", { clientX: 45, clientY: 52 }],
			["fire", "pointerup", "svg", {}],
			["fire", "click", '[value="#ed1c24"]'],
			["fire", "contextmenu", '[value="#22b14c"]'],
			["fire", "click", '[value="8"]'],
			["fire", "keydown", '[tabindex="0"]', { key: "d", ctrlKey: true }],
			["fire", "keydown", '[tabindex="0"]', { key: "PageDown" }],
			["fire", "keydown", '[tabindex="0"]', { key: "PageUp" }],
			["fire", "keydown", '[tabindex="0"]', { key: "Delete" }],
			["fire", "keydown", '[tabindex="0"]', { key: "z", metaKey: true }],
			["fire", "keydown", '[tabindex="0"]', { key: "z", ctrlKey: true, shiftKey: true }],
			["fire", "keydown", '[tabindex="0"]', { key: "y", ctrlKey: true }],
			["fire", "keydown", '[tabindex="0"]', { key: "p" }],
			["fire", "pointerdown", "svg", { clientX: 3, clientY: 3, pointerId: 1 }],
			["fire", "keydown", '[tabindex="0"]', { key: "Enter" }],
			["fire", "pointerdown", "svg", { clientX: 3, clientY: 3, pointerId: 1 }],
			["fire", "keydown", '[tabindex="0"]', { key: "Escape" }],
			["fire", "click", "button:not([value])"],
		],
	},
	{
		name: "the house, sent each message by hand: tools, paints, drags, layers and history",
		make: (C) => houseDrawing(C),
		ops: [
			drawingSend("setTool", "nope"),
			drawingSend("setWidth", "3"),
			drawingSend("setFill", "red"),
			drawingSend("setStroke", "#zzzzzz"),
			drawingSend("startAt", 20000, 0),
			drawingSend("shapeDown", "nope", 1, 2),
			drawingSend("shapeDown", "s2", 280, 140),
			drawingSend("moveTo", 9990, 9990),
			drawingSend("moveTo", 9999, 9999),
			drawingSend("end"),
			drawingSend("duplicate"),
			drawingSend("raise"),
			drawingSend("raise"),
			drawingSend("raise"),
			drawingSend("raise"),
			drawingSend("lower"),
			drawingSend("setWidth", "1"),
			drawingSend("setFill", "none"),
			drawingSend("setStroke", "#3f48cc"),
			drawingSend("cancel"),
			drawingSend("setTool", "line"),
			drawingSend("shapeDown", "s1", 5, 5),
			drawingSend("shapeMove", 50, 60),
			drawingSend("shapeUp"),
			drawingSend("setTool", "polyline"),
			drawingSend("startAt", 1, 1),
			drawingSend("moveTo", 1, 1),
			drawingSend("startAt", 1, 1),
			drawingSend("finish"),
			drawingSend("startAt", 1, 1),
			drawingSend("startAt", 2, 1),
			drawingSend("startAt", 2, 1),
			drawingSend("finish"),
			drawingSend("finish"),
			drawingSend("undo"),
			drawingSend("undo"),
			drawingSend("redo"),
			drawingSend("clear"),
			drawingSend("clear"),
			drawingSend("undo"),
			drawingSend("exportSvg"),
			["answer", "saveFile", "ok", ["drawing.svg"]],
			["answer", "saveFile", "error", [new Error("no disk")]],
			["answer", "saveFile", "unhandled"],
		],
	},
	{
		name: "the agent's messages and loads on the house",
		make: (C) => houseDrawing(C, { selected: "s3", tool: "select" }),
		ops: DRAWING_AGENT_OPS,
	},
	{
		name: "the house's summary, content and svg, as it's sent the agent's messages",
		make: (C) => C.DrawingQueries({ drawing: houseDrawing(C) }),
		ops: DRAWING_AGENT_OPS.map(([kind, name, args]) => [kind, name, args, { to: ["drawing"] }]),
		fuzz: { steps: 80 },
	},
	{
		name: "a drawing at the coordinates' edge, duplicated and moved past it",
		make: (C) =>
			C.Drawing({
				selected: "e",
				shapes: [
					C.Ellipse({ id: "e", x0: 9995, y0: -9999, x1: 9999, y1: -9990 }),
					C.Polyline({ id: "p", points: [9998, 9998, 9999, 10000] }),
				],
			}),
		ops: [
			drawingSend("duplicate"),
			drawingSend("shapeDown", "p", 9999, 9999),
			drawingSend("duplicate"),
			drawingSend("moveTo", -10000, -10000),
			drawingSend("end"),
		],
	},
];

const unit = (name, rest) => ({ name, js: [name], ...rest });

export const UNITS = [
	// --- site/examples: each module is its own book ---
	...["counter", "async", "composed", "mistakes", "todo-list"].map((n) =>
		unit(`site/examples/${n}.js`, {
			port: [`site/examples/${n}.tutuca.ts`],
			books: [`site/examples/${n}.js`],
		}),
	),
	unit("site/examples/drag-and-drop.js", {
		port: ["site/examples/drag-and-drop.tutuca.ts"],
		books: ["site/examples/drag-and-drop.js"],
		known: {
			portArgs: {
				move: {
					why: "the port's move takes the drop's half as a third arg, dropHalf() (JS reads ctx.event); a send has no pointer, so 'before'",
					map: (args) => [...args, "before"],
				},
			},
		},
		storyFuzz: { drags: true, steps: 60 },
		cases: [
			{
				name: "all planets, moved by sends and by drags on either half",
				make: (C) => C.Planets({ items: ["Mercury", "Venus", "Earth", "Mars"] }),
				ops: [
					["send", "move", [0, 2]],
					["send", "move", [9, 1]],
					["send", "move", [0, 9]],
					["send", "move", [null, 1]],
					["pdrag", "[draggable]", 0, "[draggable]", 2, { clientY: 55 }],
					["pdrag", "[draggable]", 3, "[draggable]", 1, { clientY: 21 }],
				],
			},
		],
	}),
	// Its https import of emoji-picker-element is stubbed (parity.test.js), as the page loads it.
	unit("site/examples/web-component.js", {
		port: ["site/examples/web-component.tutuca.ts"],
		books: ["site/examples/web-component.js"],
		cases: [
			{
				name: "the picker's emoji-click events",
				component: "EmojiPicker",
				ops: [
					["fire", "click", "button"],
					["fire", "emoji-click", "emoji-picker", { detail: { unicode: "🎉" } }],
					["fire", "emoji-click", "emoji-picker", { detail: { name: "no unicode" } }],
					["fire", "emoji-click", "emoji-picker", { detail: null }],
				],
			},
		],
	}),
	// --- demos ---
	// The tour's examples, each from its make. Two ports: the workspace's Page isn't depth's.
	unit("demos/paths/examples.js", {
		js: [],
		jsSpecs: () => specsOfExamples(examples.filter((e) => e.id !== "workspace")),
		port: ["demos/paths/examples.tutuca.ts"],
		cases: examples
			.filter((e) => e.id !== "workspace")
			.map((e) => ({ name: e.id, make: e.make, fuzz: { steps: 40 } })),
	}),
	unit("demos/paths/examples.js (workspace)", {
		js: [],
		jsSpecs: () => specsOfExamples(examples.filter((e) => e.id === "workspace")),
		port: ["demos/paths/examples-workspace.tutuca.ts"],
		cases: [{ name: "workspace", make: exampleOf("workspace").make, fuzz: { steps: 60 } }],
	}),
	unit("demos/workshop/shelf.js", {
		port: ["demos/workshop/shelf.tutuca.ts"],
		// The page answers checkComponent and defineComponent: src/pure's componentAsks, as
		// demos/workshop/main.js does (with no host, so no added/reset lines).
		asks: () => componentAsks(),
		cases: [
			{
				name: "the page's shelf, checking, defining and adding",
				make: shelf,
				ops: [
					["send", "checkSource"],
					["send", "defineSource"],
					["send", "setAddName", ["Counter"]],
					["send", "addNamed"],
					["send", "add", ["Nope", null]],
					["send", "add", ["Counter", { label: "Laps", count: 3 }]],
					["send", "check", ["export const X = { view: 1 + };"]],
					["send", "define", [SHELF_BROKEN]],
					["send", "define", [STARTER.replace("Clicks", "Taps")]],
					["send", "remove", [0]],
				],
				fuzz: { steps: 40 },
			},
		],
	}),
	// Their renders on every target, after each step and op, as well as the HTML.
	...[
		[
			"counter",
			[
				["tool", "increment"],
				["tool", "decrement"],
				["tool", "decrement"],
				["tool", "reset"],
			],
		],
		[
			"composed",
			[
				["tool", "set_coffee_beans_quantity", { quantity: 5 }],
				["tool", "set_filters_quantity", { quantity: -1 }],
				["tool", "remove_mug"],
				["send", "step", [1], { to: [{ item: "lines", key: 0 }] }],
			],
		],
		[
			"todo-list",
			[
				["tool", "add_task", { title: "  Water  " }],
				["tool", "add_task", { title: "" }],
				["tool", "toggle_task", { index: 0 }],
				["tool", "remove_task", { index: 9 }],
				["tool", "remove_task", { index: 0 }],
			],
		],
	].map(([n, ops]) =>
		unit(`demos/renders/examples/${n}.js`, {
			port: [`demos/renders/examples/${n}.tutuca.ts`],
			books: [`demos/renders/examples/${n}.js`],
			renders: true,
			cases: [{ name: "the book's first story, through tool calls", make: RENDER_MAKES[n], ops }],
		}),
	),
	// --- components ---
	unit("components/pure-todo/index.js", {
		port: ["components/pure-todo/todo.tutuca.ts"],
		books: ["components/pure-todo/stories.js"],
	}),
	// The notebook's cells hold the other libraries' ports (notes, todo, kanban, the tracker's rows),
	// which the port imports.
	unit("components/composition/index.js", {
		port: ["components/composition/index.tutuca.ts"],
		books: ["components/composition/stories.js"],
		storyFuzz: { drags: true, steps: 60 },
		caseFuzz: { drags: true },
		cases: [
			{
				name: "five pickers, each picked as another kind, then collapsed with Ctrl and ⌘",
				make: (C) => notebook(C, { now: 0 }),
				ops: [
					...[1, 2, 3, 4].map(() => ["send", "add"]),
					["pfire", "click", '[data-choice="notes"]', 0],
					["pfire", "click", '[data-choice="todos"]', 0],
					["pfire", "click", '[data-choice="kanban"]', 0],
					["pfire", "click", '[data-choice="tracker"]', 0],
					["pfire", "click", "button", 0],
					["pfire", "click", '[data-choice="tracker"]', 0],
					["pfire", "click", '[data-choice="group:health/care"]', 0],
					["pfire", "click", '[data-choice="notebook"]', 0],
					["pfire", "click", '[data-choice="notes"]', 0],
					["pfire", "click", '[title^="Collapse or expand"]', 1, { ctrlKey: true }],
					["pfire", "click", '[title^="Collapse or expand"]', 2, { metaKey: true }],
					["pfire", "click", '[title^="Collapse or expand"]', 0],
					["pfire", "click", '[title="Remove this cell"]', 1],
				],
			},
			{
				name: "a cell of a notebook inside dragged into the outer one, and back",
				make: (C) => notebook(C, { kinds: ["notes", "notebook", "kanban"], now: 0 }),
				ops: [
					// The inner notebook's own cell (its picker) onto the outer's last gap: ignored.
					["pdrag", "header[draggable]", 2, '[title="Add a cell at the end"]', 0],
					// The outer's first cell onto the inner's gap: ignored too.
					["pdrag", "header[draggable]", 0, '[title="Add a cell at the end"]', 0],
					// The outer's last onto the outer's first gap: moved.
					["pdrag", "header[draggable]", 3, '[title="Add a cell here"]', 0],
					["send", "moveToEnd", ["entry-1"]],
					["send", "moveBefore", [null, "entry-1"]],
				],
			},
			{
				name: "a picker picked as a drawing, drawn in, then collapsed",
				make: (C) => notebook(C, { now: 0 }),
				ops: [
					["pfire", "click", '[data-choice="drawing"]', 0],
					["pfire", "click", '[value="rect"]', 0],
					["pfire", "pointerdown", "svg", 0, { clientX: 10, clientY: 20, pointerId: 1 }],
					["pfire", "pointermove", "svg", 0, { clientX: 70, clientY: 90 }],
					["pfire", "pointerup", "svg", 0, {}],
					["pfire", "keydown", '[tabindex="0"]', 0, { key: "z", ctrlKey: true }],
					["pfire", "keydown", '[tabindex="0"]', 0, { key: "y", ctrlKey: true }],
					["pfire", "click", '[title^="Collapse or expand"]', 1],
					["pfire", "click", '[title^="Collapse or expand"]', 1],
				],
			},
			{
				name: "a tracker cell of moods, logged, backdated and toggled",
				make: (C) => trackerCell(C, "group:mood/mood", { tz: 60 }),
				ops: [
					["send", "logThing", ["thing:mood/calm"]],
					["send", "logThing", ["thing:mood/calm"]],
					["send", "logThing", ["nothing"]],
					["send", "backdateThing", ["thing:mood/great"]],
					["send", "toggleSection", ["group:mood/mood"]],
					["send", "toggleAllSections"],
				],
			},
		],
	}),
	unit("components/notes/index.js", {
		port: ["components/notes/notes.tutuca.ts"],
		cases: [
			{
				name: "three notes, open ones shown, sent the agent's messages",
				make: (C) =>
					C.Notes({
						filter: "open",
						notes: [
							C.Note({ text: "milk", done: true }),
							C.Note({ text: "eggs" }),
							C.Note({ text: "call Ada" }),
						],
					}),
				ops: [
					["send", "set_note", [1, "bread"]],
					["send", "set_done", [0, false]],
					["send", "set_done", [9, true]],
					["send", "add_notes", [["tea", "jam"]]],
					["send", "remove_note", [2]],
					["send", "setFilter", ["all"]],
					["send", "setTitle", ["Shop"]],
				],
				fuzz: { steps: 60 },
			},
		],
		divergences: [
			{
				name: "add_notes with an empty note",
				why: "JS rejects it by the args' element type (t.string({ minLength: 1 }): arg:0); the port, whose arg types can't constrain array items (gap A8), by a pre",
				check: ({ pair }) => {
					const p = pair("add_notes([''])", (scope) => scope.make("Notes", {}));
					const before = p.marks();
					for (const d of [p.js, p.port]) d.send("add_notes", [[""]]);
					const [js, port] = [p.js, p.port].map((d, i) => issuesOf(d.problemsSince(before[i])));
					assert.ok(js.includes("arg:0") && !js.includes("pre"), `JS: ${js}`);
					assert.ok(port.includes("pre") && !port.includes("arg:0"), `port: ${port}`);
				},
			},
		],
	}),
	unit("components/kanban/index.js", {
		port: ["components/kanban/kanban.tutuca.ts"],
		books: ["components/kanban/stories.js"],
		// Drags at picked heights: dropHalf on cards, dropIndex in columns, on stubbed boxes.
		storyFuzz: { drags: true, steps: 60 },
		cases: [
			{
				name: "the week board, sent the agent's tools",
				make: sampleBoard,
				ops: [
					["send", "move_card", ["c00", 1, 0]],
					["send", "move_card", ["zz", 1, 0]],
					["send", "rename_card", ["c01", "Port touch"]],
					["send", "remove_card", ["c02"]],
					["send", "add_column", ["Blocked"]],
					["send", "add_card", [3, "Wait for review"]],
					["send", "add_card", [9, "Nowhere"]],
					[
						"send",
						"load",
						[
							{
								columns: [
									{ title: "A", cards: [{ id: "x", title: "X" }] },
									{ title: "B", cards: [{ id: "x", title: "dup" }] },
								],
							},
						],
					],
				],
			},
			{
				name: "the week board, cards dragged onto cards' halves and into columns",
				make: sampleBoard,
				ops: [
					["pdrag", '[data-dragtype="card"]', 0, '[data-dragtype="card"]', 3, { clientY: 15 }],
					["pdrag", '[data-dragtype="card"]', 1, '[data-dragtype="card"]', 0, { clientY: 0 }],
					["pdrag", '[data-dragtype="card"]', 2, ".grid > :nth-child(3)", 0, { clientY: 30 }],
					["pdrag", '[data-dragtype="card"]', 0, ".grid > :nth-child(1)", 0, { clientY: 500 }],
				],
				fuzz: { drags: true, steps: 40, seed: 11 },
			},
		],
	}),
	// The split port: index's QuickAdd and TodoApp here, task's and project's components from
	// their defaults below (each its own unit: a unit's defaults are its first file's).
	unit("components/todo/index.js", {
		port: ["components/todo/index.tutuca.ts"],
		books: ["components/todo/stories.js"],
		cases: [
			{
				name: "the sample app, sent the agent's tools",
				make: sampleApp,
				ops: [
					["send", "complete_task", ["t1"]],
					["send", "rename_task", ["t2", "Water the ferns"]],
					["send", "set_due", ["t4", "2026-10-20"]],
					["send", "set_priority", ["t6", 2]],
					["send", "set_priority", ["t6", 7]],
					["send", "set_labels", ["t5", ["shop", "new"]]],
					["send", "move_task", ["t6", "Home"]],
					["send", "move_task", ["t6", "nowhere"]],
					["send", "add_project", ["Garden"]],
					["send", "add_project", ["Work"]],
					["send", "remove_task", ["t3"]],
					["send", "reopen_task", ["t8"]],
				],
			},
		],
	}),
	unit("components/todo/task.js", {
		js: ["components/todo/index.js"],
		port: ["components/todo/task.tutuca.ts"],
		cases: [
			{ name: "TodoTask on a given day", component: "TodoTask", fields: { today: TODO_TODAY } },
		],
	}),
	unit("components/todo/project.js", {
		js: ["components/todo/index.js"],
		port: ["components/todo/project.tutuca.ts"],
	}),
	unit("components/json/index.js", {
		port: ["components/json/index.tutuca.ts"],
		books: ["components/json/stories.js"],
		asks: readFiles,
		known: { portArgs: { dropFile: DROP_ARGS } },
		cases: [
			{
				name: "a root loaded with JSON values, sent load",
				make: (C) => C.JsonRoot({ allowDrop: true }),
				ops: JSON_LOADS.map((v) => ["send", "load", [v]]),
			},
			{
				name: "files dropped on a root that allows it",
				make: (C) => C.JsonRoot({ allowDrop: true }),
				ops: DROPS,
			},
			{
				name: "files dropped on a root that doesn't",
				component: "JsonRoot",
				ops: DROPS.slice(0, 2),
			},
		],
	}),
	unit("components/data-views/index.js", {
		port: ["components/data-views/index.tutuca.ts"],
		books: ["components/data-views/stories.js"],
		skipStories: {
			"Data views/List/Views":
				"List isn't ported: its notifies are named by its name field (move_<name>), and a pure-tutuca notify's name is literal",
		},
		cases: [
			{
				name: "a table of nested lists, dates and objects, paged",
				component: "DataTable",
				fields: {
					rows: [
						{ a: [1, [2, [3, null]], "x"], d: "2026-11-25", t: "2026-11-25T10:00:00Z" },
						{ a: { k: 1 }, d: "2026-1-2", t: "2026-11-25 10:00" },
						{ a: [], d: 3.5, t: true },
						...Array.from({ length: 12 }, (_, i) => ({ a: [i, [i]], d: i })),
					],
					pageSize: 5,
				},
				ops: [
					["send", "set_page_size", ["10"]],
					["send", "set_page_size", ["x"]],
					["send", "page_last"],
				],
			},
			{
				name: "a deep JSON tree, folded",
				component: "JsonView",
				fields: { text: JSON.stringify({ a: [1, { "b/c~": [true, null, [[]]] }], e: {} }) },
				ops: [
					["send", "fold", [2]],
					["pfire", "click", "div.font-mono > div", 1, { ctrlKey: true }],
					["pfire", "click", "div.font-mono > div", 0, { metaKey: true }],
					["pfire", "click", "div.font-mono > div", 0, {}],
				],
			},
		],
		known: {
			portArgs: {
				fold: {
					why: "the port's fold takes the click's ctrlKey and metaKey as args (JS reads ctx.event); a send with none is a plain click",
					map: (args) => (args.length === 1 ? [...args, false, false] : args),
				},
			},
		},
	}),
	unit("components/json-schema/index.js", {
		js: ["components/json-schema/index.js", "components/json/index.js"],
		port: ["components/json-schema/index.tutuca.ts"],
		books: ["components/json-schema/stories.js"],
		asks: readFiles,
		cases: [
			{
				name: "a root loaded with schemas, sent load",
				make: (C) => C.SchemaRoot({ allowDrop: true }),
				ops: SCHEMA_LOADS.map((v) => ["send", "load", [v]]),
			},
			{
				name: "files dropped on a root that allows it",
				make: (C) => C.SchemaRoot({ allowDrop: true }),
				ops: dropsOn(".schema-root"),
			},
		],
		known: {
			portArgs: {
				dropFile: DROP_ARGS,
				toggle: {
					why: "the port's toggle takes the click's ctrlKey, metaKey and altKey as args (JS reads ctx.event); a send with none is a plain click",
					map: (args) => (args.length === 0 ? [false, false, false] : args),
				},
			},
		},
	}),
	unit("components/json-schema/editor.js", {
		js: [
			"components/json-schema/editor.js",
			"components/json-schema/index.js",
			"components/json/index.js",
		],
		port: ["components/json-schema/editor.tutuca.ts"],
		wrappers: { EditFrame },
		cases: [
			{
				name: "a schema's editor, sent loads and readings",
				make: (C) => schemaEditor(C, SCHEMA_LOADS.at(-8)),
				ops: [
					["send", "setReading", ["json"]],
					["send", "setOpenDeep", [false]],
					["send", "setReading", ["compact"]],
					["send", "setOpenDeep", [true]],
					...SCHEMA_LOADS.map((v) => ["send", "load", [v]]),
					["send", "load", [{ type: "object", properties: { a: { type: "string" } } }]],
				],
				fuzz: { steps: 60 },
			},
			{
				name: "a schema's editor in its edit view, its JSON edited",
				make: (C) => C.EditFrame({ content: schemaEditor(C, { type: "object", required: ["a"] }) }),
				ops: [
					["send", "setKey", ["kind"], { to: ["content", "json", { item: "entries", key: 0 }] }],
					[
						"send",
						"setValue",
						["array"],
						{ to: ["content", "json", { item: "entries", key: 0 }, "value"] },
					],
					["send", "add", [], { to: ["content", "json"] }],
					[
						"send",
						"setTo",
						["number"],
						{ to: ["content", "json", { item: "entries", key: 2 }, "value"] },
					],
					["send", "removeAt", [0], { to: ["content", "json"] }],
					["send", "removeAt", [0], { to: ["content", "json"] }],
					["send", "removeAt", [0], { to: ["content", "json"] }],
				],
				fuzz: { steps: 80 },
			},
		],
	}),
	unit("components/json-schema/studio.js", {
		js: [
			"components/json-schema/studio.js",
			"components/json-schema/index.js",
			"components/json/index.js",
		],
		port: ["components/json-schema/studio.tutuca.ts"],
		books: ["components/json-schema/stories.js#studioBook"],
		asks: () => ({ ...readFiles(), saveFile: ([name]) => name }),
		known: { portArgs: { dropFile: DROP_ARGS } },
		cases: [
			{
				name: "the studio, sent the agent's tools and pastes",
				make: (C) => studio(C, "webhook"),
				ops: [
					["send", "loadSample", ["user"]],
					["send", "setTitle", ["Ünïcode Title!! 2"]],
					["send", "downloadSchema"],
					["send", "setTitle", [""]],
					["send", "downloadSchema"],
					...JSON_LOADS.map((v) => ["send", "load", [v]]),
					[
						"send",
						"load",
						[[1, 2.5, "a", "2026-01-02", null, [], [true], { a: 1 }, { a: "x", b: 2 }]],
					],
					[
						"send",
						"load",
						[[{ a: [1] }, { a: [] }, { a: ["x@y.io", "https://x.y"] }, { b: { c: 1 } }]],
					],
					["send", "load", [[1, "x", 2, "2026-01-02T10:00:00Z", { anyOf: 1 }, [1], ["a"]]]],
					["send", "setPasteText", ["not json"]],
					["send", "pasteJson"],
					["send", "setPasteText", ['{"k": [1, {"j": null}]}']],
					["send", "pasteJson"],
					["send", "setView", ["format"], { to: ["schema"] }],
					["send", "regenerate"],
					["send", "loadSample", ["order"]],
				],
				fuzz: { steps: 80 },
			},
			{
				name: "files dropped on the studio",
				make: (C) => studio(C),
				ops: [
					...dropsOn("textarea"),
					["dropFiles", "textarea", [{ name: "s.json", type: "application/json" }]],
				],
			},
		],
	}),
	unit("components/math/workbench.js", {
		js: ["components/math/workbench.js", "components/math/index.js"],
		port: ["components/math/workbench.tutuca.ts"],
		books: ["components/math/stories.js", "components/math/stories.js#workbenchBook"],
	}),
	// The book's stories through index's port, which imports the others; each other module's
	// components from their defaults in a unit of their own.
	unit("components/music/index.js", {
		port: ["components/music/index.tutuca.ts"],
		books: ["components/music/stories.js"],
		bookOnly: { MusicEditable: "the book's frame that pushes the edit view" },
		cases: [
			{
				name: "the chord explorer sent its agent's set_chord, an inversion too many",
				component: "ChordExplorer",
				ops: [
					["send", "set_chord", ["E♭", "min7", 3]],
					["send", "set_chord", ["C", "major", 3]],
					// Not a note name: the named check says no.
					["send", "set_chord", ["H", "major", 0]],
					["send", "set_chord", [" bb ", "dim7", 1]],
				],
				fuzz: false,
			},
		],
	}),
	...["piano", "guitar", "select"].map((n) =>
		unit(`components/music/${n}.js`, {
			// select's explorer holds a piano and a guitar's neck.
			js: [n, "piano", "guitar"].map((m) => `components/music/${m}.js`),
			port: [`components/music/${n}.tutuca.ts`],
			// An agent's marks, a note name or more not one: the named check on each item.
			cases:
				n === "select"
					? []
					: [
							{
								name: "an agent's marks",
								component: n === "piano" ? "Piano" : "GuitarNeck",
								ops: [
									["send", "set_marks", [["C4", "E♭4", "g"], "pink"]],
									["send", "add_marks", [["C4", "H"], "sky"]],
									["send", "add_marks", [["B3"], "green"]],
									["send", "set_marks", [[" F#5 ", "x"], "amber"]],
									["send", "clear_marks"],
								],
								fuzz: false,
							},
						],
		}),
	),
	unit("components/canvas/layout.js", {
		port: ["components/canvas/layout.tutuca.ts"],
		// The page answers componentKinds and makeComponent: layout.js's own handlers do.
		asks: () => kindHandlers({}),
		wrappers: { EditFrame },
		cases: ["VBox", "HBox", "Grid", "Tabs"].flatMap((name) => [
			{
				name: `${name} of holes`,
				make: (C) => C[name]({ items: [C.Hole(), C.Hole(), C.Hole()] }),
			},
			{
				name: `${name} of holes, edited`,
				make: (C) =>
					C.EditFrame({
						content: C[name]({
							items: [C.Hole(), C.Hole()],
							...(name === "Tabs" ? { labels: ["one", ""], active: 1 } : {}),
						}),
					}),
				fuzz: { steps: 60 },
			},
		]),
	}),
	unit("components/canvas/shapes.js", {
		port: ["components/canvas/shapes.tutuca.ts"],
		wrappers: { ShapeHolder },
		cases: [
			...TEXT_FIELDS.map((fields, i) => ({
				name: `Text ${i} sent styles, moves and texts`,
				component: "Text",
				fields,
				ops: TEXT_SENDS,
			})),
			{
				name: "pointer events on Texts in a holder",
				make: (C) =>
					C.ShapeHolder({ shapes: [C.Text({ id: "a", text: "A" }), C.Text({ id: "b", x: 9 })] }),
				ops: [...pointerOps("text", 0), ...pointerOps("text", 1)],
			},
			...CORNER_FIELDS.map((fields, i) => ({
				name: `Arrow ${i} sent styles, drags and moves`,
				component: "Arrow",
				fields,
				ops: SHAPE_SENDS,
			})),
			{
				name: "pointer events on Arrows in a holder",
				make: (C) =>
					C.ShapeHolder({
						shapes: [
							C.Arrow({ id: "a", x1: 40, y1: 20 }),
							C.Arrow({ id: "b", x0: 90, y0: 10, x1: 3, y1: 70, width: 8 }),
						],
					}),
				ops: [...pointerOps("g", 0), ...pointerOps("line", 1)],
			},
		],
	}),
	// The drawing's stories and sequences, pointer events on the canvas and its shapes (at the
	// stubbed boxes' points), keys, the agent's messages and loads, and fuzzing with them all.
	unit("components/drawing/index.js", {
		port: ["components/drawing/index.tutuca.ts"],
		books: ["components/drawing/stories.js"],
		wrappers: { DrawingQueries },
		fuzz: { events: DRAWING_EVENTS },
		storyFuzz: { steps: 80 },
		caseFuzz: { steps: 60 },
		cases: DRAWING_CASES,
	}),
	unit("components/drawing/shapes.js", {
		port: ["components/drawing/shapes.tutuca.ts"],
		wrappers: { ShapeHolder },
		cases: [
			...["Rect", "Ellipse", "Line"].flatMap((component) =>
				CORNER_FIELDS.map((fields, i) => ({
					name: `${component} ${i} sent styles, drags and moves`,
					component,
					fields,
					ops: SHAPE_SENDS,
				})),
			),
			...POLYLINE_FIELDS.map((fields, i) => ({
				name: `Polyline ${i} sent styles, drags and moves`,
				component: "Polyline",
				fields,
				ops: SHAPE_SENDS,
			})),
			{
				name: "pointer events on shapes in a holder",
				make: (C) =>
					C.ShapeHolder({
						shapes: [
							C.Rect({ id: "r", x1: 40, y1: 20 }),
							C.Ellipse({ id: "e", x1: 30, y1: 30 }),
							C.Line({ id: "l", x1: 50, y1: 5 }),
							C.Polyline({ id: "p", points: [0, 0, 10, 10] }),
							C.Rect({ id: "r2", x0: 5, y0: 5, x1: 9, y1: 9 }),
						],
					}),
				ops: ["rect", "ellipse", "line", "polyline"].flatMap((sel) => pointerOps(sel)),
			},
		],
	}),
	...[
		["prompt", ["Prompt/Duration", "Prompt/Temperature (field view)"]],
		[
			"rows",
			[
				"Thing/Never logged",
				"Thing/Logged often",
				"Thing/With measurements",
				"Section/Header",
				"Bucket/Today",
				"Bucket/Quiet days",
			],
		],
		["emoji-picker", ["Emoji picker"]],
		["panels/measurement-wizard", ["Panel/Measurement wizard"], ["prompt"]],
		["panels/event-editor", ["Panel/Event editor"], ["prompt"]],
		["panels/tag-editor", ["Panel/Tag editor"], ["rows"]],
		["panels/thing-editor", ["Panel/Thing editor"]],
		["panels/entry-list", ["Panel/Entry list"]],
	].map(([n, stories, parts = []]) =>
		unit(`components/thing-tracker/${n}.js`, {
			js: [n, "emoji-picker", ...parts].map((p) => `components/thing-tracker/${p}.js`),
			port: [n, ...parts].map((p) => `components/thing-tracker/${p}.tutuca.ts`),
			// The tracker's book, for the stories of this part (the app's are its own unit's).
			books: ["components/thing-tracker/stories.js"],
			onlyStories: stories.map((id) => `Thing tracker/${id}`),
			// The pieces' stories take them from the sample app, made in JS.
			storiesFromJs: n === "rows" || n === "panels/tag-editor",
		}),
	),
	// The app, with every part: its stories make it with index.js's trackerApp, given the
	// port's components (trackerApp derives the sections and buckets with index.js's refresh).
	unit("components/thing-tracker/index.js", {
		port: ["components/thing-tracker/index.tutuca.ts"],
		books: ["components/thing-tracker/stories.js"],
		onlyStories: [
			"Empty",
			"Track",
			"Insights by day",
			"Insights by week",
			"Insights by month, filtered",
			"Manage things",
			"Manage tags",
			"Manage units",
			"Manage bundles",
			"Manage data",
			"Sync time",
			"DOM events",
		].map((id) => `Thing tracker/App/${id}`),
		storyFuzz: { steps: 60 },
		cases: [
			{
				name: "the sample app, sent what its panels, asks and agent send",
				make: (C) => trackerSample(C),
				ops: [
					["send", "setNow", [TRACKER_NOW + 3600000]],
					["send", "reorder"],
					["send", "commitLog", ["thing:habits/run", [{ measurementId: "distance", value: 3000 }]]],
					["send", "logThing", ["thing:hydration/coffee"]],
					["answer", "wait", "ok", [2]],
					["answer", "wait", "ok", [99]],
					["send", "editToast"],
					["send", "closePanel"],
					["send", "backdateThing", ["thing:habits/run"]],
					["send", "closePanel"],
					["send", "exportAll"],
					["answer", "saveFile", "ok", ["backup"]],
					["send", "shareTag", [], { from: { item: "groups", key: 0 } }],
					["answer", "saveFile", "ok", ["share"]],
					["answer", "saveFile", "error", [new Error("disk full")]],
					["answer", "saveFile", "unhandled", []],
					["send", "setInterval", ["30"]],
					["send", "setInterval", ["5"]],
					["send", "backupLater"],
					["send", "setGranularity", ["week"]],
					["send", "setGranularity", ["year"]],
					["send", "setGroupFilter", [0]],
					["send", "openAllEntries"],
					["send", "moreEntries"],
					["send", "deleteEntry", ["event-1"]],
					["send", "openChip", ["thing:hydration/water", 0, TRACKER_NOW * 2, "All time"]],
					["send", "editEntry", ["event-3"]],
					["answer", "now", "ok", [TRACKER_NOW + 2 * 86400000]],
					["answer", "now", "ok", [-5]],
					["send", "addBundle", ["mood"]],
					["send", "confirmImport"],
					["send", "addBundle", ["mood"]],
					["send", "setOverwrite", [true]],
					["send", "confirmImport"],
					[
						"answer",
						"readText",
						"ok",
						[
							JSON.stringify({
								format: "thing-tracker/group-pack",
								version: 1,
								bundle: { title: "Mine" },
								groups: [
									{ id: "g:new", title: "New", thingIds: ["t:new", "t:missing", 7] },
									{ id: "group:habits/food", title: "Food", thingIds: ["t:new"] },
								],
								things: [
									{ id: "t:new", emoji: "", title: "N".repeat(130), archived: 1 },
									{ id: "thing:habits/run", title: "Jog", updatedAt: 5 },
								],
							}),
						],
					],
					["send", "setOverwrite", [true]],
					["send", "confirmImport"],
					["answer", "readText", "ok", ["not json"]],
					["answer", "readText", "ok", ['{"format": "thing-tracker/backup", "version": 3}']],
					["answer", "readText", "ok", ['{"format": "thing-tracker/backup", "groups": []}']],
					["answer", "readText", "error", [new Error("gone")]],
					[
						"send",
						"setImportText",
						[
							JSON.stringify({
								format: "thing-tracker/backup",
								version: 1,
								things: [
									{
										id: "t:a",
										emoji: "🅰",
										title: "A",
										measurements: [{ measurementId: "volume" }, { measurementId: "nope" }],
									},
								],
								groups: [],
								events: [
									{
										id: "e:1",
										thingId: "t:a",
										actualAt: TRACKER_NOW - 1000.5,
										measurements: [
											{ measurementId: "volume", value: 250 },
											{ measurementId: "volume", value: -1 },
										],
									},
									{ id: "e:2", thingId: "t:gone", actualAt: TRACKER_NOW },
								],
							}),
						],
					],
					["send", "previewImport"],
					["send", "cancelImport"],
					["send", "setImportMode", ["replace"]],
					["send", "previewImport"],
					["send", "confirmImport"],
				],
				fuzz: { steps: 60, seed: 3 },
			},
		],
	}),
	unit("components/http/index.js", {
		port: ["components/http/index.tutuca.ts"],
		books: ["components/http/stories.js"],
		bookOnly: { HttpEditable: "the book's frame that pushes the edit view" },

		cases: [
			{
				name: "a request, sent the agent's messages and loads",
				make: (C) => httpRequest(C),
				ops: [
					["send", "set_header", ["accept", "text/html"]],
					["send", "set_header", ["X-New", "1"]],
					["send", "set_header", ["", "empty name"]],
					["send", "remove_header", ["x-new"]],
					["send", "remove_header", ["Nope"]],
					["send", "set_body", ["text", { a: 1 }]],
					["send", "set_body", ["json", null]],
					["send", "set_body", ["json", [1, { b: true }]]],
					["send", "setBodyKind", [1]],
					["send", "setBodyKind", [5]],
					["send", "setBodyText", ["not json"]],
					["send", "setBodyKind", [2]],
					["send", "setBodyKind", [0]],
					["send", "toggleSection", ["headers"]],
					["send", "toggleSection", ["wire"]],
					["send", "toggleSection", ["nope"]],
					["send", "setSectionsOpen", [false]],
					["send", "setSectionsOpen", [true]],
					["send", "addHeader"],
					["send", "removeHeader", [0]],
					["send", "removeHeader", [99]],
					["send", "setMethod", ["PUT"]],
					["send", "setMethod", ["NOPE"]],
					["send", "setUrl", ["not a url"]],
					["send", "load", [{ method: "POST", url: "https://x.example/a?b=1", body: "hi" }]],
					[
						"send",
						"load",
						[{ method: "GET", url: "https://x.example/", headers: [["A", "b"]], body: { c: [1] } }],
					],
					["send", "load", [{ method: "GET", url: "/", body: "{}", bodyType: "json" }]],
					["send", "load", [{ url: 3 }]],
				],
			},
			{
				name: "a response, sent the agent's messages and loads",
				make: (C) => httpResponse(C),
				ops: [
					["send", "set_header", ["accept", "text/html"]],
					["send", "set_header", ["X-New", "1"]],
					["send", "set_header", ["", "empty name"]],
					["send", "remove_header", ["x-new"]],
					["send", "remove_header", ["Nope"]],
					["send", "set_body", ["text", { a: 1 }]],
					["send", "set_body", ["json", null]],
					["send", "set_body", ["json", [1, { b: true }]]],
					["send", "setBodyKind", [1]],
					["send", "setBodyKind", [5]],
					["send", "setBodyText", ["not json"]],
					["send", "setBodyKind", [2]],
					["send", "setBodyKind", [0]],
					["send", "toggleSection", ["headers"]],
					["send", "toggleSection", ["wire"]],
					["send", "toggleSection", ["nope"]],
					["send", "setSectionsOpen", [false]],
					["send", "setSectionsOpen", [true]],
					["send", "addHeader"],
					["send", "removeHeader", [0]],
					["send", "removeHeader", [99]],
					["send", "set_status", [404]],
					["send", "set_status", [99]],
					["send", "setStatus", ["301"]],
					["send", "setStatus", ["abc"]],
					["send", "setStatus", ["700"]],
					["send", "load", [{ status: 204, headers: [["Cache-Control", "no-cache, public"]] }]],
					["send", "load", [{ status: 304, headers: [["Cache-Control", "no-store"]], body: 1 }]],
					["send", "load", [{ status: 200, bodyType: "text", body: "x" }]],
					["send", "load", [{ status: "x" }]],
				],
			},
			{
				name: "an operation, sent the agent's messages and loads",
				make: (C) => apiOperation(C),
				ops: [
					["send", "set_parameters", [[{ name: "q", in: "query", required: true }]]],
					["send", "set_request_body", [{ type: "object" }, true]],
					["send", "set_request_body", [3, false]],
					["send", "set_request_body", [null, false]],
					["send", "set_response", ["200", "Fine.", null]],
					["send", "set_response", ["5XX", "Broke.", { type: "string" }]],
					["send", "set_response", ["", "nope", null]],
					["send", "set_response", ["201", "bad", "x"]],
					["send", "remove_response", ["404"]],
					["send", "remove_response", ["999"]],
					["send", "toggleBody"],
					["send", "setBodyRequired", [true]],
					["send", "addResponse"],
					["send", "removeResponse", [0]],
					["send", "setSectionsOpen", [false]],
					["send", "setSectionsOpen", [true]],
					["send", "toggleSection", ["openapi"]],
					[
						"send",
						"load",
						[
							{
								openapi: "3.1.0",
								paths: {
									"/a/{id}": {
										summary: "not an op",
										post: {
											operationId: "postA",
											requestBody: {
												required: true,
												content: { "application/json": { schema: { type: "integer" } } },
											},
											responses: {
												default: { description: "Any." },
												204: { description: "None." },
											},
										},
									},
								},
							},
						],
					],
					["send", "load", [{ openapi: "3.1.0", paths: { "/x": { trace: {} } } }]],
					["send", "load", [{ method: "DELETE", path: "/b" }]],
					["send", "load", [{ method: "NOPE" }]],
				],
			},
			{
				name: "an exchange, its parts replaced and loaded",
				make: (C) => httpExchange(C),
				ops: [
					["send", "toggleOperation"],
					["send", "toggleOperation"],
					["send", "set_operation", [{ method: "GET", path: "/v1/tasks/{taskId}" }]],
					[
						"send",
						"set_operation",
						[{ method: "POST", path: "/tasks", responses: { "2XX": { description: "ok" } } }],
					],
					["send", "set_operation", [null]],
					[
						"send",
						"set_request",
						[
							{
								method: "PUT",
								url: "https://api.example.com/v1/tasks/7",
								headers: [["Origin", "https://evil.example"]],
								body: "x",
								bodyType: "text",
							},
						],
					],
					["send", "set_request", [{ url: 1 }]],
					[
						"send",
						"set_response",
						[{ status: 404, headers: [["Access-Control-Allow-Origin", "*"]] }],
					],
					[
						"send",
						"set_operation",
						[
							{
								method: "PUT",
								path: "/tasks/{taskId}",
								parameters: [
									{ name: "taskId", in: "path", schema: { type: "integer", maximum: 5 } },
									{ name: "X-Key", in: "header", required: true },
								],
							},
						],
					],
					["send", "setSectionsOpen", [false]],
					["send", "toggleSection", ["checks"]],
					[
						"send",
						"load",
						[
							{
								request: { method: "GET", url: "nope" },
								response: {
									status: 500,
									body: "{}",
									bodyType: "text",
									headers: [["Content-Type", "application/json"]],
								},
							},
						],
					],
					["send", "load", [{ request: {} }]],
				],
			},
		],
	}),
	unit("components/llm/index.js", {
		port: ["components/llm/index.tutuca.ts"],
		books: ["components/llm/stories.js"],
		skipStories: {
			"LLM/Transcript": "transcript.js's, compared in its own unit",
			"LLM/Transcript/Empty": "transcript.js's, compared in its own unit",
		},
		noDefaults: {
			ToolDefinition:
				"made from its defaults, its JsonSchemaEditor's source is \"\": JS's render throws (toSchema JSON.parses it), the port's reads it as no schema",
			StructuredOutput:
				"made from its defaults, its JsonSchemaEditor's source is \"\": JS's render throws (toSchema JSON.parses it), the port's reads it as no schema",
		},
		bookOnly: { Editable: "the book's frame that pushes the edit view" },
		cases: [
			{
				name: "the follow-up request, sent the agent's messages",
				make: (C) => followUpRequest(C),
				ops: [
					["send", "set_system", [null]],
					["send", "set_system", ["Be brief."]],
					["send", "add_message", ["assistant", "Checking."]],
					["send", "add_message", ["robot", "no"]],
					["send", "add_tool_call", ["c2", "get_time", null]],
					["send", "add_tool_call", ["", "x", {}]],
					["send", "add_tool_result", ["c2", "noon", false]],
					["send", "add_tool_result", ["c9", { a: [1] }, true]],
					["send", "set_tool", ["get_time", "The time.", { type: "object" }]],
					["send", "set_tool", ["get_weather", "Replaced.", { type: "object", properties: {} }]],
					["send", "set_tool", ["bad", "", "nope"]],
					["send", "remove_tool", ["get_time"]],
					["send", "remove_tool", ["nope"]],
					["send", "set_output_schema", [{ type: "string" }]],
					["send", "set_output_schema", [7]],
					["send", "set_output_schema", [null]],
					["send", "set_options", [0.5, 200]],
					["send", "set_options", [3, 0]],
					["send", "setTemperature", ["1.5"]],
					["send", "setTemperature", ["2.5"]],
					["send", "setMaxTokens", ["0"]],
					["send", "addMessage", ["toolCall"]],
					["send", "addMessage", ["toolResult"]],
					["send", "addMessage", ["user"]],
					["send", "removeMessage", [0]],
					["send", "addTool"],
					["send", "removeTool", [0]],
					["send", "toggleSystem"],
					["send", "toggleSchema"],
					["send", "setSectionsOpen", [false]],
					["send", "toggleSection", ["tools"]],
					["send", "setSectionsOpen", [true]],
				],
			},
			{
				name: "the first response, edited",
				make: (C) => inferenceResponse(C),
				ops: [
					["send", "setStopReason", ["aborted"]],
					["send", "setErrorMessage", ["Stopped."]],
					["send", "setCacheRead", ["100"]],
					["send", "setCacheWrite", ["-1"]],
					["send", "setInput", ["1.5"]],
					["send", "setSectionsOpen", [false]],
					["send", "toggleSection", ["usage"]],
				],
			},
		],
	}),
	unit("components/llm/transcript.js", {
		port: ["components/llm/transcript.tutuca.ts"],
		books: ["components/llm/stories.js"],
		onlyStories: ["LLM/Transcript", "LLM/Transcript/Empty"],
		cases: [
			{
				name: "the sample, appended to, loaded and cleared",
				component: "Transcript",
				ops: [
					["send", "append", [SAMPLE_TRANSCRIPT]],
					[
						"send",
						"append",
						[
							[
								{
									role: "toolResult",
									toolCallId: "nope",
									toolName: "x",
									content: "lost",
									isError: true,
								},
								{ role: "assistant", content: [], stopReason: "aborted" },
								{
									role: "assistant",
									content: [{ type: "toolCall", name: "solo" }],
									stopReason: "error",
									errorMessage: "boom",
								},
								{ role: "toolResult", toolName: "y", content: [{ type: "text", text: "[1,2]" }] },
							],
						],
					],
					["fire", "click", '[data-status="running"] [title="Show the call"]'],
					["send", "load", [SAMPLE_TRANSCRIPT.slice(0, 2)]],
					["send", "clear"],
				],
				fuzz: { steps: 60 },
			},
		],
	}),
	unit("components/tutuca-dev/path-tree-app.js", {
		port: ["components/tutuca-dev/path-tree-app.tutuca.ts"],
		cases: [{ name: "makeApp", make: (C) => makeApp(C), fuzz: { steps: 60 } }],
	}),
	unit("components/markdown/index.js", {
		port: ["components/markdown/index.tutuca.ts"],
		books: ["components/markdown/stories.js"],
		skipStories: { "Markdown/On a canvas": "the canvas (Item) isn't ported" },
	}),
	unit("components/tree-spec/index.js", {
		port: ["components/tree-spec/index.tutuca.ts"],
		books: ["components/tree-spec/stories.js"],
		// model.js (the page's) makes the JS side from the exported scenarios; the port's own load
		// messages (model.tutuca.ts) make the port's from the same JSON.
		cases: [
			...TREE_SCENARIOS.map(([name, json]) => ({
				name: `scenario ${name}, loaded`,
				make: (C, scope) =>
					isPortScope(scope)
						? apply(C.Explorer({ states: [C.World()] }), "load", json)
						: explorerOf(C, json),
				fuzz: { steps: 40 },
			})),
			...TREE_SCENARIOS.flatMap(([name, json]) =>
				TREE_POLICIES.flatMap((policy) =>
					json.states.map((state, i) => ({
						name: `scenario ${name}, state ${i}, ${policy}`,
						make: (C, scope) =>
							isPortScope(scope)
								? apply(C.World(), "load", state, policy, json.gran)
								: worldOf(C, state, policy, json.gran),
						fuzz: false,
					})),
				),
			),
		],
	}),
	unit("components/trail/tree.js", {
		port: ["components/trail/tree.tutuca.ts"],
		cases: [
			{
				name: "the rows of the workspace example's tree, lit, copied and hovered",
				make: (C) => C.TourTree({ rows: TOUR_ROWS.map((row) => C.TourStep(row)) }),
				ops: [
					["send", "light", [TOUR_ROWS.slice(1, 4).map((r) => r.key), "walk", "inc() handled"]],
					["send", "light", [[TOUR_ROWS[2].key], "target", ""]],
					// The note left out: it defaults to "".
					["send", "light", [[TOUR_ROWS[3].key], "hop"]],
					["send", "copied", [TOUR_ROWS.slice(0, 3).map((r) => r.key)]],
					["send", "hover", [TOUR_ROWS[1].key]],
					["send", "hover", [""]],
					["send", "clear"],
				],
			},
		],
	}),
	unit("components/trail/trail.js", {
		port: ["components/trail/trail.tutuca.ts"],
		wrappers: { ProbeTools },
		cases: probeCases("Probe"),
	}),
	// check.js's CheckingProbe is registered as "Probe" in JS (in Probe's place); the port's is
	// CheckingProbe, beside the Probe it extends. JS's is registered here under that name too, its
	// definition remade with it, so both scopes make (and snapshot) a CheckingProbe.
	unit("components/trail/check.js", {
		js: [],
		jsSpecs: () => ({
			CheckingProbe: component({ ...CheckingProbe.definition, name: "CheckingProbe" }),
		}),
		port: ["components/trail/trail.tutuca.ts"],
		wrappers: { ProbeTools },
		cases: probeCases("CheckingProbe"),
	}),
	unit("components/trail/traces.js", {
		port: ["components/trail/traces.tutuca.ts"],
		// Trail logs recorded from demos/paths' examples, clicking through each.
		cases: TRAIL_LOGS.map(([name, { log, nodes }]) => ({
			name: `the ${name} trail log`,
			component: "Traces",
			fields: { log, nodes },
			fuzz: { steps: 60 },
		})),
	}),
	unit("components/lang/index.js", {
		port: ["components/lang/index.tutuca.ts"],
		books: ["components/lang/stories.js"],
		// Nodes dragged into holes (and statements onto statements), on stubbed boxes.
		storyFuzz: { drags: true, steps: 60 },
		cases: [
			{
				name: "an edited program, nodes dragged into holes, moved and copied",
				make: (C) =>
					C.Editor({
						mode: "edit",
						program: C.Program({
							statements: [
								C.Assign({ name: "a", value: C.Num({ value: 2, text: "2" }) }),
								C.Assign({ name: "b", value: C.Arith({ left: C.Var({ name: "a" }) }) }),
							],
							result: C.If({ cond: C.Bool({ value: true }), ifTrue: C.Var({ name: "b" }) }),
						}),
					}),
				ops: [
					// Arith into the hole inside it: refused.
					["pdrag", '[data-dragtype="node"]', 2, "span.inline-block", 0, {}],
					// The Num into Arith's right hole: moved, a hole left behind.
					["pdrag", '[data-dragtype="node"]', 0, "span.inline-block", 0, {}],
					// The Var a into the if's else hole, copied with Ctrl.
					["pdrag", '[data-dragtype="node"]', 0, "span.inline-block", 1, { ctrlKey: true }],
					// Arith into the hole the Num left.
					["pdrag", '[data-dragtype="node"]', 2, "span.inline-block", 0, {}],
				],
				fuzz: { drags: true, steps: 60, seed: 5 },
			},
		],
	}),
];

// Parts of the ported units that have no port to compare yet (docs/pure-porting-report.md), each
// a todo test with why.
export const NOT_COMPARED = {
	"components/kanban/index.js renders":
		"the port renders HTML only: render targets in pure-tutuca (gap A4)",
	"components/json/index.js renders":
		"the port renders HTML only: render targets in pure-tutuca (gap A4)",
	"components/data-views/index.js List":
		"not ported: its notifies are named by its name field (move_<name>, remove_<name>_at, add_<name>), and a pure-tutuca notify's name is literal",
};
