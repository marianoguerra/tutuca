// components/music/piano.js as a pure-tutuca module: a piano keyboard that marks keys.

import { range } from "tutuca/data";
import { div, each, field, g, p, rect, send, sourceKey, svg, text, title, when } from "tutuca/view";
import { labeled, numberInput, typedNumber } from "../common/card.tutuca.ts";
import { isBlack, isNoteName, midiName, midiOf, sharpName } from "./theory.tutuca.ts";
import type { Marks, PaintName, Range } from "./ui.tutuca.ts";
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

// The piano (piano.js).

const WHITE_W = 24;
const WHITE_H = 112;
const BLACK_W = 14;
const BLACK_H = 70;
type PianoKey = {
	midi: number;
	x: number;
	width: number;
	height: number;
	fill: string;
	label: string;
	labelX: number;
	labelY: number;
	labelFill: string;
	labelSize: number;
	title: string;
};
type Keys = { whites: PianoKey[]; blacks: PianoKey[]; width: number };
function pianoKeys(
	startOctave: number,
	octaves: number,
	marked: Readonly<number[]>,
	labels: Readonly<string[]>,
	colors: Readonly<string[]>,
): Keys {
	const lo = midiOf(0, startOctave);
	const whites: PianoKey[] = [];
	const blacks: PianoKey[] = [];
	for (const midi of range(lo, lo + 12 * octaves + 1)) {
		const at = marked.indexOf(midi);
		const black = isBlack(midi);
		const color = colors[at] ?? "";
		const fill = at >= 0 ? (color === "" ? COLOR_NOTE : color) : black ? "#222" : "#fff";
		const x = black ? whites.length * WHITE_W - BLACK_W / 2 : whites.length * WHITE_W;
		const width = black ? BLACK_W : WHITE_W;
		const height = black ? BLACK_H : WHITE_H;
		const marking = labels[at] ?? "";
		const keyLabel =
			at >= 0
				? marking === ""
					? sharpName(midi % 12)
					: marking
				: midi % 12 === 0
					? midiName(midi)
					: "";
		const key = {
			midi,
			x,
			width,
			height,
			fill,
			label: keyLabel,
			labelX: x + width / 2,
			labelY: height - 7,
			labelFill: at >= 0 || black ? "#111" : "#9ca3af",
			labelSize: black ? 7 : 9,
			title: `${midiName(midi)} (MIDI ${midi})`,
		};
		if (black) blacks.push(key);
		else whites.push(key);
	}
	return { whites, blacks, width: whites.length * WHITE_W };
}
function keyView(handler: string): unknown {
	return g(
		{ class: "piano-key cursor-pointer", "on:click": send(handler, sourceKey()) },
		rect({
			x: field("x"),
			y: "0",
			width: field("width"),
			height: field("height"),
			rx: "2",
			fill: field("fill"),
			stroke: "#555",
			"stroke-width": "1",
		}),
		text(
			{
				x: field("labelX"),
				y: field("labelY"),
				"text-anchor": "middle",
				"font-size": field("labelSize"),
				"font-family": "sans-serif",
				fill: field("labelFill"),
				"pointer-events": "none",
			},
			field("label"),
		),
		title(field("title")),
	);
}
const keyboard = svg(
	{
		class: "piano-keys block h-auto w-full",
		viewBox: field("viewBox"),
		role: "img",
		"aria-label": field("ariaLabel"),
	},
	each(field("whites"), keyView("pressWhite")),
	each(field("blacks"), keyView("pressBlack")),
);

// An agent's notes are checked as note names (ui.js's markChecks).
export const checks = {
	noteName(value: string): boolean {
		return isNoteName(value);
	},
};

export type Piano = {
	startOctave: number;
	octaves: number;
	marked: number[];
	labels: string[];
	colors: string[];
	paint: string;
	locked: boolean;
	readonly swatches: Swatch[];
	readonly keys: Keys;
	readonly whites: PianoKey[];
	readonly blacks: PianoKey[];
	readonly viewBox: string;
	readonly range: Range;
	readonly rangeText: string;
	readonly ariaLabel: string;
	readonly paints: boolean;
};

// A piano, octaves long from startOctave, that marks keys with their notes' names, each in its
// color. Clicking a key marks it with the palette's paint, or unmarks it, unless it's locked.
export const Piano = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Piano",
			icon: "🎹",
			description: "A piano that marks keys: pick its octaves in its edit view.",
		},
		"https://tutuca.dev/meta/canvas": { width: 420 },
		"https://tutuca.dev/meta/classes": { classes: PALETTE_CLASSES },
		"https://tutuca.dev/meta/agent": {
			prompt:
				"A piano keyboard that marks keys. Name notes with their octave (C4 is middle C; without one, octave 4). Colors: amber, sky, pink, green, violet. The summary is its range and what's marked.",
			summary: "ariaLabel",
			tools: [
				{
					name: "set_marks",
					kind: "message",
					target: null,
					description: "Mark these notes on the keys, in one color, unmarking the rest.",
					params: ["notes", "color"],
					result: null,
				},
				{
					name: "add_marks",
					kind: "message",
					target: null,
					description: "Mark these notes on the keys too, in one color.",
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
				{
					name: "set_range",
					kind: "message",
					target: null,
					description: "Show octaves octaves from startOctave.",
					params: ["startOctave", "octaves"],
					result: null,
				},
			],
		},
	},
	defaults: {
		startOctave: 3,
		octaves: 2,
		marked: [],
		labels: [],
		colors: [],
		paint: COLOR_NOTE,
		locked: false,
	},
	constraints: {
		startOctave: { int: true, min: 0, max: 8 },
		octaves: { int: true, min: 1, max: 7 },
	},
	queries: {
		get swatches(): Swatch[] {
			return swatchesOf(this.paint);
		},
		get keys(): Keys {
			return pianoKeys(this.startOctave, this.octaves, this.marked, this.labels, this.colors);
		},
		get whites(): PianoKey[] {
			return this.keys.whites;
		},
		get blacks(): PianoKey[] {
			return this.keys.blacks;
		},
		get viewBox(): string {
			return `-1 -1 ${this.keys.width + 2} ${WHITE_H + 2}`;
		},
		get range(): Range {
			const lo = midiOf(0, this.startOctave);
			return { lo, hi: lo + 12 * this.octaves };
		},
		get rangeText(): string {
			return `${midiName(this.range.lo)} to ${midiName(this.range.hi)}`;
		},
		get ariaLabel(): string {
			const notes = this.marked.map((m, i) => {
				const l = this.labels[i] ?? "";
				return l === "" ? midiName(m) : l;
			});
			return `Piano, ${this.rangeText}${notes.length === 0 ? "" : `, marked: ${notes.join(" ")}`}`;
		},
		get paints(): boolean {
			return !this.locked;
		},
	},
	view: div({ class: "piano flex flex-col gap-1" }, when(field("paints"), palette, ""), keyboard),
	views: {
		edit: div(
			{ class: "piano flex flex-col gap-2" },
			div(
				{ class: "grid grid-cols-2 gap-2" },
				labeled("Octaves", numberInput("Octaves", "octaves", "setOctaves", "")),
				labeled("Starts at octave", numberInput("Starts at octave", "startOctave", "setStart", "")),
			),
			keyboard,
			p({ class: NOTE }, field("rangeText")),
		),
	},
	on: {
		setOctaves: {
			run(next, [textValue]: [string]) {
				const n = typedNumber(textValue);
				if (n !== null && between(n, 1, 7)) next.octaves = n;
			},
		},
		setStart: {
			run(next, [textValue]: [string]) {
				const n = typedNumber(textValue);
				if (n !== null && between(n, 0, 8)) next.startOctave = n;
			},
		},
		pressWhite: {
			constraints: { at: { int: true, min: 0 } },
			run(next, [at]: [number]) {
				const key = this.keys.whites[at];
				if (this.locked || key === undefined) return;
				const i = this.marked.indexOf(key.midi);
				if (i < 0) {
					next.marked.push(key.midi);
					next.labels.push(sharpName(key.midi % 12));
					next.colors.push(this.paint);
				} else if (this.colors[i] === this.paint) {
					next.marked.splice(i, 1);
					next.labels.splice(i, 1);
					next.colors.splice(i, 1);
				} else next.colors[i] = this.paint;
			},
		},
		pressBlack: {
			constraints: { at: { int: true, min: 0 } },
			run(next, [at]: [number]) {
				const key = this.keys.blacks[at];
				if (this.locked || key === undefined) return;
				const i = this.marked.indexOf(key.midi);
				if (i < 0) {
					next.marked.push(key.midi);
					next.labels.push(sharpName(key.midi % 12));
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
				const marks = agentMarks(notes, color, false);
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
					agentMarks(notes, color, false),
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
		set_range: {
			pure: true,
			constraints: {
				startOctave: { int: true, min: 0, max: 8 },
				octaves: { int: true, min: 1, max: 7 },
			},
			run(next, [startOctave, octaves]: [number, number]) {
				next.startOctave = startOctave;
				next.octaves = octaves;
			},
		},
	},
};
