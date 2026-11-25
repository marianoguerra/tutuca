// components/music/guitar.js as a pure-tutuca module: a guitar's neck that marks frets.

import { range } from "tutuca/data";
import {
	circle,
	div,
	each,
	field,
	g,
	line,
	p,
	send,
	sourceKey,
	svg,
	text,
	title,
	when,
} from "tutuca/view";
import { labeled, numberInput, typedNumber } from "../common/card.tutuca.ts";
import { isNoteName, midiName, sharpName } from "./theory.tutuca.ts";
import type { Marks, PaintName } from "./ui.tutuca.ts";
import {
	addedMarks,
	agentMarks,
	between,
	COLOR_NOTE,
	currentMarks,
	NO_PARAMS,
	NOTE,
	PALETTE,
	PALETTE_CLASSES,
	palette,
	swatchesOf,
} from "./ui.tutuca.ts";

// The guitar's neck (guitar.js), in standard tuning: the high E on top, the low E at the bottom.

const TUNING = [64, 59, 55, 50, 45, 40];
const STRING_NAMES = ["e", "B", "G", "D", "A", "E"];
const INLAYS = [3, 5, 7, 9, 15, 17, 19, 21];
const LEFT = 22;
const COL = 40;
const TOP = 14;
const GAP = 22;
const BOTTOM = TOP + 5 * GAP;
const HEIGHT = BOTTOM + 26;
type Column = { fret: number; x: number; mid: number };
type GuitarString = {
	y: number;
	x1: number;
	x2: number;
	name: string;
	labelY: number;
	thickness: string;
};
type Wire = { x: number; thickness: number };
type Dot = { x: number; y: number };
type FretNumber = { x: number; text: string };
type Position = {
	string: number;
	fret: number;
	key: string;
	midi: number;
	x: number;
	y: number;
	r: number;
	fill: string;
	stroke: string;
	label: string;
	title: string;
};
type Neck = {
	width: number;
	strings: GuitarString[];
	wires: Wire[];
	inlays: Dot[];
	numbers: FretNumber[];
	positions: Position[];
};
function stringName(s: number): string {
	return STRING_NAMES[s] ?? "undefined";
}
function neckOf(
	startFret: number,
	frets: number,
	marked: Readonly<number[]>,
	labels: Readonly<string[]>,
	colors: Readonly<string[]>,
): Neck {
	const width = LEFT + frets * COL;
	const columns: Column[] = range(0, frets).map((c) => ({
		fret: startFret + c,
		x: LEFT + c * COL,
		mid: LEFT + c * COL + COL / 2,
	}));
	const strings = TUNING.map((_open, s) => ({
		y: TOP + s * GAP,
		x1: LEFT,
		x2: width,
		name: stringName(s),
		labelY: TOP + s * GAP + 4,
		thickness: (0.8 + s * 0.35).toFixed(2),
	}));
	const wires: Wire[] = [];
	if (startFret !== 0) wires.push({ x: LEFT, thickness: 1 });
	for (const col of columns) wires.push({ x: col.x + COL, thickness: col.fret === 0 ? 5 : 2 });
	const inlays: Dot[] = [];
	for (const col of columns) {
		if (INLAYS.includes(col.fret)) inlays.push({ x: col.mid, y: TOP + 2.5 * GAP });
		else if (col.fret > 0 && col.fret % 12 === 0) {
			inlays.push({ x: col.mid, y: TOP + 1.5 * GAP });
			inlays.push({ x: col.mid, y: TOP + 3.5 * GAP });
		}
	}
	const numbers = columns.map((col) => ({ x: col.mid, text: String(col.fret) }));
	const positions = TUNING.flatMap((open, s) =>
		columns.map((col) => {
			const midi = open + col.fret;
			const at = marked.indexOf(midi % 12);
			const color = colors[at] ?? "";
			const marking = labels[at] ?? "";
			return {
				string: s,
				fret: col.fret,
				key: `${s}:${col.fret}`,
				midi,
				x: col.mid,
				y: TOP + s * GAP,
				r: at >= 0 ? 9 : 8,
				fill: at >= 0 ? (color === "" ? COLOR_NOTE : color) : "transparent",
				stroke: at >= 0 ? "#333" : "none",
				label: at >= 0 ? (marking === "" ? sharpName(midi % 12) : marking) : "",
				title: `${midiName(midi)}: ${stringName(s)} string, ${col.fret === 0 ? "open" : `fret ${col.fret}`}`,
			};
		}),
	);
	return { width, strings, wires, inlays, numbers, positions };
}
const neck = svg(
	{
		class: "guitar-neck block h-auto w-full",
		viewBox: field("viewBox"),
		role: "img",
		"aria-label": field("ariaLabel"),
	},
	each(field("inlays"), circle({ cx: field("x"), cy: field("y"), r: "4", fill: "#d1d5db" })),
	each(
		field("wires"),
		line({
			x1: field("x"),
			x2: field("x"),
			y1: String(TOP),
			y2: String(BOTTOM),
			stroke: "#9ca3af",
			"stroke-width": field("thickness"),
		}),
	),
	each(
		field("strings"),
		g(
			line({
				x1: field("x1"),
				x2: field("x2"),
				y1: field("y"),
				y2: field("y"),
				stroke: "#6b7280",
				"stroke-width": field("thickness"),
			}),
			text(
				{
					x: "6",
					y: field("labelY"),
					"font-size": "10",
					"font-family": "sans-serif",
					fill: "currentColor",
				},
				field("name"),
			),
		),
	),
	each(
		field("numbers"),
		text(
			{
				x: field("x"),
				y: String(HEIGHT - 6),
				"text-anchor": "middle",
				"font-size": "10",
				"font-family": "sans-serif",
				fill: "currentColor",
				opacity: "0.6",
			},
			field("text"),
		),
	),
	each(
		field("positions"),
		g(
			{
				class: "fret-position cursor-pointer",
				"data-position": field("key"),
				"on:click": send("pressFret", sourceKey()),
			},
			circle({
				cx: field("x"),
				cy: field("y"),
				r: field("r"),
				fill: field("fill"),
				stroke: field("stroke"),
			}),
			text(
				{
					x: field("x"),
					y: field("y"),
					"text-anchor": "middle",
					"dominant-baseline": "central",
					"font-size": "8",
					"font-family": "sans-serif",
					fill: "#111",
					"pointer-events": "none",
				},
				field("label"),
			),
			title(field("title")),
		),
	),
);

// An agent's notes are checked as note names (ui.js's markChecks).
export const checks = {
	noteName(value: string): boolean {
		return isNoteName(value);
	},
};

export type GuitarNeck = {
	startFret: number;
	frets: number;
	marked: number[];
	labels: string[];
	colors: string[];
	paint: string;
	locked: boolean;
	readonly swatches: Swatch[];
	readonly neck: Neck;
	readonly viewBox: string;
	readonly strings: GuitarString[];
	readonly wires: Wire[];
	readonly inlays: Dot[];
	readonly numbers: FretNumber[];
	readonly positions: Position[];
	readonly rangeText: string;
	readonly ariaLabel: string;
	readonly paints: boolean;
};

// A guitar's neck, frets long from startFret: it marks notes (pitch classes) everywhere they
// are. Clicking a position marks its note with the palette's paint, or unmarks it.
export const GuitarNeck = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Guitar neck",
			icon: "🎸",
			description:
				"A guitar's neck that marks notes: pick its first fret and how many it shows in its edit view.",
		},
		"https://tutuca.dev/meta/canvas": { width: 560 },
		"https://tutuca.dev/meta/classes": { classes: PALETTE_CLASSES },
		"https://tutuca.dev/meta/agent": {
			prompt:
				"A guitar's neck in standard tuning that marks notes: a note marked shows wherever it's played on the frets shown. Name notes without octaves (C, F♯, Bb). Colors: amber, sky, pink, green, violet. The summary is the frets shown and what's marked.",
			summary: "ariaLabel",
			tools: [
				{
					name: "set_marks",
					kind: "message",
					target: null,
					description: "Mark these notes on the neck, in one color, unmarking the rest.",
					params: ["notes", "color"],
					result: null,
				},
				{
					name: "add_marks",
					kind: "message",
					target: null,
					description: "Mark these notes on the neck too, in one color.",
					params: ["notes", "color"],
					result: null,
				},
				{
					name: "clear_marks",
					kind: "message",
					target: null,
					description: "Unmark every note.",
					params: NO_PARAMS,
					result: null,
				},
			],
		},
	},
	defaults: {
		startFret: 0,
		frets: 12,
		marked: [],
		labels: [],
		colors: [],
		paint: COLOR_NOTE,
		locked: false,
	},
	constraints: { startFret: { int: true, min: 0, max: 22 }, frets: { int: true, min: 1, max: 24 } },
	queries: {
		get swatches(): Swatch[] {
			return swatchesOf(this.paint);
		},
		get neck(): Neck {
			return neckOf(this.startFret, this.frets, this.marked, this.labels, this.colors);
		},
		get viewBox(): string {
			return `0 0 ${this.neck.width + 4} ${HEIGHT}`;
		},
		get strings(): GuitarString[] {
			return this.neck.strings;
		},
		get wires(): Wire[] {
			return this.neck.wires;
		},
		get inlays(): Dot[] {
			return this.neck.inlays;
		},
		get numbers(): FretNumber[] {
			return this.neck.numbers;
		},
		get positions(): Position[] {
			return this.neck.positions;
		},
		get rangeText(): string {
			const last = this.startFret + this.frets - 1;
			return this.startFret === 0 ? `Open to fret ${last}` : `Frets ${this.startFret} to ${last}`;
		},
		get ariaLabel(): string {
			const notes = this.marked.map((pc, i) => {
				const l = this.labels[i] ?? "";
				return l === "" ? sharpName(pc) : l;
			});
			return `Guitar neck, ${this.rangeText.toLowerCase()}${notes.length === 0 ? "" : `, marked: ${notes.join(" ")}`}`;
		},
		get paints(): boolean {
			return !this.locked;
		},
	},
	view: div({ class: "guitar flex flex-col gap-1" }, when(field("paints"), palette, ""), neck),
	views: {
		edit: div(
			{ class: "guitar flex flex-col gap-2" },
			div(
				{ class: "grid grid-cols-2 gap-2" },
				labeled("Start fret", numberInput("Start fret", "startFret", "setStartFret", "")),
				labeled("Frets shown", numberInput("Frets shown", "frets", "setFrets", "")),
			),
			neck,
			p({ class: NOTE }, field("rangeText")),
		),
	},
	on: {
		setStartFret: {
			run(next, [textValue]: [string]) {
				const n = typedNumber(textValue);
				if (n !== null && between(n, 0, 22)) next.startFret = n;
			},
		},
		setFrets: {
			run(next, [textValue]: [string]) {
				const n = typedNumber(textValue);
				if (n !== null && between(n, 1, 24)) next.frets = n;
			},
		},
		pressFret: {
			constraints: { at: { int: true, min: 0 } },
			run(next, [at]: [number]) {
				const position = this.neck.positions[at];
				if (this.locked || position === undefined) return;
				const pc = position.midi % 12;
				const i = this.marked.indexOf(pc);
				if (i < 0) {
					next.marked.push(pc);
					next.labels.push(sharpName(pc));
					next.colors.push(this.paint);
				} else if (this.colors[i] === this.paint) {
					next.marked.splice(i, 1);
					next.labels.splice(i, 1);
					next.colors.splice(i, 1);
				} else next.colors[i] = this.paint;
			},
		},
		setPaint: {
			constraints: { at: { int: true, min: 0, max: 4 } },
			run(next, [at]: [number]) {
				const pt = PALETTE[at];
				if (pt !== undefined) next.paint = pt.hex;
			},
		},
		mark: {
			pure: true,
			run(next, [marked, labels, colors]: [number[], string[], string[]]) {
				next.marked = marked;
				next.labels = labels;
				next.colors = colors;
			},
		},
		set_marks: {
			pure: true,
			constraints: { notes: { items: { check: "noteName" } } },
			run(next, [notes, color]: [string[], PaintName]) {
				const marks = agentMarks(notes, color, true);
				next.marked = marks.map((m) => m.value);
				next.labels = marks.map((m) => m.label);
				next.colors = marks.map((m) => m.color);
			},
		},
		add_marks: {
			pure: true,
			constraints: { notes: { items: { check: "noteName" } } },
			run(next, [notes, color]: [string[], PaintName]) {
				const marks = addedMarks(
					currentMarks(this.marked, this.labels, this.colors),
					agentMarks(notes, color, true),
				);
				next.marked = marks.map((m) => m.value);
				next.labels = marks.map((m) => m.label);
				next.colors = marks.map((m) => m.color);
			},
		},
		clear_marks: {
			pure: true,
			run(next, []: []) {
				const none: Marks = { marked: [], labels: [], colors: [] };
				next.marked = none.marked;
				next.labels = none.labels;
				next.colors = none.colors;
			},
		},
	},
};
