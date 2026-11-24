// The math components (index.js) and their workbench (workbench.js) as one pure-tutuca module:
// a quadratic equation explorer, a 2×2 matrix and a gallery of classic formulas, in MathML, and
// a workbench that shows them under tabs with the problems saved along the way. One module,
// since the workbench holds the others and a module only imports another's types.

import { range } from "tutuca/data";
import {
	aside,
	button,
	circle,
	div,
	each,
	field,
	g,
	h2,
	h3,
	input,
	label,
	li,
	line,
	lookupBind,
	math,
	mfrac,
	mi,
	mn,
	mo,
	mrow,
	mspace,
	msqrt,
	msub,
	msubsup,
	msup,
	mtable,
	mtd,
	mtext,
	mtr,
	munderover,
	p,
	path,
	render,
	send,
	sourceKey,
	span,
	svg,
	targetValue,
	ul,
	when,
} from "tutuca/view";

// Numbers as MathML shows them: up to 3 decimals, a real minus sign (String(-0) is "0").
function fmt(n: number): string {
	return String(Math.round(n * 1000) / 1000).replaceAll("-", "−");
}
function abs(n: number): string {
	return fmt(Math.abs(n));
}
// A coefficient in a product: (−2) in parentheses when negative.
function factor(n: number): string {
	return n < 0 ? `(${fmt(n)})` : fmt(n);
}
// The square root, correctly rounded as Math.sqrt's (pure-js's host has no Math.sqrt): Newton's
// iterations, then one step on the exact residual (Dekker's product).
function sqrt(d: number): number {
	if (d === 0) return 0;
	const x = range(0, 60).reduce((y, _i) => (y + d / y) / 2, Math.max(d, 1));
	const s = 134217729 * x;
	const hi = s - (s - x);
	const lo = x - hi;
	const sq = x * x;
	const e = hi * hi - sq + 2 * hi * lo + lo * lo;
	return x + (d - sq - e) / (2 * x);
}

type Preset = { name: string; values: number[] };
const PRESETS: Preset[] = [
	{ name: "two roots", values: [1, -3, 2] },
	{ name: "double root", values: [1, -4, 4] },
	{ name: "complex roots", values: [1, 2, 5] },
	{ name: "upside down", values: [-0.5, 1, 4] },
];

type RootPoint = { cx: number; label: string };

export type Quadratic = {
	a: number;
	b: number;
	c: number;
	f(x: number): number;
	readonly discriminant: number;
	readonly kind: "real" | "double" | "complex";
	readonly isReal: boolean;
	readonly isDouble: boolean;
	readonly isComplex: boolean;
	readonly roots: number[];
	readonly x1: string;
	readonly x2: string;
	readonly realPart: string;
	readonly imaginaryPart: string;
	readonly kindText: string;
	readonly aShown: string;
	readonly hasB: boolean;
	readonly bSign: string;
	readonly bShown: string;
	readonly hasC: boolean;
	readonly cSign: string;
	readonly cShown: string;
	readonly negB: string;
	readonly bFactor: string;
	readonly aFactor: string;
	readonly cFactor: string;
	readonly twoA: string;
	readonly dText: string;
	readonly sqrtD: string;
	readonly aText: string;
	readonly bText: string;
	readonly cText: string;
	readonly curve: string;
	readonly rootPoints: RootPoint[];
	readonly vertexX: number;
	readonly vertexY: number;
	readonly presets: string[];
};

function section(title: string, child: unknown): unknown {
	return div(
		{ class: "flex flex-col gap-1" },
		h3({ class: "text-xs font-semibold uppercase tracking-wider opacity-60" }, title),
		child,
	);
}
function section2(title: string, child: unknown, more: unknown): unknown {
	return div(
		{ class: "flex flex-col gap-1" },
		h3({ class: "text-xs font-semibold uppercase tracking-wider opacity-60" }, title),
		child,
		more,
	);
}
function coefficientInput(name: string): unknown {
	return label(
		{ class: "flex flex-col gap-1 text-sm" },
		span(
			{ class: "flex justify-between" },
			span({ class: "font-mono" }, name),
			span({ class: "tabular-nums" }, field(`${name}Text`)),
		),
		input({
			type: "range",
			min: "-10",
			max: "10",
			step: "0.5",
			class: "range range-sm",
			"aria-label": `Coefficient ${name}`,
			value: field(name),
			"on:input": send("setCoefficient", name, targetValue()),
		}),
	);
}
function gridLines(v: string): unknown[] {
	return [line({ x1: v, y1: "-10", x2: v, y2: "10" }), line({ x1: "-10", y1: v, x2: "10", y2: v })];
}

export const Quadratic = {
	defaults: { a: 1, b: 0, c: 0 },
	// The JS checks: integral only says how tests generate them; notZero (a ≠ 0) has no
	// constraint to say it with, so it's an invariant here.
	constraints: { a: { min: -20, max: 20 }, b: { min: -20, max: 20 }, c: { min: -20, max: 20 } },
	invariants: {
		notZero() {
			return this.a !== 0;
		},
	},
	queries: {
		f(x: number): number {
			return this.a * x * x + this.b * x + this.c;
		},
		get discriminant(): number {
			return this.b * this.b - 4 * this.a * this.c;
		},
		get kind(): "real" | "double" | "complex" {
			const d = this.discriminant;
			return d > 0 ? "real" : d === 0 ? "double" : "complex";
		},
		get isReal(): boolean {
			return this.kind === "real";
		},
		get isDouble(): boolean {
			return this.kind === "double";
		},
		get isComplex(): boolean {
			return this.kind === "complex";
		},
		get roots(): number[] {
			const a = this.a;
			const b = this.b;
			const d = this.discriminant;
			if (d < 0) return [];
			const r = sqrt(d);
			return d === 0
				? [-b / (2 * a)]
				: [(-b - r) / (2 * a), (-b + r) / (2 * a)].sort((x, y) => x - y);
		},
		get x1(): string {
			return fmt(this.roots[0] ?? 0);
		},
		get x2(): string {
			return fmt(this.roots[1] ?? 0);
		},
		get realPart(): string {
			return fmt(-this.b / (2 * this.a));
		},
		get imaginaryPart(): string {
			return abs(sqrt(-this.discriminant) / (2 * this.a));
		},
		get kindText(): string {
			if (this.kind === "real")
				return "Δ > 0: two real roots, where the parabola crosses the x axis.";
			if (this.kind === "double")
				return "Δ = 0: one double root, where the parabola touches the x axis.";
			return "Δ < 0: two complex conjugate roots; the parabola never meets the x axis.";
		},
		// The equation's terms, as signs and magnitudes, leaving out what reads as nothing.
		get aShown(): string {
			return this.a === 1 ? "" : this.a === -1 ? "−" : fmt(this.a);
		},
		get hasB(): boolean {
			return this.b !== 0;
		},
		get bSign(): string {
			return this.b < 0 ? "−" : "+";
		},
		get bShown(): string {
			return Math.abs(this.b) === 1 ? "" : abs(this.b);
		},
		get hasC(): boolean {
			return this.c !== 0;
		},
		get cSign(): string {
			return this.c < 0 ? "−" : "+";
		},
		get cShown(): string {
			return abs(this.c);
		},
		get negB(): string {
			return fmt(-this.b);
		},
		get bFactor(): string {
			return factor(this.b);
		},
		get aFactor(): string {
			return factor(this.a);
		},
		get cFactor(): string {
			return factor(this.c);
		},
		get twoA(): string {
			return fmt(2 * this.a);
		},
		get dText(): string {
			return fmt(this.discriminant);
		},
		get sqrtD(): string {
			return fmt(sqrt(Math.abs(this.discriminant)));
		},
		get aText(): string {
			return fmt(this.a);
		},
		get bText(): string {
			return fmt(this.b);
		},
		get cText(): string {
			return fmt(this.c);
		},
		// The parabola over x in [-10, 10], in plot coordinates (y up, clipped).
		get curve(): string {
			return range(0, 201)
				.map((i) => {
					const x = -10 + i / 10;
					const y = Math.max(-40, Math.min(40, this.f(x)));
					return `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${(-y).toFixed(2)}`;
				})
				.join(" ");
		},
		get rootPoints(): RootPoint[] {
			return this.roots.filter((x) => Math.abs(x) <= 10).map((x) => ({ cx: x, label: fmt(x) }));
		},
		get vertexX(): number {
			return -this.b / (2 * this.a);
		},
		get vertexY(): number {
			return -Math.max(-40, Math.min(40, this.f(this.vertexX)));
		},
		get presets(): string[] {
			return PRESETS.map((pr) => pr.name);
		},
	},
	view: div(
		{ class: "flex flex-col gap-4" },
		div(
			{ class: "flex flex-wrap gap-2" },
			each(
				field("presets"),
				button(
					{
						class: "btn btn-xs",
						value: lookupBind("value"),
						"on:click": send("preset", targetValue()),
					},
					lookupBind("value"),
				),
			),
		),
		div(
			{ class: "grid gap-3 sm:grid-cols-3" },
			coefficientInput("a"),
			coefficientInput("b"),
			coefficientInput("c"),
		),
		div(
			{ class: "grid gap-4 lg:grid-cols-2" },
			div(
				{ class: "flex flex-col gap-4 text-lg" },
				section(
					"The equation",
					math(
						{ display: "block" },
						mrow(
							mrow(mn(field("aShown")), msup(mi("x"), mn("2"))),
							when(field("hasB"), mrow(mo(field("bSign")), mn(field("bShown")), mi("x")), ""),
							when(field("hasC"), mrow(mo(field("cSign")), mn(field("cShown"))), ""),
							mo("="),
							mn("0"),
						),
					),
				),
				section(
					"The quadratic formula, with these coefficients",
					math(
						{ display: "block" },
						mrow(
							mi("x"),
							mo("="),
							mfrac(
								mrow(
									mo("−"),
									mi("b"),
									mo("±"),
									msqrt(mrow(msup(mi("b"), mn("2")), mo("−"), mn("4"), mi("a"), mi("c"))),
								),
								mrow(mn("2"), mi("a")),
							),
							mo("="),
							mfrac(
								mrow(
									mn(field("negB")),
									mo("±"),
									msqrt(
										mrow(
											msup(mn(field("bFactor")), mn("2")),
											mo("−"),
											mn("4"),
											mo("·"),
											mn(field("aFactor")),
											mo("·"),
											mn(field("cFactor")),
										),
									),
								),
								mn(field("twoA")),
							),
						),
					),
				),
				section2(
					"The discriminant",
					math(
						{ display: "block" },
						mrow(
							mi("Δ"),
							mo("="),
							msup(mi("b"), mn("2")),
							mo("−"),
							mn("4"),
							mi("a"),
							mi("c"),
							mo("="),
							mn(field("dText")),
						),
					),
					p({ class: "text-sm opacity-70" }, field("kindText")),
				),
				section(
					"The roots",
					when(
						field("isReal"),
						math(
							{ display: "block" },
							mrow(
								msub(mi("x"), mn("1")),
								mo("="),
								mn(field("x1")),
								mo(","),
								mspace({ width: "1em" }),
								msub(mi("x"), mn("2")),
								mo("="),
								mn(field("x2")),
							),
						),
						when(
							field("isDouble"),
							math({ display: "block" }, mrow(mi("x"), mo("="), mn(field("x1")))),
							math(
								{ display: "block" },
								mrow(
									mi("x"),
									mo("="),
									mn(field("realPart")),
									mo("±"),
									mn(field("imaginaryPart")),
									mi("i"),
								),
							),
						),
					),
				),
			),
			svg(
				{
					viewBox: "-10.5 -10.5 21 21",
					class: "w-full max-w-md rounded border border-base-300 bg-base-100",
					role: "img",
					"aria-label": "Plot of the parabola",
				},
				g(
					{ stroke: "currentColor", "stroke-opacity": "0.15", "stroke-width": "0.05" },
					gridLines("-10"),
					gridLines("-5"),
					gridLines("5"),
					gridLines("10"),
				),
				g(
					{ stroke: "currentColor", "stroke-opacity": "0.5", "stroke-width": "0.06" },
					line({ x1: "-10", y1: "0", x2: "10", y2: "0" }),
					line({ x1: "0", y1: "-10", x2: "0", y2: "10" }),
				),
				path({
					d: field("curve"),
					fill: "none",
					stroke: "#3f48cc",
					"stroke-width": "0.15",
					"stroke-linejoin": "round",
				}),
				circle({ cx: field("vertexX"), cy: field("vertexY"), r: "0.25", fill: "#a349a4" }),
				each(field("rootPoints"), circle({ cx: field("cx"), cy: "0", r: "0.35", fill: "#ed1c24" })),
			),
		),
	),
	on: {
		setCoefficient: {
			run(next, [name, text]: ["a" | "b" | "c", string]) {
				const n = Number(text);
				if (!Number.isFinite(n) || n < -20 || n > 20) return;
				if (name === "a" && n === 0) return; // Not a quadratic any more.
				if (name === "a") next.a = n;
				else if (name === "b") next.b = n;
				else next.c = n;
			},
		},
		preset: {
			run(next, [name]: [string]) {
				const preset = PRESETS.find((pr) => pr.name === name);
				if (preset === undefined) return;
				next.a = preset.values[0] ?? 0;
				next.b = preset.values[1] ?? 0;
				next.c = preset.values[2] ?? 0;
			},
		},
	},
};

export type Matrix2 = {
	a: number;
	b: number;
	c: number;
	d: number;
	readonly det: number;
	readonly detText: string;
	readonly isInvertible: boolean;
	readonly aText: string;
	readonly bText: string;
	readonly cText: string;
	readonly dText: string;
	readonly negB: string;
	readonly negC: string;
	readonly products: string;
};

function entryInput(name: string): unknown {
	return input({
		type: "number",
		min: "-9",
		max: "9",
		class: "input input-sm text-center tabular-nums",
		"aria-label": `Entry ${name}`,
		value: field(name),
		"on:input": send("setEntry", name, targetValue()),
	});
}
function matrix(a: string, b: string, c: string, d: string): unknown {
	return mrow(
		mo("("),
		mtable(mtr(mtd(mn(field(a))), mtd(mn(field(b)))), mtr(mtd(mn(field(c))), mtd(mn(field(d))))),
		mo(")"),
	);
}

// A 2×2 matrix, its determinant and its inverse when it has one.
export const Matrix2 = {
	defaults: { a: 2, b: 1, c: 1, d: 3 },
	constraints: {
		a: { int: true, min: -9, max: 9 },
		b: { int: true, min: -9, max: 9 },
		c: { int: true, min: -9, max: 9 },
		d: { int: true, min: -9, max: 9 },
	},
	queries: {
		get det(): number {
			return this.a * this.d - this.b * this.c;
		},
		get detText(): string {
			return fmt(this.det);
		},
		get isInvertible(): boolean {
			return this.det !== 0;
		},
		get aText(): string {
			return fmt(this.a);
		},
		get bText(): string {
			return fmt(this.b);
		},
		get cText(): string {
			return fmt(this.c);
		},
		get dText(): string {
			return fmt(this.d);
		},
		get negB(): string {
			return fmt(-this.b);
		},
		get negC(): string {
			return fmt(-this.c);
		},
		get products(): string {
			return `${factor(this.a)}·${factor(this.d)} − ${factor(this.b)}·${factor(this.c)}`;
		},
	},
	view: div(
		{ class: "flex flex-col gap-4" },
		div(
			{ class: "grid w-32 grid-cols-2 gap-1" },
			entryInput("a"),
			entryInput("b"),
			entryInput("c"),
			entryInput("d"),
		),
		math({ display: "block" }, mrow(mi("A"), mo("="), matrix("aText", "bText", "cText", "dText"))),
		math(
			{ display: "block" },
			mrow(
				mo("det"),
				mi("A"),
				mo("="),
				mi("a"),
				mi("d"),
				mo("−"),
				mi("b"),
				mi("c"),
				mo("="),
				mtext(field("products")),
				mo("="),
				mn(field("detText")),
			),
		),
		when(
			field("isInvertible"),
			math(
				{ display: "block" },
				mrow(
					msup(mi("A"), mrow(mo("−"), mn("1"))),
					mo("="),
					mfrac(mn("1"), mn(field("detText"))),
					matrix("dText", "negB", "negC", "aText"),
				),
			),
			p(
				{ class: "text-sm text-error" },
				"The determinant is 0, so A has no inverse: its columns are parallel.",
			),
		),
	),
	on: {
		setEntry: {
			run(next, [name, text]: ["a" | "b" | "c" | "d", string]) {
				const n = Number(text);
				if (!(Number.isInteger(n) && n >= -9 && n <= 9)) return;
				if (name === "a") next.a = n;
				else if (name === "b") next.b = n;
				else if (name === "c") next.c = n;
				else next.d = n;
			},
		},
	},
};

function card(title: string, text: string, formula: unknown): unknown {
	return div(
		{ class: "flex flex-col gap-2 rounded-box border border-base-300 bg-base-100 p-4" },
		h3({ class: "text-sm font-semibold" }, title),
		math({ display: "block", class: "text-xl" }, formula),
		p({ class: "text-xs opacity-60" }, text),
	);
}

// Classic formulas, each with a line about it.
// biome-ignore lint/complexity/noBannedTypes: a component without fields
export type FormulaGallery = {};
export const FormulaGallery = {
	view: div(
		{ class: "grid gap-3 sm:grid-cols-2" },
		card(
			"Euler's identity",
			"Five constants, three operations.",
			mrow(msup(mi("e"), mrow(mi("i"), mi("π"))), mo("+"), mn("1"), mo("="), mn("0")),
		),
		card(
			"Pythagoras",
			"The sides of a right triangle.",
			mrow(
				msup(mi("a"), mn("2")),
				mo("+"),
				msup(mi("b"), mn("2")),
				mo("="),
				msup(mi("c"), mn("2")),
			),
		),
		card(
			"The Basel problem",
			"Euler again, in 1734.",
			mrow(
				munderover(mo("∑"), mrow(mi("n"), mo("="), mn("1")), mi("∞")),
				mfrac(mn("1"), msup(mi("n"), mn("2"))),
				mo("="),
				mfrac(msup(mi("π"), mn("2")), mn("6")),
			),
		),
		card(
			"The Gaussian integral",
			"The area under the bell curve.",
			mrow(
				msubsup(mo("∫"), mrow(mo("−"), mi("∞")), mi("∞")),
				msup(mi("e"), mrow(mo("−"), msup(mi("x"), mn("2")))),
				mi("d"),
				mi("x"),
				mo("="),
				msqrt(mi("π")),
			),
		),
		card(
			"The golden ratio",
			"A rectangle that keeps its shape when you cut a square off it.",
			mrow(
				mi("φ"),
				mo("="),
				mfrac(mrow(mn("1"), mo("+"), msqrt(mn("5"))), mn("2")),
				mo("≈"),
				mn("1.618"),
			),
		),
		card(
			"A derivative",
			"The slope of a curve at a point.",
			mrow(
				mfrac(mi("d"), mrow(mi("d"), mi("x"))),
				msup(mi("x"), mi("n")),
				mo("="),
				mi("n"),
				msup(mi("x"), mrow(mi("n"), mo("−"), mn("1"))),
			),
		),
	),
};

// "x² − 3x + 2 = 0" for a, b, c.
function term(n: number, x: string, first: boolean): string {
	if (n === 0) return "";
	const sign = n < 0 ? "−" : first ? "" : "+";
	const size = Math.abs(n);
	const k = size === 1 && x !== "" ? "" : fmt(size);
	return `${first ? sign : ` ${sign} `}${k}${x}`;
}
function quadraticLabel(a: number, b: number, c: number): string {
	return `${term(a, "x²", true)}${term(b, "x", false)}${term(c, "", false)} = 0`;
}
function matrixLabel(a: number, b: number, c: number, d: number): string {
	return `(${a} ${b} | ${c} ${d}), det ${fmt(a * d - b * c)}`;
}

export type Tab = "quadratic" | "matrix" | "formulas";
export type Problem = { kind: "quadratic" | "matrix"; label: string; values: number[] };

function tabButton(id: string, text: string): unknown {
	return button(
		{
			role: "tab",
			class: when(field(`is_${id}`), "tab tab-active", "tab"),
			"on:click": send("setTab", id),
		},
		text,
	);
}

// The math components under tabs, with the problems saved along the way.
export type Workbench = {
	tab: Tab;
	quadratic: Quadratic;
	matrix: Matrix2;
	gallery: FormulaGallery;
	history: Problem[];
	readonly is_quadratic: boolean;
	readonly is_matrix: boolean;
	readonly is_formulas: boolean;
	readonly hasHistory: boolean;
	readonly problem: Problem | null;
	readonly cannotSave: boolean;
};

export const Workbench = {
	defaults: { tab: "quadratic", history: [] },
	queries: {
		get is_quadratic(): boolean {
			return this.tab === "quadratic";
		},
		get is_matrix(): boolean {
			return this.tab === "matrix";
		},
		get is_formulas(): boolean {
			return this.tab === "formulas";
		},
		get hasHistory(): boolean {
			return this.history.length > 0;
		},
		// The problem on the current tab, as a history entry.
		get problem(): Problem | null {
			if (this.is_quadratic) {
				const q = this.quadratic;
				return { kind: "quadratic", label: quadraticLabel(q.a, q.b, q.c), values: [q.a, q.b, q.c] };
			}
			if (this.is_matrix) {
				const m = this.matrix;
				return {
					kind: "matrix",
					label: matrixLabel(m.a, m.b, m.c, m.d),
					values: [m.a, m.b, m.c, m.d],
				};
			}
			return null;
		},
		get cannotSave(): boolean {
			const problem = this.problem;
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
					tabButton("quadratic", "Quadratic"),
					tabButton("matrix", "Matrix"),
					tabButton("formulas", "Formulas"),
				),
				button(
					{
						class: "btn btn-sm btn-primary",
						disabled: field("cannotSave"),
						"on:click": send("saveProblem"),
					},
					"Save problem",
				),
			),
			when(field("is_quadratic"), render(field("quadratic")), ""),
			when(field("is_matrix"), render(field("matrix")), ""),
			when(field("is_formulas"), render(field("gallery")), ""),
		),
		aside(
			{ class: "card w-full border border-base-300 bg-base-100 p-4 shadow-sm lg:w-80" },
			h2(
				{ class: "mb-2 text-sm font-semibold uppercase tracking-wider opacity-60" },
				"Saved problems",
			),
			when(
				field("hasHistory"),
				ul(
					{ class: "flex flex-col gap-1" },
					each(
						field("history"),
						li(
							{ class: "flex items-center gap-1" },
							button(
								{
									class: "btn btn-ghost btn-sm flex-1 justify-start font-mono",
									title: "Open",
									"on:click": send("openProblem", sourceKey()),
								},
								span({ class: "badge badge-soft badge-sm" }, field("kind")),
								field("label"),
							),
							button(
								{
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
		setTab: {
			run(next, [tab]: [Tab]) {
				next.tab = tab;
			},
		},
		saveProblem: {
			run(next, []: []) {
				const problem = this.problem;
				if (problem !== null && !this.cannotSave) next.history.unshift(problem);
			},
		},
		openProblem: {
			constraints: { i: { keyOf: "history" } },
			run(next, [i]: [number], ctx) {
				const problem = this.history[i];
				if (problem === undefined) return;
				const v = problem.values;
				// The child made anew from its fields (all it has), not written into: a write into
				// another component's fields is a foreign write.
				if (problem.kind === "quadratic")
					next.quadratic = ctx.make("Quadratic", { a: v[0] ?? 0, b: v[1] ?? 0, c: v[2] ?? 0 });
				else
					next.matrix = ctx.make("Matrix2", {
						a: v[0] ?? 0,
						b: v[1] ?? 0,
						c: v[2] ?? 0,
						d: v[3] ?? 0,
					});
				next.tab = problem.kind;
			},
		},
		removeProblem: {
			constraints: { i: { keyOf: "history" } },
			post(prev, next, [i]: [number]) {
				return next.history.length === prev.history.length - 1;
			},
			run(next, [i]: [number]) {
				next.history.splice(i, 1);
			},
		},
	},
};

export const register = {
	Quadratic: "Quadratic",
	Matrix2: "Matrix2",
	FormulaGallery: "FormulaGallery",
	Workbench: "Workbench",
};
