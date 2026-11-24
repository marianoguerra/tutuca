// The music cards (index.js, piano.js, guitar.js, select.js, with the theory of theory.js and the
// parts of ui.js) as one pure-tutuca module: a piano and a guitar's neck that mark notes, the
// circle of fifths, an interval picker, a chord explorer, a scale explorer, and a note or chord
// selector, an offset selector and an explorer that shows both. One module, since the pickers
// hold the instruments and a module only imports another's types.

import { range } from "tutuca/data";
import {
	button,
	circle,
	div,
	each,
	field,
	g,
	header,
	input,
	label,
	line,
	option,
	p,
	path,
	rect,
	render,
	select,
	send,
	sourceKey,
	span,
	svg,
	targetValue,
	text,
	title,
	when,
} from "tutuca/view";

// ---------------------------------------------------------------------------------------------
// Theory (theory.js): a pitch class is 0 (C) to 11 (B), a note a MIDI number (60 is middle C),
// an interval a name (P5, m3) with its semitones and how many letters it spans.

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const SHARP_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const ROOT_NAMES = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

type Spelled = { letter: number; accidental: number };
function parse(name: string): Spelled {
	const rest = name.slice(1);
	return {
		letter: LETTERS.indexOf(name.slice(0, 1)),
		accidental: rest === "♭" ? -1 : rest === "♯" ? 1 : 0,
	};
}
function pcOf(s: Spelled): number {
	return ((((NATURAL[s.letter] ?? 0) + s.accidental) % 12) + 12) % 12;
}
function accidentalText(a: number): string {
	if (a === -2) return "𝄫";
	if (a === -1) return "♭";
	if (a === 0) return "";
	if (a === 1) return "♯";
	if (a === 2) return "𝄪";
	return `(${a})`;
}
function nameOf(s: Spelled): string {
	return `${LETTERS[s.letter] ?? "undefined"}${accidentalText(s.accidental)}`;
}
function pcOfName(name: string): number {
	return pcOf(parse(name));
}
function sharpName(pc: number): string {
	return SHARP_NAMES[pc] ?? "undefined";
}
function rootName(pc: number): string {
	return ROOT_NAMES[pc] ?? "C";
}

// A note name as people type it, C, F♯, Bb or E♭4 (b and # for ♭ and ♯, any case for the
// letter), as { name, pc, octave }, octave null without one; null when it isn't one. theory.js
// matches /^([A-Ga-g])(♯|♭|#|b)?(-?\d)?$/, which pure-js has no regular expressions for.
type NoteName = { name: string; pc: number; octave: number | null };
const NOTE_LETTERS = "ABCDEFGabcdefg";
const DIGITS = "0123456789";
function isDigit(c: string): boolean {
	return c.length === 1 && DIGITS.includes(c);
}
function parseNoteName(raw: string): NoteName | null {
	const s = raw.trim();
	const first = s.slice(0, 1);
	if (first === "" || !NOTE_LETTERS.includes(first)) return null;
	const mark = s.slice(1, 2);
	const marked = mark === "♯" || mark === "♭" || mark === "#" || mark === "b";
	const rest = marked ? s.slice(2) : s.slice(1);
	const octaveOk =
		rest === "" ||
		(rest.length === 1 && isDigit(rest)) ||
		(rest.length === 2 && rest.slice(0, 1) === "-" && isDigit(rest.slice(1)));
	if (!octaveOk) return null;
	const accidental = mark === "#" || mark === "♯" ? "♯" : mark === "b" || mark === "♭" ? "♭" : "";
	const name = `${first.toUpperCase()}${accidental}`;
	return { name, pc: pcOfName(name), octave: rest === "" ? null : Number(rest) };
}
function isNoteName(raw: string): boolean {
	return parseNoteName(raw) !== null;
}
// What constraints say of a note name: isNoteName as a pattern (trim drops what \s matches).
const NOTE_PATTERN = "^\\s*[A-Ga-g](♯|♭|#|b)?(-?\\d)?\\s*$";

type Interval = { key: string; semis: number; steps: number; name: string };
const INTERVALS: Interval[] = [
	{ key: "P1", semis: 0, steps: 0, name: "unison" },
	{ key: "m2", semis: 1, steps: 1, name: "minor second" },
	{ key: "M2", semis: 2, steps: 1, name: "major second" },
	{ key: "m3", semis: 3, steps: 2, name: "minor third" },
	{ key: "M3", semis: 4, steps: 2, name: "major third" },
	{ key: "P4", semis: 5, steps: 3, name: "perfect fourth" },
	{ key: "A4", semis: 6, steps: 3, name: "augmented fourth (tritone)" },
	{ key: "d5", semis: 6, steps: 4, name: "diminished fifth (tritone)" },
	{ key: "P5", semis: 7, steps: 4, name: "perfect fifth" },
	{ key: "A5", semis: 8, steps: 4, name: "augmented fifth" },
	{ key: "m6", semis: 8, steps: 5, name: "minor sixth" },
	{ key: "M6", semis: 9, steps: 5, name: "major sixth" },
	{ key: "d7", semis: 9, steps: 6, name: "diminished seventh" },
	{ key: "m7", semis: 10, steps: 6, name: "minor seventh" },
	{ key: "M7", semis: 11, steps: 6, name: "major seventh" },
	{ key: "P8", semis: 12, steps: 7, name: "octave" },
	{ key: "m9", semis: 13, steps: 8, name: "minor ninth" },
	{ key: "M9", semis: 14, steps: 8, name: "major ninth" },
];
const UNISON: Interval = { key: "P1", semis: 0, steps: 0, name: "unison" };
function intervalOf(key: string): Interval {
	return INTERVALS.find((i) => i.key === key) ?? UNISON;
}
function semisOf(key: string): number {
	return intervalOf(key).semis;
}
export type Pickable =
	| "m2"
	| "M2"
	| "m3"
	| "M3"
	| "P4"
	| "A4"
	| "P5"
	| "m6"
	| "M6"
	| "m7"
	| "M7"
	| "P8";
const PICKABLE: Pickable[] = [
	"m2",
	"M2",
	"m3",
	"M3",
	"P4",
	"A4",
	"P5",
	"m6",
	"M6",
	"m7",
	"M7",
	"P8",
];
function sortPickable(names: Readonly<Pickable[]>): Pickable[] {
	return names.slice().sort((a, b) => semisOf(a) - semisOf(b));
}

// The note interval above the note named root, spelled.
function spell(root: string, interval: string): string {
	const r = parse(root);
	const iv = intervalOf(interval);
	const letter = (r.letter + iv.steps) % 7;
	const want = (pcOf(r) + iv.semis) % 12;
	const raw = (want - (NATURAL[letter] ?? 0) + 12) % 12;
	return nameOf({ letter, accidental: raw > 6 ? raw - 12 : raw });
}

function midiOf(pc: number, octave: number): number {
	return 12 * (octave + 1) + pc;
}
function octaveOf(midi: number): number {
	return Math.floor(midi / 12) - 1;
}
function midiName(midi: number): string {
	return `${sharpName(midi % 12)}${octaveOf(midi)}`;
}
function isBlack(midi: number): boolean {
	return [1, 3, 6, 8, 10].includes(midi % 12);
}

export type ChordKind =
	| "major"
	| "minor"
	| "dim"
	| "aug"
	| "sus2"
	| "sus4"
	| "maj7"
	| "dom7"
	| "min7"
	| "halfDim7"
	| "dim7"
	| "add9";
type Chord = { key: ChordKind; name: string; symbol: string; intervals: string[] };
const CHORDS: Chord[] = [
	{ key: "major", name: "major", symbol: "", intervals: ["P1", "M3", "P5"] },
	{ key: "minor", name: "minor", symbol: "m", intervals: ["P1", "m3", "P5"] },
	{ key: "dim", name: "diminished", symbol: "°", intervals: ["P1", "m3", "d5"] },
	{ key: "aug", name: "augmented", symbol: "+", intervals: ["P1", "M3", "A5"] },
	{ key: "sus2", name: "suspended second", symbol: "sus2", intervals: ["P1", "M2", "P5"] },
	{ key: "sus4", name: "suspended fourth", symbol: "sus4", intervals: ["P1", "P4", "P5"] },
	{ key: "maj7", name: "major seventh", symbol: "maj7", intervals: ["P1", "M3", "P5", "M7"] },
	{ key: "dom7", name: "dominant seventh", symbol: "7", intervals: ["P1", "M3", "P5", "m7"] },
	{ key: "min7", name: "minor seventh", symbol: "m7", intervals: ["P1", "m3", "P5", "m7"] },
	{
		key: "halfDim7",
		name: "half-diminished seventh",
		symbol: "ø7",
		intervals: ["P1", "m3", "d5", "m7"],
	},
	{ key: "dim7", name: "diminished seventh", symbol: "°7", intervals: ["P1", "m3", "d5", "d7"] },
	{ key: "add9", name: "added ninth", symbol: "add9", intervals: ["P1", "M3", "P5", "M9"] },
];
const MAJOR_CHORD: Chord = {
	key: "major",
	name: "major",
	symbol: "",
	intervals: ["P1", "M3", "P5"],
};
function chordOf(kind: string): Chord {
	return CHORDS.find((c) => c.key === kind) ?? MAJOR_CHORD;
}

// A note: its MIDI number, its name and its interval above the root.
type Note = { midi: number; name: string; interval: string };

// The notes of a chord: root (a name), kind, octave and inversion (how many of its lowest notes
// go up an octave), from the lowest.
function chordNotes(root: string, kind: string, octave: number, inversion: number): Note[] {
	const base = midiOf(pcOfName(root), octave);
	const intervals = chordOf(kind).intervals;
	const up = inversion % intervals.length;
	return intervals
		.map((interval, i) => ({
			midi: base + semisOf(interval) + (i < up ? 12 : 0),
			name: spell(root, interval),
			interval,
		}))
		.sort((a, b) => a.midi - b.midi);
}

// The chord kind whose intervals sound as the semitones do (whatever their spelling), or null.
function semisKey(list: Readonly<string[]>): string {
	const semis = list.map((i) => semisOf(i));
	return semis
		.filter((s, i) => semis.indexOf(s) === i)
		.sort((a, b) => a - b)
		.join(",");
}
function chordOfIntervals(intervals: Readonly<Pickable[]>): Chord | null {
	const want: string[] = ["P1"];
	for (const i of intervals) want.push(i);
	const key = semisKey(want);
	return CHORDS.find((c) => semisKey(c.intervals) === key) ?? null;
}

export type ScaleKind =
	| "major"
	| "minor"
	| "harmonicMinor"
	| "melodicMinor"
	| "dorian"
	| "phrygian"
	| "lydian"
	| "mixolydian"
	| "locrian"
	| "majorPentatonic"
	| "minorPentatonic"
	| "blues"
	| "wholeTone";
type Scale = { key: ScaleKind; name: string; intervals: string[] };
const SCALES: Scale[] = [
	{ key: "major", name: "major (Ionian)", intervals: ["P1", "M2", "M3", "P4", "P5", "M6", "M7"] },
	{
		key: "minor",
		name: "natural minor (Aeolian)",
		intervals: ["P1", "M2", "m3", "P4", "P5", "m6", "m7"],
	},
	{
		key: "harmonicMinor",
		name: "harmonic minor",
		intervals: ["P1", "M2", "m3", "P4", "P5", "m6", "M7"],
	},
	{
		key: "melodicMinor",
		name: "melodic minor",
		intervals: ["P1", "M2", "m3", "P4", "P5", "M6", "M7"],
	},
	{ key: "dorian", name: "Dorian", intervals: ["P1", "M2", "m3", "P4", "P5", "M6", "m7"] },
	{ key: "phrygian", name: "Phrygian", intervals: ["P1", "m2", "m3", "P4", "P5", "m6", "m7"] },
	{ key: "lydian", name: "Lydian", intervals: ["P1", "M2", "M3", "A4", "P5", "M6", "M7"] },
	{ key: "mixolydian", name: "Mixolydian", intervals: ["P1", "M2", "M3", "P4", "P5", "M6", "m7"] },
	{ key: "locrian", name: "Locrian", intervals: ["P1", "m2", "m3", "P4", "d5", "m6", "m7"] },
	{ key: "majorPentatonic", name: "major pentatonic", intervals: ["P1", "M2", "M3", "P5", "M6"] },
	{ key: "minorPentatonic", name: "minor pentatonic", intervals: ["P1", "m3", "P4", "P5", "m7"] },
	{ key: "blues", name: "blues", intervals: ["P1", "m3", "P4", "d5", "P5", "m7"] },
	{ key: "wholeTone", name: "whole tone", intervals: ["P1", "M2", "M3", "A4", "A5", "m7"] },
];
const MAJOR_SCALE: Scale = {
	key: "major",
	name: "major (Ionian)",
	intervals: ["P1", "M2", "M3", "P4", "P5", "M6", "M7"],
};
function scaleOfKind(kind: string): Scale {
	return SCALES.find((s) => s.key === kind) ?? MAJOR_SCALE;
}
function scaleOf(root: string, kind: string): string[] {
	return scaleOfKind(kind).intervals.map((i) => spell(root, i));
}
// The notes of a scale from the root up to the root an octave above.
function scaleNotes(root: string, kind: string, octave: number): Note[] {
	const base = midiOf(pcOfName(root), octave);
	return scaleOfKind(kind)
		.intervals.concat(["P8"])
		.map((interval) => ({ midi: base + semisOf(interval), name: spell(root, interval), interval }));
}

// The circle of fifths, clockwise from the top: each major key and its relative minor.
type Key = { major: string; minor: string };
const CIRCLE: Key[] = [
	{ major: "C", minor: "A" },
	{ major: "G", minor: "E" },
	{ major: "D", minor: "B" },
	{ major: "A", minor: "F♯" },
	{ major: "E", minor: "C♯" },
	{ major: "B", minor: "G♯" },
	{ major: "F♯", minor: "D♯" },
	{ major: "D♭", minor: "B♭" },
	{ major: "A♭", minor: "F" },
	{ major: "E♭", minor: "C" },
	{ major: "B♭", minor: "G" },
	{ major: "F", minor: "D" },
];
const C_KEY: Key = { major: "C", minor: "A" };
function keyAt(i: number): Key {
	return CIRCLE[i] ?? C_KEY;
}
const SHARP_ORDER = ["F♯", "C♯", "G♯", "D♯", "A♯", "E♯", "B♯"];
const FLAT_ORDER = ["B♭", "E♭", "A♭", "D♭", "G♭", "C♭", "F♭"];
function signatureOf(major: string): string[] {
	const notes = scaleOf(major, "major");
	const sharps = SHARP_ORDER.filter((n) => notes.includes(n));
	const flats = FLAT_ORDER.filter((n) => notes.includes(n));
	return sharps.length > 0 ? sharps : flats;
}
function signatureText(major: string): string {
	const sig = signatureOf(major);
	if (sig.length === 0) return "No sharps or flats";
	const kind = (sig[0] ?? "").endsWith("♯") ? "sharp" : "flat";
	return `${sig.length} ${kind}${sig.length === 1 ? "" : "s"}: ${sig.join(" ")}`;
}

export type SelectionKind = "note" | ChordKind;
const SELECTION_KINDS: SelectionKind[] = [
	"note",
	"major",
	"minor",
	"dim",
	"aug",
	"sus2",
	"sus4",
	"maj7",
	"dom7",
	"min7",
	"halfDim7",
	"dim7",
	"add9",
];
function selectionNotes(root: string, kind: string, octave: number): Note[] {
	return kind === "note"
		? [{ midi: midiOf(pcOfName(root), octave), name: root, interval: "P1" }]
		: chordNotes(root, kind, octave, 0);
}
function selectionSymbol(root: string, kind: string): string {
	return kind === "note" ? root : `${root}${chordOf(kind).symbol}`;
}
const OFFSET_NAMES = [
	"unison",
	"minor second",
	"major second",
	"minor third",
	"major third",
	"perfect fourth",
	"tritone",
	"perfect fifth",
	"minor sixth",
	"major sixth",
	"minor seventh",
	"major seventh",
	"octave",
];
function offsetText(semis: number): string {
	if (semis === 0) return "No offset";
	const n = Math.abs(semis);
	return `${semis > 0 ? "+" : "−"}${n} semitone${n === 1 ? "" : "s"}: a ${OFFSET_NAMES[n] ?? "undefined"} ${semis > 0 ? "up" : "down"}`;
}
type Moved = { root: string; notes: Note[] };
function offsetSelection(rootPc: number, kind: string, octave: number, semis: number): Moved {
	const midi = midiOf(rootPc, octave) + semis;
	const root = rootName(((midi % 12) + 12) % 12);
	return { root, notes: selectionNotes(root, kind, octaveOf(midi)) };
}

// ---------------------------------------------------------------------------------------------
// What the cards share (ui.js, ../common/card.js, ../common/ui.js).

const COLOR_ROOT = "#f59e0b";
const COLOR_NOTE = "#38bdf8";
const COLOR_OFFSET_ROOT = "#db2777";
const COLOR_OFFSET = "#f9a8d4";
const COLOR_BOTH = "#a78bfa";
type Paint = { name: string; hex: string };
const PALETTE: Paint[] = [
	{ name: "Amber", hex: COLOR_ROOT },
	{ name: "Sky", hex: COLOR_NOTE },
	{ name: "Pink", hex: COLOR_OFFSET },
	{ name: "Green", hex: "#4ade80" },
	{ name: "Violet", hex: COLOR_BOTH },
];
export type PaintName = "amber" | "sky" | "pink" | "green" | "violet";
function paintOf(name: string): string {
	return (PALETTE.find((pt) => pt.name.toLowerCase() === name) ?? { name: "", hex: COLOR_NOTE })
		.hex;
}

const NOTE = "text-xs opacity-80";
const BADGE = "badge badge-sm badge-soft font-semibold";
const SMALL_BUTTON = "btn btn-xs btn-ghost";
const INPUT = "input input-bordered input-sm w-full";
const FIELD_LABEL = "flex flex-col gap-1 text-xs opacity-80";
function cardClass(kind: string): string {
	return `${kind} flex flex-col gap-2 rounded-md border border-base-300 bg-base-100 p-3 text-sm`;
}
function cardHeader(
	badge: string,
	badgeClass: string,
	a: unknown,
	b: unknown,
	c: unknown,
): unknown {
	return header(
		{ class: "flex flex-wrap items-center gap-2" },
		span({ class: `${BADGE} ${badgeClass}` }, badge),
		a,
		b,
		c,
	);
}
function cardHeader2(badge: string, badgeClass: string, a: unknown, b: unknown): unknown {
	return header(
		{ class: "flex flex-wrap items-center gap-2" },
		span({ class: `${BADGE} ${badgeClass}` }, badge),
		a,
		b,
	);
}
function cardHeader1(badge: string, badgeClass: string, a: unknown): unknown {
	return header(
		{ class: "flex flex-wrap items-center gap-2" },
		span({ class: `${BADGE} ${badgeClass}` }, badge),
		a,
	);
}
function labeled(textContent: string, control: unknown): unknown {
	return label({ class: FIELD_LABEL }, textContent, control);
}
function numberInput(ariaLabel: string, name: string, handler: string): unknown {
	return input({
		type: "number",
		min: "0",
		step: "any",
		class: `${INPUT} tabular-nums `,
		"aria-label": ariaLabel,
		value: field(name),
		"on:input": send(handler, targetValue()),
	});
}
// A number typed in an input, or null when it isn't one (the field then keeps what it had).
function typedNumber(textValue: string): number | null {
	const n = Number(textValue);
	return textValue.trim() === "" || !Number.isFinite(n) ? null : n;
}
function between(n: number | null, lo: number, hi: number): boolean {
	return n !== null && Number.isInteger(n) && n >= lo && n <= hi;
}
// A row of buttons joined into one control, one per item of the query items ({ cls, pressed,
// ... }), each sending msg with its index.
function pickerRow(ariaLabel: string, items: string, msg: string, labelName: string): unknown {
	return div(
		{ class: "join flex w-full", role: "group", "aria-label": ariaLabel },
		each(
			field(items),
			button(
				{
					type: "button",
					class: field("cls"),
					"aria-pressed": field("pressed"),
					"on:click": send(msg, sourceKey()),
					title: field("title"),
				},
				field(labelName),
			),
		),
	);
}

// The swatches a palette offers to paint with.
const SWATCH = "size-5 cursor-pointer rounded-full border-2";
const SWATCH_PAINT = "border-base-content";
const SWATCH_OTHER = "border-transparent";
const PALETTE_CLASSES =
	"size-5 cursor-pointer rounded-full border-2 border-base-content border-transparent";
type Swatch = { name: string; style: string; cls: string; pressed: string };
function swatchesOf(paint: string): Swatch[] {
	return PALETTE.map((pt) => ({
		name: `Paint ${pt.name}`,
		style: `background:${pt.hex}`,
		cls: `${SWATCH} ${pt.hex === paint ? SWATCH_PAINT : SWATCH_OTHER}`,
		pressed: pt.hex === paint ? "true" : "false",
	}));
}
const palette = div(
	{ class: "flex items-center gap-1", role: "group", "aria-label": "Paint" },
	span({ class: NOTE }, "Paint"),
	each(
		field("swatches"),
		button({
			type: "button",
			class: field("cls"),
			style: field("style"),
			title: field("name"),
			"aria-label": field("name"),
			"aria-pressed": field("pressed"),
			"on:click": send("setPaint", sourceKey()),
		}),
	),
);

// A root's button, and its look: picked, with an accidental (dark) or without (light).
const ROOT_BUTTON = "btn btn-xs join-item flex-1 px-0";
const ROOT_PICKER_CLASSES =
	"btn btn-xs join-item flex-1 px-0 btn-primary btn-soft btn-neutral bg-base-100";
type RootButton = { name: string; cls: string; pressed: string };
function rootsOf(root: number): RootButton[] {
	return ROOT_NAMES.map((name, i) => {
		const look =
			i === root ? "btn-primary" : name.length > 1 ? "btn-soft btn-neutral" : "bg-base-100";
		return { name, cls: `${ROOT_BUTTON} ${look}`, pressed: i === root ? "true" : "false" };
	});
}
const rootPicker = div(
	{ class: "join flex w-full", role: "group", "aria-label": "Root" },
	each(
		field("roots"),
		button(
			{
				type: "button",
				class: field("cls"),
				"aria-pressed": field("pressed"),
				"on:click": send("setRoot", sourceKey()),
				title: "Root",
			},
			field("name"),
		),
	),
);
const octaveStepper = div(
	{ class: "ml-auto flex items-center gap-1", role: "group", "aria-label": "Octave" },
	span({ class: NOTE }, "Octave"),
	button(
		{
			type: "button",
			class: SMALL_BUTTON,
			title: "Octave down",
			"on:click": send("shiftOctave", -1),
		},
		"−",
	),
	span({ class: "font-mono tabular-nums" }, field("octave")),
	button(
		{ type: "button", class: SMALL_BUTTON, title: "Octave up", "on:click": send("shiftOctave", 1) },
		"+",
	),
);

// A card that shows its notes on a piano or a guitar's neck, as its toggle says.
export type Instrument = "piano" | "guitar";
const INSTRUMENTS: Instrument[] = ["piano", "guitar"];
const TOGGLE_BUTTON = "btn btn-xs join-item flex-1";
const TOGGLE_PICKED = "btn-primary";
const TOGGLE_OTHER = "bg-base-100";
const INSTRUMENT_TOGGLE_CLASSES = "btn btn-xs join-item flex-1 btn-primary bg-base-100";
type Toggle = { text: string; cls: string; pressed: string };
function togglesOf(instrument: Instrument): Toggle[] {
	return INSTRUMENTS.map((name) => ({
		text: name === "piano" ? "🎹 Piano" : "🎸 Guitar",
		cls: `${TOGGLE_BUTTON} ${name === instrument ? TOGGLE_PICKED : TOGGLE_OTHER}`,
		pressed: name === instrument ? "true" : "false",
	}));
}
const instrumentToggle = div(
	{ class: "join flex w-full", role: "group", "aria-label": "Instrument" },
	each(
		field("instrumentToggles"),
		button(
			{
				type: "button",
				class: field("cls"),
				"aria-pressed": field("pressed"),
				"on:click": send("setInstrument", sourceKey()),
			},
			field("text"),
		),
	),
);
const instrumentView = when(field("onPiano"), render(field("piano")), render(field("guitar")));

function pair(left: unknown, right: unknown): unknown {
	return div({ class: "grid grid-cols-2 items-center gap-2" }, left, right);
}
const CHIP =
	"inline-flex flex-1 items-baseline justify-center gap-1 rounded border border-base-300 px-1 text-sm";
const SELECT = "select select-bordered select-xs w-full";
function noteChips(warning: string, detail: string): unknown {
	return div(
		{ class: "music-notes flex flex-wrap items-center gap-1" },
		each(
			field("notes"),
			span(
				{ class: CHIP, title: field("about") },
				span({ class: "font-bold" }, field("name")),
				span({ class: "font-mono text-xs opacity-60" }, field(detail)),
			),
		),
		span({ class: "text-xs text-warning" }, field(warning)),
	);
}
function kindSelect(ariaLabel: string): unknown {
	return select(
		{
			class: SELECT,
			"aria-label": ariaLabel,
			value: field("kind"),
			"on:change": send("setKind", targetValue()),
		},
		each(field("kinds"), option({ value: field("key") }, field("text"))),
	);
}
type KindItem = { key: string; text: string };

// The marks of notes on a piano (by MIDI number) and on a guitar's neck (by pitch class, each
// once), the root in amber and the others in blue, as mark takes them.
type Marks = { marked: number[]; labels: string[]; colors: string[] };
function pitchClass(midi: number): number {
	return ((midi % 12) + 12) % 12;
}
function rootColors(notes: Readonly<Note[]>, root: string, other: string): string[] {
	return notes.map((n) => (n.interval === "P1" ? root : other));
}
function pianoMarks(notes: Readonly<Note[]>): Marks {
	return {
		marked: notes.map((n) => n.midi),
		labels: notes.map((n) => n.name),
		colors: rootColors(notes, COLOR_ROOT, COLOR_NOTE),
	};
}
function neckMarks(notes: Readonly<Note[]>): Marks {
	const pcs = notes.map((n) => pitchClass(n.midi));
	const once = notes.filter((n, i) => pcs.indexOf(pcs[i] ?? -1) === i);
	return {
		marked: once.map((n) => pitchClass(n.midi)),
		labels: once.map((n) => n.name),
		colors: rootColors(once, COLOR_ROOT, COLOR_NOTE),
	};
}
// The notes outside a piano's keys (lo to hi), said, or "".
type Range = { lo: number; hi: number };
function outsideText(keys: Readonly<Range>, notes: Readonly<Note[]>): string {
	const out = notes.filter((n) => n.midi < keys.lo || n.midi > keys.hi);
	return out.length === 0
		? ""
		: `${out.map((n) => `${n.name}${octaveOf(n.midi)}`).join(" ")} ${out.length === 1 ? "is" : "are"} off the keyboard: edit it to widen it or move it.`;
}

// What an agent marks an instrument with, by note names (checked as note names: every note of a
// list can't be constrained here, so a list with one that isn't marks nothing).
type Mark = { value: number; label: string; color: string };
function agentMarks(notes: Readonly<string[]>, color: string, byPc: boolean): Mark[] {
	return notes.map((t) => {
		const note = parseNoteName(t) ?? { name: "", pc: 0, octave: null };
		const value = byPc ? note.pc : midiOf(note.pc, note.octave ?? 4);
		return { value, label: note.name, color: paintOf(color) };
	});
}
function currentMarks(
	marked: Readonly<number[]>,
	labels: Readonly<string[]>,
	colors: Readonly<string[]>,
): Mark[] {
	return marked.map((value, i) => ({ value, label: labels[i] ?? "", color: colors[i] ?? "" }));
}
function addedMarks(current: Readonly<Mark[]>, added: Readonly<Mark[]>): Mark[] {
	return current.filter((m) => !added.some((a) => a.value === m.value)).concat(added);
}

// An agent tool that takes nothing.
const NO_PARAMS: string[] = [];
const MUSIC_PROMPT =
	"Name notes as C, F♯ or Bb (b and # work for ♭ and ♯). Explain the theory in plain words when you change something.";

// ---------------------------------------------------------------------------------------------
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
				labeled("Octaves", numberInput("Octaves", "octaves", "setOctaves")),
				labeled("Starts at octave", numberInput("Starts at octave", "startOctave", "setStart")),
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
			run(next, [notes, color]: [string[], PaintName]) {
				if (!notes.every((n) => isNoteName(n))) return;
				const marks = agentMarks(notes, color, false);
				next.marked = marks.map((m) => m.value);
				next.labels = marks.map((m) => m.label);
				next.colors = marks.map((m) => m.color);
			},
		},
		add_marks: {
			pure: true,
			run(next, [notes, color]: [string[], PaintName]) {
				if (!notes.every((n) => isNoteName(n))) return;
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

// ---------------------------------------------------------------------------------------------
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
				labeled("Start fret", numberInput("Start fret", "startFret", "setStartFret")),
				labeled("Frets shown", numberInput("Frets shown", "frets", "setFrets")),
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
			run(next, [notes, color]: [string[], PaintName]) {
				if (!notes.every((n) => isNoteName(n))) return;
				const marks = agentMarks(notes, color, true);
				next.marked = marks.map((m) => m.value);
				next.labels = marks.map((m) => m.label);
				next.colors = marks.map((m) => m.color);
			},
		},
		add_marks: {
			pure: true,
			run(next, [notes, color]: [string[], PaintName]) {
				if (!notes.every((n) => isNoteName(n))) return;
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

// ---------------------------------------------------------------------------------------------
// The note or chord selector, the offset selector and the explorer (select.js).

export type NoteChordSelector = {
	root: number;
	kind: SelectionKind;
	notes(octave: number): Note[];
	readonly roots: RootButton[];
	readonly rootName: string;
	readonly symbol: string;
	readonly kinds: KindItem[];
	readonly names: string;
};
export interface NoteChordSelectorNotifies {
	/** To what holds it: its root or kind changed. */
	selectionChanged(): void;
}

// Picks a root and a single note or a chord on it, and tells what holds it when that changes.
export const NoteChordSelector = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Note or chord",
			icon: "🎵",
			description: "Pick a note, or a chord on it.",
		},
		"https://tutuca.dev/meta/canvas": { width: 420 },
		"https://tutuca.dev/meta/classes": { classes: ROOT_PICKER_CLASSES },
	},
	defaults: { root: 0, kind: "note" },
	constraints: { root: { int: true, min: 0, max: 11 } },
	queries: {
		// Its notes, from the root in octave.
		notes(octave: number): Note[] {
			return selectionNotes(rootName(this.root), this.kind, octave);
		},
		get roots(): RootButton[] {
			return rootsOf(this.root);
		},
		get rootName(): string {
			return rootName(this.root);
		},
		get symbol(): string {
			return selectionSymbol(this.rootName, this.kind);
		},
		get kinds(): KindItem[] {
			return SELECTION_KINDS.map((key) => ({
				key,
				text: key === "note" ? "Single note" : `${chordOf(key).name} chord`,
			}));
		},
		get names(): string {
			return this.notes(4)
				.map((n) => n.name)
				.join(" ");
		},
	},
	view: div(
		{ class: "note-chord-selector flex flex-col gap-2" },
		rootPicker,
		pair(
			kindSelect("Note or chord"),
			span(
				{ class: "flex items-baseline gap-2" },
				span({ class: "font-bold" }, field("symbol")),
				span({ class: `${NOTE} font-mono` }, field("names")),
			),
		),
	),
	on: {
		setRoot: {
			constraints: { root: { int: true, min: 0, max: 11 } },
			run(next, [root]: [number], ctx) {
				next.root = root;
				ctx.notify("selectionChanged", []);
			},
		},
		setKind: {
			run(next, [kind]: [SelectionKind], ctx) {
				next.kind = kind;
				ctx.notify("selectionChanged", []);
			},
		},
	},
};

type Chip = { name: string; interval: string; style: string };
function chipsOf(notes: Readonly<Note[]>, root: string, other: string): Chip[] {
	return notes.map((n) => ({
		name: n.name,
		interval: n.interval,
		style: `background:${n.interval === "P1" ? root : other}`,
	}));
}
function chip(cls: string): unknown {
	return span(
		{ class: `${cls} flex items-center gap-1 rounded border border-base-300 px-2 py-0.5` },
		span({ class: "inline-block size-3 rounded-full", style: field("style") }),
		span({ class: "font-bold" }, field("name")),
		span({ class: "font-mono text-xs opacity-60" }, field("interval")),
	);
}
// The notes of a selection and of the same one offset, in octave.
type Offset = { base: Note[]; moved: Note[]; root: string };
function offsetNotes(root: number, kind: string, offset: number, octave: number): Offset {
	const moved = offsetSelection(root, kind, octave, offset);
	return {
		base: selectionNotes(rootName(root), kind, octave),
		moved: moved.notes,
		root: moved.root,
	};
}

export type OffsetSelector = {
	selector: NoteChordSelector;
	offset: number;
	notes(octave: number): Offset;
	readonly offsetText: string;
	readonly movedSymbol: string;
	readonly baseChips: Chip[];
	readonly movedChips: Chip[];
};
export interface OffsetSelectorNotifies {
	/** To what holds it: its offset changed. */
	selectionChanged(): void;
}

// A note or chord and an offset in semitones (-12 to 12) that moves it.
export const OffsetSelector = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Note and offset",
			icon: "↕️",
			description: "Pick a note or chord and move it by an interval with a slider.",
		},
		"https://tutuca.dev/meta/canvas": { width: 440 },
	},
	defaults: { offset: 0 },
	constraints: { offset: { int: true, min: -12, max: 12 } },
	queries: {
		notes(octave: number): Offset {
			return offsetNotes(this.selector.root, this.selector.kind, this.offset, octave);
		},
		get offsetText(): string {
			return offsetText(this.offset);
		},
		get movedSymbol(): string {
			return selectionSymbol(this.notes(4).root, this.selector.kind);
		},
		get baseChips(): Chip[] {
			return chipsOf(this.notes(4).base, COLOR_ROOT, COLOR_NOTE);
		},
		get movedChips(): Chip[] {
			return chipsOf(this.notes(4).moved, COLOR_OFFSET_ROOT, COLOR_OFFSET);
		},
	},
	view: div(
		{ class: "offset-selector flex flex-col gap-2" },
		render(field("selector")),
		label(
			{ class: "flex flex-col gap-1 text-xs" },
			span(
				span({ class: "opacity-80" }, "Interval offset: "),
				span({ class: "font-semibold" }, field("offsetText")),
			),
			input({
				type: "range",
				min: "-12",
				max: "12",
				step: "1",
				class: "range range-xs",
				"aria-label": "Interval offset",
				value: field("offset"),
				"on:input": send("setOffset", targetValue()),
			}),
		),
		div(
			{ class: "flex flex-wrap items-center gap-1 text-sm" },
			each(field("baseChips"), chip("offset-base")),
			span({ class: "px-1 opacity-60" }, "→"),
			each(field("movedChips"), chip("offset-moved")),
		),
	),
	on: {
		setOffset: {
			run(next, [textValue]: [string], ctx) {
				const n = Number(textValue);
				if (!Number.isInteger(n) || n < -12 || n > 12) return;
				next.offset = n;
				ctx.notify("selectionChanged", []);
			},
		},
	},
};

// The marks of base and moved notes, by MIDI number (a piano) or pitch class (a guitar): the
// base in amber (its root) and blue, the moved in dark and light pink, a note in both violet.
function offsetMarks(o: Readonly<Offset>, byPc: boolean): Marks {
	const keys: number[] = [];
	const labels: string[] = [];
	const colors: string[] = [];
	const bases: boolean[] = [];
	for (const n of o.base) {
		const key = byPc ? pitchClass(n.midi) : n.midi;
		if (!keys.includes(key)) {
			keys.push(key);
			labels.push(n.name);
			colors.push(n.interval === "P1" ? COLOR_ROOT : COLOR_NOTE);
			bases.push(true);
		}
	}
	for (const n of o.moved) {
		const key = byPc ? pitchClass(n.midi) : n.midi;
		const at = keys.indexOf(key);
		if (at < 0) {
			keys.push(key);
			labels.push(n.name);
			colors.push(n.interval === "P1" ? COLOR_OFFSET_ROOT : COLOR_OFFSET);
			bases.push(false);
		} else if (bases[at] === true) colors[at] = COLOR_BOTH;
	}
	return { marked: keys, labels, colors };
}
const OCTAVE = 4;

type LegendItem = { style: string; text: string };
function explorerView(): unknown {
	return div(
		{ class: cardClass("music-offset") },
		cardHeader1("Offset", "badge-secondary", span({ class: "font-bold" }, field("symbol"))),
		render(field("picker")),
		pair(
			instrumentToggle,
			div(
				{ class: "flex flex-wrap gap-2 text-xs" },
				each(
					field("legend"),
					span(
						{ class: "flex items-center gap-1" },
						span({ class: "inline-block size-3 rounded-full", style: field("style") }),
						field("text"),
					),
				),
			),
		),
		instrumentView,
		p({ class: NOTE }, "Edit it to set the piano's octaves or the neck's frets."),
	);
}

export type OffsetExplorer = {
	picker: OffsetSelector;
	instrument: Instrument;
	piano: Piano;
	guitar: GuitarNeck;
	readonly symbol: string;
	readonly onPiano: boolean;
	readonly instrumentToggles: Toggle[];
	readonly legend: LegendItem[];
};

// A note or chord and an offset, shown on a piano or a guitar's neck, as its toggle says.
export const OffsetExplorer = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Offset explorer",
			icon: "🎚️",
			description:
				"A note or chord and an interval offset, shown on a piano or a guitar in their colors.",
		},
		"https://tutuca.dev/meta/canvas": { width: 600 },
		"https://tutuca.dev/meta/classes": { classes: INSTRUMENT_TOGGLE_CLASSES },
	},
	defaults: { instrument: "piano" },
	queries: {
		get symbol(): string {
			return this.picker.selector.symbol;
		},
		get onPiano(): boolean {
			return this.instrument === "piano";
		},
		get instrumentToggles(): Toggle[] {
			return togglesOf(this.instrument);
		},
		get legend(): LegendItem[] {
			const kind = this.picker.selector.kind;
			const symbol = this.picker.selector.symbol;
			const moved = this.picker.movedSymbol;
			const items: LegendItem[] = [
				{ style: `background:${COLOR_ROOT}`, text: `${symbol} (root)` },
				{ style: `background:${COLOR_NOTE}`, text: kind === "note" ? "" : symbol },
				{ style: `background:${COLOR_OFFSET_ROOT}`, text: `${moved} (root)` },
				{ style: `background:${COLOR_OFFSET}`, text: kind === "note" ? "" : moved },
				{ style: `background:${COLOR_BOTH}`, text: "In both" },
			];
			return items.filter((i) => i.text !== "");
		},
	},
	view: explorerView(),
	views: { edit: explorerView() },
	on: {
		// What the picker tells when it changes: mark its notes again.
		selectionChanged: {
			run(next, []: [], ctx) {
				ctx.stopNext();
				const o = offsetNotes(
					this.picker.selector.root,
					this.picker.selector.kind,
					this.picker.offset,
					OCTAVE,
				);
				const onKeys = offsetMarks(o, false);
				const onNeck = offsetMarks(o, true);
				next.piano = tutuca.apply(this.piano, "mark", onKeys.marked, onKeys.labels, onKeys.colors);
				next.guitar = tutuca.apply(
					this.guitar,
					"mark",
					onNeck.marked,
					onNeck.labels,
					onNeck.colors,
				);
			},
		},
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
	},
};

// ---------------------------------------------------------------------------------------------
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
		cardHeader(
			"Intervals",
			"badge-secondary",
			span({ class: "font-bold text-lg", title: field("chordText") }, field("chordSymbol")),
			span({ class: NOTE }, field("chordName")),
			when(field("onPiano"), octaveStepper, ""),
		),
		rootPicker,
		pickerRow("Intervals", "pickable", "toggleInterval", "key"),
		pair(noteChips("outside", "interval"), instrumentToggle),
		instrumentView,
	);
}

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
			constraints: { root: { pattern: NOTE_PATTERN } },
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
		cardHeader(
			"Chord",
			"badge-primary",
			span({ class: "font-bold text-lg" }, field("symbol")),
			span({ class: NOTE }, field("chordName")),
			when(field("onPiano"), octaveStepper, ""),
		),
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
			constraints: { root: { pattern: NOTE_PATTERN }, inversion: { int: true, min: 0, max: 3 } },
			pre(prev, [root, kind, inversion]: [string, ChordKind, number]) {
				return inversion < chordOf(kind).intervals.length;
			},
			// index.js says why from the args ("a major chord has 3 notes, so inversions 0 to 2"):
			// a why here can only be a string, and the loader hands that to tutuca, which calls it.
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
		cardHeader2(
			"Scale",
			"badge-accent",
			span({ class: "font-bold text-lg" }, field("scaleName")),
			when(field("onPiano"), octaveStepper, ""),
		),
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
			constraints: { root: { pattern: NOTE_PATTERN } },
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
		cardHeader1("Circle of Fifths", "badge-accent", span({ class: "font-bold" }, field("keyName"))),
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
			constraints: { tonic: { pattern: NOTE_PATTERN } },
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
