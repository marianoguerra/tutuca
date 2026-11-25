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
import { readFileSync } from "node:fs";
import { kindHandlers } from "../../components/canvas/layout.js";
import { sampleBoard } from "../../components/kanban/stories.js";
import { sampleApp, TODAY as TODO_TODAY } from "../../components/todo/fixtures.js";
import { rowsOf } from "../../components/trail/tree.js";
import { makeApp } from "../../components/tutuca-dev/path-tree-app.js";
import { exampleOf, examples } from "../../demos/paths/examples.js";
import { STARTER, shelf } from "../../demos/workshop/shelf.js";
import { componentAsks } from "../../src/pure/index.js";
import { runStep } from "../../src/stories/stories.js";
import { Driver } from "../../src/testing/driver.js";
import { Scope } from "../../src/tutuca.js";
import {
	CORNER_FIELDS,
	EditFrame,
	POLYLINE_FIELDS,
	pointerOps,
	SHAPE_SENDS,
	ShapeHolder,
	TEXT_FIELDS,
	TEXT_SENDS,
} from "./parity-fixtures.js";
import { issuesOf, stateOf } from "./parity-helpers.js";

// JsonRoot's and SchemaRoot's drop box, with allowDrop on.
const NO_DROP =
	"the port's drop box has no on:drop (no dropFile: file handles, gap A10), so its data-eids shift";

// The rows of the paths workspace example's path tree, each a TourStep's fields.
const TOUR_ROWS = (() => {
	const workspace = examples.find((e) => e.id === "workspace");
	const scope = new Scope();
	scope.register(workspace.components);
	return rowsOf(workspace.make(scope.components)).map(({ row }) => row);
})();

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
	unit("components/todo/index.js", {
		port: ["components/todo/todo.tutuca.ts"],
		books: ["components/todo/stories.js"],
		noDefaults: {
			TodoTask:
				"JS defaults today to the day it loads, the port to a fixed day: made with one below",
		},
		cases: [
			{ name: "TodoTask on a given day", component: "TodoTask", fields: { today: TODO_TODAY } },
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
	unit("components/json/index.js", {
		port: ["components/json/index.tutuca.ts"],
		books: ["components/json/stories.js"],
		skipStories: {
			"JSON/Drop a JSON file": NO_DROP,
		},
	}),
	unit("components/data-views/index.js", {
		port: ["components/data-views/index.tutuca.ts"],
		books: ["components/data-views/stories.js"],
		skipStories: {
			"Data views/List/Views": "List isn't ported (computed notify names, a pager mixin)",
		},
		known: {
			html: [
				{
					why: "JsonView shows JSON.parse's message for text that isn't JSON; the port's parseJson says no why, so it shows 'Not JSON'",
					fix: (html) => html.replace(/>[^<>]*JSON at position[^<>]*</g, ">Not JSON<"),
				},
			],
		},
	}),
	unit("components/json-schema/index.js", {
		js: ["components/json-schema/index.js", "components/json/index.js"],
		port: ["components/json-schema/index.tutuca.ts"],
		books: ["components/json-schema/stories.js"],
		skipStories: { "JSON Schema/Drop a schema file": NO_DROP },
		known: {
			portArgs: {
				toggle: {
					why: "the port's toggle takes the click's ctrlKey, metaKey and altKey as args (JS reads ctx.event); a send with none is a plain click",
					map: (args) => (args.length === 0 ? [false, false, false] : args),
				},
			},
		},
	}),
	unit("components/math/workbench.js", {
		js: ["components/math/workbench.js", "components/math/index.js"],
		port: ["components/math/workbench.tutuca.ts"],
		books: ["components/math/stories.js", "components/math/stories.js#workbenchBook"],
		known: {
			issues: [
				{
					why: "Workbench.openProblem in JS Object.assigns into the child's draft (a foreign-write warning); the port makes the child anew with ctx.make, the same fields",
					fix: (js, port) => [js.filter((i) => !i.startsWith("foreign-write:Quadratic.")), port],
				},
			],
		},
	}),
	unit("components/music/index.js", {
		port: ["components/music/index.tutuca.ts"],
		books: ["components/music/stories.js"],
		bookOnly: { MusicEditable: "the book's frame that pushes the edit view" },
	}),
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
		],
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
		noDefaults: { Polyline: "JS can't make one with no points (see divergences)" },
		divergences: [
			{
				name: "a Polyline with odd or no points",
				why: "JS throws on make (points has no default that meets its constraints); the port makes it, with a failing invariant (gap A8: per-item and length constraints)",
				check: ({ js, port }) => {
					for (const fields of [{}, { points: [1, 2, 3] }]) {
						assert.throws(() => js.make("Polyline", fields), /Polyline\.points/);
						const driver = new Driver({ root: port.make("Polyline", fields) });
						assert.deepEqual(issuesOf(driver.problems), ["Polyline: invariant:pairs"]);
					}
				},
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
			// The tracker's book, for the stories of this part (the app itself isn't ported).
			books: ["components/thing-tracker/stories.js"],
			onlyStories: stories.map((id) => `Thing tracker/${id}`),
			// The pieces' stories take them from the sample app, which only JS makes.
			storiesFromJs: n === "rows" || n === "panels/tag-editor",
		}),
	),
	unit("components/http/index.js", {
		port: ["components/http/index.tutuca.ts"],
		books: ["components/http/stories.js"],
		onlyStories: ["HTTP/Header"],
		bookOnly: { HttpEditable: "the book's frame that pushes the edit view" },
	}),
	unit("components/llm/index.js", {
		port: ["components/llm/index.tutuca.ts"],
		books: ["components/llm/stories.js"],
		onlyStories: ["LLM/System message", "LLM/User message", "LLM/Assistant message"],
		bookOnly: { Editable: "the book's frame that pushes the edit view" },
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
					["send", "copied", [TOUR_ROWS.slice(0, 3).map((r) => r.key)]],
					["send", "hover", [TOUR_ROWS[1].key]],
					["send", "hover", [""]],
					["send", "clear"],
				],
			},
		],
		divergences: [
			{
				name: "light without its note",
				why: "JS's light(keys, kind, note = '') defaults the note; the port's run takes three args (pure-js has no optional args, gap A8), so two are an args problem and it doesn't run",
				check: ({ pair }) => {
					const p = pair("light(keys, kind)", (scope) =>
						scope.make("TourTree", { rows: [scope.make("TourStep", { key: "a" })] }),
					);
					const before = p.marks();
					for (const d of [p.js, p.port]) d.send("light", [["a"], "walk"]);
					assert.equal(p.js.state.rows[0].light, "walk");
					assert.equal(p.port.state.rows[0].light, "");
					assert.ok(issuesOf(p.port.problemsSince(before[1])).includes("args"));
				},
			},
		],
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
		skipSequences: {
			"Lang/Editor/Edit › move a statement and a node by dragging": {
				why: "dragging a node into a hole needs ctx.path/ctx.drag.path (gap A11): see divergences",
				from: 4,
			},
		},
		divergences: [
			{
				name: "dragging a node into a hole",
				why: "JS's Hole.dropNode moves the dragged node into the hole; the port has no dropNode (needs ctx.drag.path, gap A11), so nothing changes",
				check: ({ books, pair }) => {
					const story = books[0].stories.find((s) => s.id === "Lang/Editor/Edit");
					const steps = story.sequences["move a statement and a node by dragging"];
					const p = pair("Editor/Edit", (scope) => story.make(scope.components));
					for (const [i, s] of steps.slice(0, 3).entries()) p.step(`${i + 1}`, s);
					const before = stateOf(p.port);
					for (const d of [p.js, p.port]) runStep(d, steps[3]);
					assert.equal(p.js.state.program.result.value, "ada");
					assert.deepEqual(stateOf(p.port), before);
				},
			},
		],
	}),
];

// Parts of the ported units that have no port to compare yet (docs/pure-porting-report.md), each
// a todo test with why.
export const NOT_COMPARED = {
	"components/kanban/index.js renders":
		"the port renders HTML only: render targets in pure-tutuca (gap A4)",
	"components/json/index.js JsonRoot load and file drop":
		"not ported: make in pure messages (A1) and file handles (A10)",
	"components/json-schema/index.js SchemaRoot load and file drop":
		"not ported: make in pure messages (A1) and file handles (A10)",
	"components/data-views/index.js List": "not ported: computed notify names, a pager mixin (A6)",
	"components/canvas/shapes.js Arrow":
		"not ported: without exact atan2/cos/sin its head points differ by up to 1e-13",
	"components/http/index.js HttpRequest, HttpResponse, ApiResponse, ApiOperation, HttpExchange":
		"not ported: make in pure (A1), URL parsing (A9), card mixins (A6)",
	"components/llm/index.js tool, structured output and inference cards":
		"not ported: make in pure (A1), a part interface, validateJsonSchema (A9)",
	"components/thing-tracker/index.js TrackerApp":
		"not ported: file handles (A10), shared helpers taking a MakeCtx (A14), text and date helpers (A9)",
};
