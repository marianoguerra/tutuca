// components/music/index.js as a pure-tutuca module: the interval picker, the chord explorer,
// the scale explorer and the circle of fifths, each holding a piano and a guitar's neck
// (piano.tutuca.ts, guitar.tutuca.ts), with theory.tutuca.ts's helpers and ui.tutuca.ts's parts.

import {
	div,
	each,
	field,
	g,
	p,
	path,
	send,
	sourceKey,
	span,
	svg,
	text,
	title,
	when,
} from "tutuca/view";
import { BADGE, cardClass, cardHeader } from "../common/card.tutuca.ts";
import type { GuitarNeck } from "./guitar.tutuca.ts";
import type { Piano } from "./piano.tutuca.ts";
import type { NoteChordSelector, OffsetExplorer, OffsetSelector } from "./select.tutuca.ts";
import {
	CHORDS,
	CIRCLE,
	chordNotes,
	chordOf,
	chordOfIntervals,
	intervalOf,
	isNoteName,
	keyAt,
	midiOf,
	PICKABLE,
	parseNoteName,
	pcOfName,
	rootName,
	SCALES,
	scaleNotes,
	scaleOf,
	scaleOfKind,
	semisOf,
	signatureText,
	sortPickable,
	spell,
} from "./theory.tutuca.ts";
import type { KindItem, PaintName, Swatch } from "./ui.tutuca.ts";
import {
	COLOR_ROOT,
	INSTRUMENT_TOGGLE_CLASSES,
	INSTRUMENTS,
	instrumentToggle,
	instrumentView,
	kindSelect,
	MUSIC_PROMPT,
	NOTE,
	neckMarks,
	noteChips,
	octaveStepper,
	outsideText,
	pair,
	pianoMarks,
	pickerRow,
	ROOT_PICKER_CLASSES,
	rootPicker,
	rootsOf,
	TOGGLE_BUTTON,
	TOGGLE_OTHER,
	TOGGLE_PICKED,
	togglesOf,
} from "./ui.tutuca.ts";

// The interval picker, the chord explorer, the scale explorer and the circle of fifths
// (index.js). Each handler of a picker changes its fields, then marks its notes again on its
// piano and its guitar's neck (index.js's remarking).

type AboutNote = { interval: string; name: string; midi: number; semis: number; about: string };
function intervalNotes(root: number, octave: number, intervals: Readonly<Pickable[]>): Note[] {
	const name = rootName(root);
	const base = midiOf(root, octave);
	const keys: string[] = ["P1"];
	for (const k of sortPickable(intervals)) keys.push(k);
	return keys.map((interval) => ({
		midi: base + semisOf(interval),
		name: spell(name, interval),
		interval,
	}));
}

const INTERVAL_BUTTON = "btn btn-xs join-item flex-1 px-0 font-mono";
const INTERVAL_ON = "btn-secondary";
const PICKER_CLASSES = `${ROOT_PICKER_CLASSES} ${INSTRUMENT_TOGGLE_CLASSES}`;
type PickableButton = { key: string; cls: string; pressed: string; title: string };

function pickerView(): unknown {
	return div(
		{ class: cardClass("music-intervals") },
		cardHeader("Intervals", "badge-secondary", [
			span({ class: "font-bold text-lg", title: field("chordText") }, field("chordSymbol")),
			span({ class: NOTE }, field("chordName")),
			when(field("onPiano"), octaveStepper, ""),
		]),
		rootPicker,
		pickerRow("Intervals", "pickable", "toggleInterval", "key"),
		pair(noteChips("outside", "interval"), instrumentToggle),
		instrumentView,
	);
}

// A root as an agent names it, C, F♯ or Bb (index.js's rootChecks).
export const checks = {
	rootName(value: string): boolean {
		return isNoteName(value);
	},
};

export type IntervalPicker = {
	root: number;
	octave: number;
	intervals: Pickable[];
	piano: Piano;
	guitar: GuitarNeck;
	instrument: Instrument;
	readonly roots: RootButton[];
	readonly rootName: string;
	readonly onPiano: boolean;
	readonly instrumentToggles: Toggle[];
	readonly summary: string;
	readonly notes: AboutNote[];
	readonly pickable: PickableButton[];
	readonly chordText: string;
	readonly outside: string;
	readonly chordSymbol: string;
	readonly chordName: string;
};

// Picks a root and intervals above it, and builds the notes they make.
export const IntervalPicker = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Interval picker",
			icon: "📐",
			description:
				"Pick a root and intervals, and see the notes they make on a piano and a guitar.",
		},
		"https://tutuca.dev/meta/canvas": { width: 480 },
		"https://tutuca.dev/meta/classes": {
			classes: `${PICKER_CLASSES} ${INTERVAL_BUTTON} ${INTERVAL_ON}`,
		},
		"https://tutuca.dev/meta/agent": {
			prompt: `Builds notes from a root and intervals above it (m2 M2 m3 M3 P4 A4 P5 m6 M6 m7 M7 P8), spelled by letter, and names the chord they make when they make one. ${MUSIC_PROMPT}`,
			tools: [
				{
					name: "set_intervals",
					kind: "message",
					target: null,
					description: "Set the root and the intervals above it.",
					params: ["root", "intervals"],
					result: null,
				},
				{
					name: "shift_octave",
					kind: "message",
					target: "shiftOctave",
					description: "Move it up or down by octaves.",
					params: ["by"],
					result: null,
				},
				{
					name: "set_instrument",
					kind: "message",
					target: null,
					description: "Show it on the piano or the guitar's neck.",
					params: ["instrument"],
					result: null,
				},
			],
		},
	},
	defaults: { root: 0, octave: 4, intervals: [], instrument: "piano" },
	constraints: { root: { int: true, min: 0, max: 11 }, octave: { int: true, min: 0, max: 7 } },
	queries: {
		get roots(): RootButton[] {
			return rootsOf(this.root);
		},
		get rootName(): string {
			return rootName(this.root);
		},
		get onPiano(): boolean {
			return this.instrument === "piano";
		},
		get instrumentToggles(): Toggle[] {
			return togglesOf(this.instrument);
		},
		get summary(): string {
			const notes = intervalNotes(this.root, this.octave, this.intervals)
				.map((n) => `${n.name} (${n.interval})`)
				.join(", ");
			return `Root ${this.rootName}, octave ${this.octave}: ${notes}. ${this.chordText}`;
		},
		get notes(): AboutNote[] {
			return intervalNotes(this.root, this.octave, this.intervals).map((n) => {
				const semis = semisOf(n.interval);
				return {
					interval: n.interval,
					name: n.name,
					midi: n.midi,
					semis,
					about: `${intervalOf(n.interval).name}, ${semis} semitone${semis === 1 ? "" : "s"} up`,
				};
			});
		},
		get pickable(): PickableButton[] {
			return PICKABLE.map((key) => {
				const on = this.intervals.includes(key);
				const iv = intervalOf(key);
				return {
					key,
					cls: `${INTERVAL_BUTTON} ${on ? INTERVAL_ON : TOGGLE_OTHER}`,
					pressed: on ? "true" : "false",
					title: `${iv.name} (${iv.semis} semitones)`,
				};
			});
		},
		get chordText(): string {
			const chord = chordOfIntervals(this.intervals);
			if (chord === null)
				return this.intervals.length === 0
					? "Pick intervals above the root."
					: "Not a chord this knows.";
			return `They sound as ${this.rootName} ${chord.name}, ${this.rootName}${chord.symbol}.`;
		},
		get outside(): string {
			return this.onPiano
				? outsideText(this.piano.range, intervalNotes(this.root, this.octave, this.intervals))
				: "";
		},
		get chordSymbol(): string {
			const chord = chordOfIntervals(this.intervals);
			return chord === null ? this.rootName : `${this.rootName}${chord.symbol}`;
		},
		get chordName(): string {
			const chord = chordOfIntervals(this.intervals);
			if (chord === null)
				return this.intervals.length === 0 ? "pick intervals" : "not a chord this knows";
			return `${this.rootName} ${chord.name}`;
		},
	},
	view: pickerView(),
	views: { edit: pickerView() },
	on: {
		setInstrument: {
			constraints: { at: { int: true, min: 0, max: 1 } },
			run(next, [at]: [number]) {
				next.instrument = INSTRUMENTS[at] ?? "piano";
			},
		},
		set_instrument: {
			pure: true,
			run(next, [instrument]: [Instrument]) {
				next.instrument = instrument;
			},
		},
		setRoot: {
			constraints: { value: { int: true, min: 0, max: 11 } },
			run(next, [value]: [number]) {
				next.root = value;
				const notes = intervalNotes(value, this.octave, this.intervals);
				const k = pianoMarks(notes);
				const n = neckMarks(notes);
				next.piano = tutuca.apply(this.piano, "mark", k.marked, k.labels, k.colors);
				next.guitar = tutuca.apply(this.guitar, "mark", n.marked, n.labels, n.colors);
			},
		},
		shiftOctave: {
			constraints: { by: { int: true } },
			run(next, [by]: [number]) {
				const octave = Math.min(7, Math.max(0, this.octave + by));
				next.octave = octave;
				const notes = intervalNotes(this.root, octave, this.intervals);
				const k = pianoMarks(notes);
				const n = neckMarks(notes);
				next.piano = tutuca.apply(this.piano, "mark", k.marked, k.labels, k.colors);
				next.guitar = tutuca.apply(this.guitar, "mark", n.marked, n.labels, n.colors);
			},
		},
		set_intervals: {
			pure: true,
			constraints: { root: { check: "rootName" } },
			run(next, [root, intervals]: [string, Pickable[]]) {
				const pc = (parseNoteName(root) ?? { name: "", pc: 0, octave: null }).pc;
				const picked = sortPickable(intervals.filter((iv, i) => intervals.indexOf(iv) === i));
				next.root = pc;
				next.intervals = picked;
				const notes = intervalNotes(pc, this.octave, picked);
				const k = pianoMarks(notes);
				const n = neckMarks(notes);
				next.piano = tutuca.apply(this.piano, "mark", k.marked, k.labels, k.colors);
				next.guitar = tutuca.apply(this.guitar, "mark", n.marked, n.labels, n.colors);
			},
		},
		toggleInterval: {
			constraints: { at: { int: true, min: 0, max: 11 } },
			run(next, [at]: [number]) {
				const key = PICKABLE[at];
				if (key === undefined) return;
				const intervals = this.intervals.includes(key)
					? this.intervals.filter((i) => i !== key)
					: sortPickable(this.intervals.concat([key]));
				next.intervals = intervals;
				const notes = intervalNotes(this.root, this.octave, intervals);
				const k = pianoMarks(notes);
				const n = neckMarks(notes);
				next.piano = tutuca.apply(this.piano, "mark", k.marked, k.labels, k.colors);
				next.guitar = tutuca.apply(this.guitar, "mark", n.marked, n.labels, n.colors);
			},
		},
	},
};

// The inversions of a chord of n notes.
const INVERSIONS = ["Root position", "First inversion", "Second inversion", "Third inversion"];
const INVERSION_SHORT = ["Root", "1st", "2nd", "3rd"];
type InversionButton = { text: string; title: string; cls: string; pressed: string };
type IntervalNote = { midi: number; name: string; interval: string; about: string };

function chordExplorerView(): unknown {
	return div(
		{ class: cardClass("music-chords") },
		cardHeader("Chord", "badge-primary", [
			span({ class: "font-bold text-lg" }, field("symbol")),
			span({ class: NOTE }, field("chordName")),
			when(field("onPiano"), octaveStepper, ""),
		]),
		rootPicker,
		pair(kindSelect("Chord"), pickerRow("Inversion", "inversions", "setInversion", "text")),
		pair(noteChips("outside", "interval"), instrumentToggle),
		p({ class: NOTE }, field("inversionText")),
		instrumentView,
	);
}

export type ChordExplorer = {
	root: number;
	kind: ChordKind;
	octave: number;
	inversion: number;
	piano: Piano;
	guitar: GuitarNeck;
	instrument: Instrument;
	readonly roots: RootButton[];
	readonly rootName: string;
	readonly onPiano: boolean;
	readonly instrumentToggles: Toggle[];
	readonly chord: Note[];
	readonly summary: string;
	readonly notes: IntervalNote[];
	readonly symbol: string;
	readonly chordName: string;
	readonly kinds: KindItem[];
	readonly inversions: InversionButton[];
	readonly inversionText: string;
	readonly outside: string;
};

// Picks a chord, its root, octave and inversion, and marks its notes on its piano and its neck.
export const ChordExplorer = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Chord explorer",
			icon: "🎼",
			description:
				"Pick a chord, its root, octave and inversion, and see it on a piano and a guitar.",
		},
		"https://tutuca.dev/meta/canvas": { width: 520 },
		"https://tutuca.dev/meta/classes": { classes: PICKER_CLASSES },
		"https://tutuca.dev/meta/agent": {
			prompt: `Shows a chord on a piano and a guitar's neck (wherever its notes are played): its root, kind (major, minor, dim, aug, sus2, sus4, maj7, dom7, min7, halfDim7, dim7, add9), octave and inversion (0 for root position, 1 first, 2 second, 3 third for sevenths). ${MUSIC_PROMPT}`,
			tools: [
				{
					name: "set_chord",
					kind: "message",
					target: null,
					description: "Show a chord: its root, kind and inversion.",
					params: ["root", "kind", "inversion"],
					result: null,
				},
				{
					name: "shift_octave",
					kind: "message",
					target: "shiftOctave",
					description: "Move it up or down by octaves.",
					params: ["by"],
					result: null,
				},
				{
					name: "set_instrument",
					kind: "message",
					target: null,
					description: "Show it on the piano or the guitar's neck.",
					params: ["instrument"],
					result: null,
				},
			],
		},
	},
	defaults: { root: 0, kind: "major", octave: 4, inversion: 0, instrument: "piano" },
	constraints: {
		root: { int: true, min: 0, max: 11 },
		octave: { int: true, min: 0, max: 7 },
		inversion: { int: true, min: 0, max: 3 },
	},
	queries: {
		get roots(): RootButton[] {
			return rootsOf(this.root);
		},
		get rootName(): string {
			return rootName(this.root);
		},
		get onPiano(): boolean {
			return this.instrument === "piano";
		},
		get instrumentToggles(): Toggle[] {
			return togglesOf(this.instrument);
		},
		get chord(): Note[] {
			return chordNotes(rootName(this.root), this.kind, this.octave, this.inversion);
		},
		get summary(): string {
			const notes = this.chord.map((n) => `${n.name} (${n.interval})`).join(", ");
			return `${this.symbol}, ${this.chordName}, octave ${this.octave}: ${notes}, from the lowest. ${this.inversionText}`;
		},
		get notes(): IntervalNote[] {
			return this.chord.map((n) => ({
				midi: n.midi,
				name: n.name,
				interval: n.interval,
				about: intervalOf(n.interval).name,
			}));
		},
		get symbol(): string {
			const slash = this.inversion === 0 ? "" : `/${(this.chord[0] ?? { name: "" }).name}`;
			return `${this.rootName}${chordOf(this.kind).symbol}${slash}`;
		},
		get chordName(): string {
			return `${this.rootName} ${chordOf(this.kind).name}`;
		},
		get kinds(): KindItem[] {
			return CHORDS.map((c) => ({
				key: c.key,
				text: `${c.name}${c.symbol === "" ? "" : ` (${c.symbol})`}`,
			}));
		},
		get inversions(): InversionButton[] {
			return chordOf(this.kind).intervals.map((_iv, i) => ({
				text: INVERSION_SHORT[i] ?? "",
				title: INVERSIONS[i] ?? "",
				cls: `${TOGGLE_BUTTON} ${i === this.inversion ? TOGGLE_PICKED : TOGGLE_OTHER}`,
				pressed: i === this.inversion ? "true" : "false",
			}));
		},
		get inversionText(): string {
			return this.inversion === 0
				? `The root, ${this.rootName}, is the lowest note.`
				: `${(this.chord[0] ?? { name: "" }).name} is the lowest note: the ${(INVERSIONS[this.inversion] ?? "").toLowerCase()}.`;
		},
		get outside(): string {
			return this.onPiano ? outsideText(this.piano.range, this.chord) : "";
		},
	},
	view: chordExplorerView(),
	views: { edit: chordExplorerView() },
	on: {
		setInstrument: {
			constraints: { at: { int: true, min: 0, max: 1 } },
			run(next, [at]: [number]) {
				next.instrument = INSTRUMENTS[at] ?? "piano";
			},
		},
		set_instrument: {
			pure: true,
			run(next, [instrument]: [Instrument]) {
				next.instrument = instrument;
			},
		},
		setRoot: {
			constraints: { value: { int: true, min: 0, max: 11 } },
			run(next, [value]: [number]) {
				next.root = value;
				const notes = chordNotes(rootName(value), this.kind, this.octave, this.inversion);
				const k = pianoMarks(notes);
				const n = neckMarks(notes);
				next.piano = tutuca.apply(this.piano, "mark", k.marked, k.labels, k.colors);
				next.guitar = tutuca.apply(this.guitar, "mark", n.marked, n.labels, n.colors);
			},
		},
		shiftOctave: {
			constraints: { by: { int: true } },
			run(next, [by]: [number]) {
				const octave = Math.min(7, Math.max(0, this.octave + by));
				next.octave = octave;
				const notes = chordNotes(rootName(this.root), this.kind, octave, this.inversion);
				const k = pianoMarks(notes);
				const n = neckMarks(notes);
				next.piano = tutuca.apply(this.piano, "mark", k.marked, k.labels, k.colors);
				next.guitar = tutuca.apply(this.guitar, "mark", n.marked, n.labels, n.colors);
			},
		},
		set_chord: {
			pure: true,
			constraints: { root: { check: "rootName" }, inversion: { int: true, min: 0, max: 3 } },
			pre(prev, [root, kind, inversion]: [string, ChordKind, number]) {
				return inversion < chordOf(kind).intervals.length;
			},
			why(prev, [root, kind, inversion]: [string, ChordKind, number]): string {
				const chord = chordOf(kind);
				const n = chord.intervals.length;
				return `a ${chord.name} chord has ${n} notes, so inversions 0 to ${n - 1}`;
			},
			run(next, [root, kind, inversion]: [string, ChordKind, number]) {
				const pc = (parseNoteName(root) ?? { name: "", pc: 0, octave: null }).pc;
				next.root = pc;
				next.kind = kind;
				next.inversion = inversion;
				const notes = chordNotes(rootName(pc), kind, this.octave, inversion);
				const k = pianoMarks(notes);
				const n = neckMarks(notes);
				next.piano = tutuca.apply(this.piano, "mark", k.marked, k.labels, k.colors);
				next.guitar = tutuca.apply(this.guitar, "mark", n.marked, n.labels, n.colors);
			},
		},
		setKind: {
			run(next, [kind]: [ChordKind]) {
				const inversion = Math.min(this.inversion, chordOf(kind).intervals.length - 1);
				next.kind = kind;
				next.inversion = inversion;
				const notes = chordNotes(rootName(this.root), kind, this.octave, inversion);
				const k = pianoMarks(notes);
				const n = neckMarks(notes);
				next.piano = tutuca.apply(this.piano, "mark", k.marked, k.labels, k.colors);
				next.guitar = tutuca.apply(this.guitar, "mark", n.marked, n.labels, n.colors);
			},
		},
		setInversion: {
			constraints: { inversion: { int: true, min: 0, max: 3 } },
			run(next, [inversion]: [number]) {
				const kept = inversion < chordOf(this.kind).intervals.length ? inversion : this.inversion;
				next.inversion = kept;
				const notes = chordNotes(rootName(this.root), this.kind, this.octave, kept);
				const k = pianoMarks(notes);
				const n = neckMarks(notes);
				next.piano = tutuca.apply(this.piano, "mark", k.marked, k.labels, k.colors);
				next.guitar = tutuca.apply(this.guitar, "mark", n.marked, n.labels, n.colors);
			},
		},
	},
};

// A scale's degrees, by the interval above its root: 1 2 ♭3 4 5 ♭6 ♭7 for a natural minor.
function degreeOf(interval: string): string {
	const DEGREES = [
		["P1", "1"],
		["m2", "♭2"],
		["M2", "2"],
		["m3", "♭3"],
		["M3", "3"],
		["P4", "4"],
		["A4", "♯4"],
		["d5", "♭5"],
		["P5", "5"],
		["A5", "♯5"],
		["m6", "♭6"],
		["M6", "6"],
		["m7", "♭7"],
		["M7", "7"],
		["P8", "8"],
	];
	return (DEGREES.find((d) => d[0] === interval) ?? ["", "undefined"])[1] ?? "undefined";
}
type DegreeNote = { midi: number; name: string; interval: string; degree: string; about: string };

function scaleView(): unknown {
	return div(
		{ class: cardClass("music-scales") },
		cardHeader("Scale", "badge-accent", [
			span({ class: "font-bold text-lg" }, field("scaleName")),
			when(field("onPiano"), octaveStepper, ""),
		]),
		rootPicker,
		pair(
			kindSelect("Scale"),
			span(
				{
					class:
						"flex h-6 w-full items-center justify-center rounded border border-base-300 font-mono text-xs",
					title: field("stepsText"),
				},
				field("steps"),
			),
		),
		pair(noteChips("outside", "degree"), instrumentToggle),
		instrumentView,
	);
}

export type ScaleExplorer = {
	root: number;
	kind: ScaleKind;
	octave: number;
	piano: Piano;
	guitar: GuitarNeck;
	instrument: Instrument;
	readonly roots: RootButton[];
	readonly rootName: string;
	readonly onPiano: boolean;
	readonly instrumentToggles: Toggle[];
	readonly scale: Note[];
	readonly summary: string;
	readonly notes: DegreeNote[];
	readonly scaleName: string;
	readonly kinds: KindItem[];
	readonly steps: string;
	readonly stepsText: string;
	readonly outside: string;
};

// Picks a root and a scale, and marks its notes on a piano, from the root up an octave, and on
// a guitar's neck, everywhere they're played.
export const ScaleExplorer = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Scale explorer",
			icon: "🪜",
			description: "Pick a root and a scale, and see its notes on a piano and a guitar's neck.",
		},
		"https://tutuca.dev/meta/canvas": { width: 600 },
		"https://tutuca.dev/meta/classes": { classes: PICKER_CLASSES },
		"https://tutuca.dev/meta/agent": {
			prompt: `Shows a scale on a piano, from its root up an octave, and on a guitar's neck, wherever its notes are played: its root and kind (major, minor, harmonicMinor, melodicMinor, dorian, phrygian, lydian, mixolydian, locrian, majorPentatonic, minorPentatonic, blues, wholeTone). The root is in amber, the other notes in blue. ${MUSIC_PROMPT}`,
			tools: [
				{
					name: "set_scale",
					kind: "message",
					target: null,
					description: "Show a scale: its root and kind.",
					params: ["root", "kind"],
					result: null,
				},
				{
					name: "shift_octave",
					kind: "message",
					target: "shiftOctave",
					description: "Move it up or down by octaves.",
					params: ["by"],
					result: null,
				},
				{
					name: "set_instrument",
					kind: "message",
					target: null,
					description: "Show it on the piano or the guitar's neck.",
					params: ["instrument"],
					result: null,
				},
			],
		},
	},
	defaults: { root: 0, kind: "major", octave: 4, instrument: "piano" },
	constraints: { root: { int: true, min: 0, max: 11 }, octave: { int: true, min: 0, max: 7 } },
	queries: {
		get roots(): RootButton[] {
			return rootsOf(this.root);
		},
		get rootName(): string {
			return rootName(this.root);
		},
		get onPiano(): boolean {
			return this.instrument === "piano";
		},
		get instrumentToggles(): Toggle[] {
			return togglesOf(this.instrument);
		},
		get scale(): Note[] {
			return scaleNotes(rootName(this.root), this.kind, this.octave);
		},
		get summary(): string {
			const notes = this.notes.map((n) => `${n.name} (${n.degree})`).join(", ");
			return `${this.scaleName}, octave ${this.octave}: ${notes}. ${this.stepsText}`;
		},
		get notes(): DegreeNote[] {
			return this.scale.slice(0, -1).map((n) => ({
				midi: n.midi,
				name: n.name,
				interval: n.interval,
				degree: degreeOf(n.interval),
				about: intervalOf(n.interval).name,
			}));
		},
		get scaleName(): string {
			return `${this.rootName} ${scaleOfKind(this.kind).name}`;
		},
		get kinds(): KindItem[] {
			return SCALES.map((s) => ({ key: s.key, text: s.name }));
		},
		// The steps between its notes, W for a whole tone and H for a half, as scales are taught.
		get steps(): string {
			const notes = this.scale;
			return notes
				.slice(1)
				.map((n, i) => n.midi - (notes[i] ?? n).midi)
				.map((semis) => (semis === 1 ? "H" : semis === 2 ? "W" : `${semis}H`))
				.join(" ");
		},
		get stepsText(): string {
			return `Its steps: ${this.steps} (W a whole tone, H a half).`;
		},
		get outside(): string {
			return this.onPiano ? outsideText(this.piano.range, this.scale) : "";
		},
	},
	view: scaleView(),
	views: { edit: scaleView() },
	on: {
		setInstrument: {
			constraints: { at: { int: true, min: 0, max: 1 } },
			run(next, [at]: [number]) {
				next.instrument = INSTRUMENTS[at] ?? "piano";
			},
		},
		set_instrument: {
			pure: true,
			run(next, [instrument]: [Instrument]) {
				next.instrument = instrument;
			},
		},
		setRoot: {
			constraints: { value: { int: true, min: 0, max: 11 } },
			run(next, [value]: [number]) {
				next.root = value;
				const notes = scaleNotes(rootName(value), this.kind, this.octave);
				const k = pianoMarks(notes);
				const n = neckMarks(notes);
				next.piano = tutuca.apply(this.piano, "mark", k.marked, k.labels, k.colors);
				next.guitar = tutuca.apply(this.guitar, "mark", n.marked, n.labels, n.colors);
			},
		},
		shiftOctave: {
			constraints: { by: { int: true } },
			run(next, [by]: [number]) {
				const octave = Math.min(7, Math.max(0, this.octave + by));
				next.octave = octave;
				const notes = scaleNotes(rootName(this.root), this.kind, octave);
				const k = pianoMarks(notes);
				const n = neckMarks(notes);
				next.piano = tutuca.apply(this.piano, "mark", k.marked, k.labels, k.colors);
				next.guitar = tutuca.apply(this.guitar, "mark", n.marked, n.labels, n.colors);
			},
		},
		set_scale: {
			pure: true,
			constraints: { root: { check: "rootName" } },
			run(next, [root, kind]: [string, ScaleKind]) {
				const pc = (parseNoteName(root) ?? { name: "", pc: 0, octave: null }).pc;
				next.root = pc;
				next.kind = kind;
				const notes = scaleNotes(rootName(pc), kind, this.octave);
				const k = pianoMarks(notes);
				const n = neckMarks(notes);
				next.piano = tutuca.apply(this.piano, "mark", k.marked, k.labels, k.colors);
				next.guitar = tutuca.apply(this.guitar, "mark", n.marked, n.labels, n.colors);
			},
		},
		setKind: {
			run(next, [kind]: [ScaleKind]) {
				next.kind = kind;
				const notes = scaleNotes(rootName(this.root), kind, this.octave);
				const k = pianoMarks(notes);
				const n = neckMarks(notes);
				next.piano = tutuca.apply(this.piano, "mark", k.marked, k.labels, k.colors);
				next.guitar = tutuca.apply(this.guitar, "mark", n.marked, n.labels, n.colors);
			},
		},
	},
};

// The circle of fifths' geometry: an outer ring of major keys and an inner one of their
// relative minors, the top wedge C and A minor. Its angles are multiples of 15°, from -105° to
// 255°: their cosines and sines are Math.cos's and Math.sin's (which pure-js's host leaves out,
// as implementation-approximated), as index.js computes them.
const R_OUT = 140;
const R_MID = 98;
const R_IN = 58;
type Trig = { deg: number; cos: number; sin: number };
const TRIG: Trig[] = [
	{ deg: -105, cos: -0.25881904510252085, sin: -0.9659258262890683 },
	{ deg: -90, cos: 6.123233995736766e-17, sin: -1 },
	{ deg: -75, cos: 0.25881904510252074, sin: -0.9659258262890683 },
	{ deg: -60, cos: 0.5000000000000001, sin: -0.8660254037844386 },
	// biome-ignore lint/suspicious/noApproximativeNumericConstant: Math.cos's value, not √½
	{ deg: -45, cos: 0.7071067811865476, sin: -0.7071067811865475 },
	{ deg: -30, cos: 0.8660254037844387, sin: -0.49999999999999994 },
	{ deg: -15, cos: 0.9659258262890683, sin: -0.25881904510252074 },
	{ deg: 0, cos: 1, sin: 0 },
	{ deg: 15, cos: 0.9659258262890683, sin: 0.25881904510252074 },
	{ deg: 30, cos: 0.8660254037844387, sin: 0.49999999999999994 },
	// biome-ignore lint/suspicious/noApproximativeNumericConstant: Math.cos's value, not √½
	{ deg: 45, cos: 0.7071067811865476, sin: 0.7071067811865475 },
	{ deg: 60, cos: 0.5000000000000001, sin: 0.8660254037844386 },
	{ deg: 75, cos: 0.25881904510252074, sin: 0.9659258262890683 },
	{ deg: 90, cos: 6.123233995736766e-17, sin: 1 },
	{ deg: 105, cos: -0.25881904510252085, sin: 0.9659258262890683 },
	{ deg: 120, cos: -0.4999999999999998, sin: 0.8660254037844387 },
	// biome-ignore lint/suspicious/noApproximativeNumericConstant: Math.cos's value, not √½
	{ deg: 135, cos: -0.7071067811865475, sin: 0.7071067811865476 },
	{ deg: 150, cos: -0.8660254037844387, sin: 0.49999999999999994 },
	{ deg: 165, cos: -0.9659258262890682, sin: 0.258819045102521 },
	{ deg: 180, cos: -1, sin: 1.2246467991473532e-16 },
	{ deg: 195, cos: -0.9659258262890684, sin: -0.25881904510252035 },
	{ deg: 210, cos: -0.8660254037844386, sin: -0.5000000000000001 },
	{ deg: 225, cos: -0.7071067811865477, sin: -0.7071067811865475 },
	{ deg: 240, cos: -0.5000000000000004, sin: -0.8660254037844385 },
	{ deg: 255, cos: -0.25881904510252063, sin: -0.9659258262890683 },
];
const NO_TRIG: Trig = { deg: 0, cos: 0, sin: 0 };
type Point = { x: string; y: string };
function polar(r: number, deg: number): Point {
	const tr = TRIG.find((t) => t.deg === deg) ?? NO_TRIG;
	return { x: (r * tr.cos).toFixed(2), y: (r * tr.sin).toFixed(2) };
}
function wedge(i: number, outer: number, inner: number): string {
	const a0 = i * 30 - 105;
	const a1 = a0 + 30;
	const p0 = polar(outer, a0);
	const p1 = polar(outer, a1);
	const p2 = polar(inner, a1);
	const p3 = polar(inner, a0);
	return `M${p0.x} ${p0.y}A${outer} ${outer} 0 0 1 ${p1.x} ${p1.y}L${p2.x} ${p2.y}A${inner} ${inner} 0 0 0 ${p3.x} ${p3.y}Z`;
}
function ringFill(role: string): string {
	if (role === "selected") return COLOR_ROOT;
	if (role === "relative") return "#fcd34d";
	if (role === "near") return "#bae6fd";
	if (role === "major") return "#f8fafc";
	return "#e2e8f0";
}
export type Mode = "major" | "minor";
type Wedge = {
	d: string;
	fill: string;
	label: string;
	x: string;
	y: string;
	size: number;
	title: string;
};
function ringItems(
	selected: number,
	current: Mode,
	mode: Mode,
	outer: number,
	inner: number,
): Wedge[] {
	return CIRCLE.map((key, i) => {
		const at = polar((outer + inner) / 2, i * 30 - 90);
		const near = Math.min((i - selected + 12) % 12, (selected - i + 12) % 12) === 1;
		const role =
			i !== selected ? (near ? "near" : mode) : mode === current ? "selected" : "relative";
		return {
			d: wedge(i, outer, inner),
			fill: ringFill(role),
			label: mode === "major" ? key.major : `${key.minor}m`,
			x: at.x,
			y: at.y,
			size: mode === "major" ? 15 : 11,
			title: `${mode === "major" ? `${key.major} major` : `${key.minor} minor`}`,
		};
	});
}
function wedgeView(handler: string): unknown {
	return g(
		{ class: "fifths-key cursor-pointer", "on:click": send(handler, sourceKey()) },
		path({ d: field("d"), fill: field("fill"), stroke: "#94a3b8", "stroke-width": "1" }),
		text(
			{
				x: field("x"),
				y: field("y"),
				"text-anchor": "middle",
				"dominant-baseline": "central",
				"font-size": field("size"),
				"font-family": "sans-serif",
				fill: "#111",
				"pointer-events": "none",
			},
			field("label"),
		),
		title(field("title")),
	);
}
function circleView(): unknown {
	return div(
		{ class: cardClass("music-fifths") },
		cardHeader("Circle of Fifths", "badge-accent", [
			span({ class: "font-bold" }, field("keyName")),
		]),
		svg(
			{
				class: "fifths block h-auto w-full max-w-sm self-center",
				viewBox: "-145 -145 290 290",
				role: "img",
				"aria-label": "Circle of fifths",
			},
			each(field("majors"), wedgeView("pickMajor")),
			each(field("minors"), wedgeView("pickMinor")),
			text(
				{
					x: "0",
					y: "-6",
					"text-anchor": "middle",
					"font-size": "18",
					"font-weight": "bold",
					"font-family": "sans-serif",
					fill: "currentColor",
				},
				field("key"),
			),
			text(
				{
					x: "0",
					y: "14",
					"text-anchor": "middle",
					"font-size": "11",
					"font-family": "sans-serif",
					fill: "currentColor",
				},
				field("mode"),
			),
		),
		p({ class: "music-signature text-sm" }, field("signature")),
		p(
			{ class: "text-sm" },
			span({ class: `${BADGE} badge-ghost mr-1` }, "Scale"),
			span({ class: "font-mono" }, field("scale")),
		),
		p({ class: NOTE }, field("relative")),
		p({ class: NOTE }, field("neighbors")),
	);
}

export type CircleOfFifths = {
	selected: number;
	mode: Mode;
	readonly majors: Wedge[];
	readonly minors: Wedge[];
	readonly key: string;
	readonly keyName: string;
	readonly summary: string;
	readonly signature: string;
	readonly scale: string;
	readonly relative: string;
	readonly neighbors: string;
};

// The circle of fifths: pick a key, major on the outside or minor inside, and see its relative
// key, the keys next to it, its signature and its scale.
export const CircleOfFifths = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Circle of fifths",
			icon: "⭕",
			description:
				"The twelve keys, a fifth apart: pick one to see its signature, scale and neighbors.",
		},
		"https://tutuca.dev/meta/canvas": { width: 400 },
		"https://tutuca.dev/meta/agent": {
			prompt: `The circle of fifths: the twelve major keys and their relative minors, a fifth apart. Picking a key shows its signature, scale, relative and neighbors (the summary). ${MUSIC_PROMPT}`,
			tools: [
				{
					name: "set_key",
					kind: "message",
					target: null,
					description: "Pick a key: its tonic and major or minor.",
					params: ["tonic", "mode"],
					result: null,
				},
			],
		},
	},
	defaults: { selected: 0, mode: "major" },
	constraints: { selected: { int: true, min: 0, max: 11 } },
	queries: {
		get majors(): Wedge[] {
			return ringItems(this.selected, this.mode, "major", R_OUT, R_MID);
		},
		get minors(): Wedge[] {
			return ringItems(this.selected, this.mode, "minor", R_MID, R_IN);
		},
		get key(): string {
			const k = keyAt(this.selected);
			return this.mode === "major" ? k.major : k.minor;
		},
		get keyName(): string {
			return `${this.key} ${this.mode === "major" ? "major" : "minor"}`;
		},
		get summary(): string {
			return `${this.keyName}: ${this.signature}. Scale: ${this.scale}. ${this.relative} ${this.neighbors}`;
		},
		get signature(): string {
			return signatureText(keyAt(this.selected).major);
		},
		get scale(): string {
			return scaleOf(this.key, this.mode).join(" ");
		},
		get relative(): string {
			const k = keyAt(this.selected);
			return this.mode === "major"
				? `Its relative minor, ${k.minor} minor, has the same signature.`
				: `Its relative major, ${k.major} major, has the same signature.`;
		},
		get neighbors(): string {
			const up = keyAt((this.selected + 1 + 12) % 12);
			const down = keyAt((this.selected - 1 + 12) % 12);
			const name = this.mode === "major" ? `${up.major} major` : `${up.minor} minor`;
			const other = this.mode === "major" ? `${down.major} major` : `${down.minor} minor`;
			return `Its dominant (V) is ${name} and its subdominant (IV) ${other}, each one sharp or flat away.`;
		},
	},
	view: circleView(),
	views: { edit: circleView() },
	on: {
		pickMajor: {
			constraints: { i: { int: true, min: 0, max: 11 } },
			run(next, [i]: [number]) {
				next.selected = i;
				next.mode = "major";
			},
		},
		pickMinor: {
			constraints: { i: { int: true, min: 0, max: 11 } },
			run(next, [i]: [number]) {
				next.selected = i;
				next.mode = "minor";
			},
		},
		// The key whose tonic sounds as tonic does in mode (F♯ major and G♭ major are one).
		set_key: {
			pure: true,
			constraints: { tonic: { check: "rootName" } },
			run(next, [tonic, mode]: [string, Mode]) {
				const pc = (parseNoteName(tonic) ?? { name: "", pc: 0, octave: null }).pc;
				next.selected = CIRCLE.findIndex(
					(k) => pcOfName(mode === "major" ? k.major : k.minor) === pc,
				);
				next.mode = mode;
			},
		},
	},
};

export const register = {
	Piano: "Piano",
	GuitarNeck: "GuitarNeck",
	CircleOfFifths: "CircleOfFifths",
	IntervalPicker: "IntervalPicker",
	ChordExplorer: "ChordExplorer",
	ScaleExplorer: "ScaleExplorer",
	NoteChordSelector: "NoteChordSelector",
	OffsetSelector: "OffsetSelector",
	OffsetExplorer: "OffsetExplorer",
};
