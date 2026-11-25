// A workbench over the math components: they sit under tabs, and the problems solved along the
// way are kept in a history to go back to.
import { AGENT_META, agentTool } from "../../src/meta/index.js";
import { $if, component, each, field, render, send, sourceKey, t, tag } from "../../src/tutuca.js";
import { setField } from "../common/card.js";
import { metaFor } from "../common/meta.js";
import { fmt, mathComponents } from "./index.js";

const { aside, button, div, h2, li, p, span, ul } = tag;

const TABS = [
	["quadratic", "Quadratic"],
	["matrix", "Matrix"],
	["formulas", "Formulas"],
];

// "x² − 3x + 2 = 0" for a, b, c.
const term = (n, x, first) => {
	if (n === 0) return "";
	const sign = n < 0 ? "−" : first ? "" : "+";
	const abs = Math.abs(n);
	const k = abs === 1 && x !== "" ? "" : fmt(abs);
	return `${first ? sign : ` ${sign} `}${k}${x}`;
};
export const quadraticLabel = (a, b, c) =>
	`${term(a, "x²", true)}${term(b, "x", false)}${term(c, "", false)} = 0`;
export const matrixLabel = (a, b, c, d) => `(${a} ${b} | ${c} ${d}), det ${fmt(a * d - b * c)}`;

const tabButton = (id, label) =>
	button(
		{
			type: "button",
			role: "tab",
			class: $if(field(`is_${id}`), "tab tab-active", "tab"),
			"on:click": send("setTab", id),
		},
		label,
	);

// The math components under tabs, with the problems saved along the way.
// The real roots of ax² + bx + c = 0, as text.
const rootsText = (a, b, c) => {
	const disc = b * b - 4 * a * c;
	if (disc < 0) return "no real roots";
	if (disc === 0) return `one root, x = ${fmt(-b / (2 * a))}`;
	const r = Math.sqrt(disc);
	return `x = ${fmt((-b - r) / (2 * a))} or x = ${fmt((-b + r) / (2 * a))}`;
};
// A 2×2 matrix's determinant and inverse, as text.
const inverseText = (a, b, c, d) => {
	const det = a * d - b * c;
	if (det === 0) return "determinant 0: no inverse";
	const e = (n) => fmt(n / det);
	return `determinant ${det}, inverse [[${e(d)}, ${e(-b)}], [${e(-c)}, ${e(a)}]]`;
};
const AGENT = {
	prompt:
		"An algebra workbench: a quadratic ax² + bx + c = 0 (a, b and c whole numbers from -20 to 20, a not 0) solved with its plot, a 2×2 matrix [[a, b], [c, d]] (whole numbers from -9 to 9) inverted, and a list of saved problems by index. Saving keeps the problem on the current tab.",
	tools: [
		agentTool("set_quadratic", "message", ["a", "b", "c"], "Solve ax² + bx + c = 0, on its tab.", {
			target: "setQuadratic",
		}),
		agentTool(
			"set_matrix",
			"message",
			["a", "b", "c", "d"],
			"Invert [[a, b], [c, d]], on its tab.",
			{
				target: "setMatrix",
			},
		),
		agentTool("open_tab", "message", ["tab"], "Show the quadratic, matrix or formulas tab.", {
			target: "setTab",
		}),
		agentTool("save_problem", "message", [], "Save the problem on the current tab.", {
			target: "saveProblem",
		}),
		agentTool("open_problem", "message", ["index"], "Open a saved problem.", {
			target: "openProblem",
		}),
		agentTool("remove_problem", "message", ["index"], "Remove a saved problem.", {
			target: "removeProblem",
		}),
	],
};

export const Workbench = component({
	name: "Workbench",
	meta: metaFor(
		"Algebra workbench",
		"➗",
		"Quadratics solved, 2×2 matrices inverted, problems kept.",
		null,
		{
			[AGENT_META]: AGENT,
		},
	),
	fields: {
		tab: t.enum(TABS.map(([id]) => id)),
		quadratic: t.component("Quadratic"),
		matrix: t.component("Matrix2"),
		gallery: t.component("FormulaGallery"),
		history: t.array(
			t.record({
				kind: t.enum(["quadratic", "matrix"]),
				label: t.string(),
				values: t.array(t.number()),
			}),
		),
	},
	queries: {
		// Each problem with its answer, and the saved ones by index, for an agent.
		get summary() {
			const q = this.quadratic;
			const m = this.matrix;
			const saved = this.history.map((h, i) => `${i}. ${h.kind} ${h.label}`).join("\n");
			return [
				`Tab: ${this.tab}.`,
				`Quadratic ${quadraticLabel(q.a, q.b, q.c)}: ${rootsText(q.a, q.b, q.c)}.`,
				`Matrix ${matrixLabel(m.a, m.b, m.c, m.d)}: ${inverseText(m.a, m.b, m.c, m.d)}.`,
				`Saved problems:\n${saved || "none"}`,
			].join("\n");
		},
		get is_quadratic() {
			return this.tab === "quadratic";
		},
		get is_matrix() {
			return this.tab === "matrix";
		},
		get is_formulas() {
			return this.tab === "formulas";
		},
		get hasHistory() {
			return this.history.length > 0;
		},
		// The problem on the current tab, as a history entry.
		get problem() {
			if (this.is_quadratic) {
				const { a, b, c } = this.quadratic;
				return { kind: "quadratic", label: quadraticLabel(a, b, c), values: [a, b, c] };
			}
			if (this.is_matrix) {
				const { a, b, c, d } = this.matrix;
				return { kind: "matrix", label: matrixLabel(a, b, c, d), values: [a, b, c, d] };
			}
			return null;
		},
		get cannotSave() {
			const { problem } = this;
			return problem === null || this.history.some((h) => h.label === problem.label);
		},
	},
	view: div(
		{ class: "flex flex-col gap-4 lg:flex-row lg:items-start" },
		div(
			{ class: "card flex-1 border border-base-300 bg-base-100 p-4 shadow-sm" },
			div(
				{ class: "mb-4 flex flex-wrap items-center justify-between gap-2" },
				div(
					{ class: "tabs tabs-box", role: "tablist" },
					...TABS.map(([id, l]) => tabButton(id, l)),
				),
				button(
					{
						type: "button",
						class: "btn btn-sm btn-primary",
						disabled: field("cannotSave"),
						"on:click": send("saveProblem"),
					},
					"Save problem",
				),
			),
			$if(field("is_quadratic"), render(field("quadratic")), ""),
			$if(field("is_matrix"), render(field("matrix")), ""),
			$if(field("is_formulas"), render(field("gallery")), ""),
		),
		aside(
			{ class: "card w-full border border-base-300 bg-base-100 p-4 shadow-sm lg:w-80" },
			h2(
				{ class: "mb-2 text-sm font-semibold uppercase tracking-wider opacity-60" },
				"Saved problems",
			),
			$if(
				field("hasHistory"),
				ul(
					{ class: "flex flex-col gap-1" },
					each(
						field("history"),
						li(
							{ class: "flex items-center gap-1" },
							button(
								{
									type: "button",
									class: "btn btn-ghost btn-sm flex-1 justify-start font-mono",
									title: "Open",
									"on:click": send("openProblem", sourceKey()),
								},
								span({ class: "badge badge-soft badge-sm" }, field("kind")),
								field("label"),
							),
							button(
								{
									type: "button",
									class: "btn btn-ghost btn-sm btn-circle text-error",
									title: "Remove",
									"aria-label": "Remove problem",
									"on:click": send("removeProblem", sourceKey()),
								},
								"×",
							),
						),
					),
				),
				p({ class: "text-sm opacity-60" }, "Save a quadratic or a matrix to come back to it."),
			),
		),
	),
	on: {
		setQuadratic: {
			args: [
				t.int({ min: -20, max: 20 }),
				t.int({ min: -20, max: 20 }),
				t.int({ min: -20, max: 20 }),
			],
			pre: (_self, [a]) => a !== 0,
			why: () => "a can't be 0: that's no quadratic",
			run(next, [a, b, c]) {
				Object.assign(next.quadratic, { a, b, c });
				next.tab = "quadratic";
			},
		},
		setMatrix: {
			args: [
				t.int({ min: -9, max: 9 }),
				t.int({ min: -9, max: 9 }),
				t.int({ min: -9, max: 9 }),
				t.int({ min: -9, max: 9 }),
			],
			run(next, [a, b, c, d]) {
				Object.assign(next.matrix, { a, b, c, d });
				next.tab = "matrix";
			},
		},
		setTab: setField("tab", t.enum(TABS.map(([id]) => id))),
		saveProblem: {
			args: [],
			run(next) {
				if (!this.cannotSave) next.history.unshift(this.problem);
			},
		},
		openProblem: {
			args: [t.index("history")],
			run(next, [i]) {
				const { kind, values } = this.history[i];
				if (kind === "quadratic") {
					const [a, b, c] = values;
					Object.assign(next.quadratic, { a, b, c });
				} else {
					const [a, b, c, d] = values;
					Object.assign(next.matrix, { a, b, c, d });
				}
				next.tab = kind;
			},
		},
		removeProblem: {
			args: [t.index("history")],
			post: (prev, next) => next.history.length === prev.history.length - 1,
			run(next, [i]) {
				next.history.splice(i, 1);
			},
		},
	},
});

export const workbenchComponents = { ...mathComponents, Workbench };
