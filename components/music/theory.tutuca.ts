// components/music/theory.js as a pure-tutuca module of helpers: pitch classes, notes,
// intervals, chords, scales and the circle of fifths, for the music cards.

// Theory (theory.js): a pitch class is 0 (C) to 11 (B), a note a MIDI number (60 is middle C),
// an interval a name (P5, m3) with its semitones and how many letters it spans.

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const SHARP_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
export const ROOT_NAMES = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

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
export function pcOfName(name: string): number {
	return pcOf(parse(name));
}
export function sharpName(pc: number): string {
	return SHARP_NAMES[pc] ?? "undefined";
}
export function rootName(pc: number): string {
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
export function parseNoteName(raw: string): NoteName | null {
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
export function isNoteName(raw: string): boolean {
	return parseNoteName(raw) !== null;
}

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
export function intervalOf(key: string): Interval {
	return INTERVALS.find((i) => i.key === key) ?? UNISON;
}
export function semisOf(key: string): number {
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
export const PICKABLE: Pickable[] = [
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
export function sortPickable(names: Readonly<Pickable[]>): Pickable[] {
	return names.slice().sort((a, b) => semisOf(a) - semisOf(b));
}

// The note interval above the note named root, spelled.
export function spell(root: string, interval: string): string {
	const r = parse(root);
	const iv = intervalOf(interval);
	const letter = (r.letter + iv.steps) % 7;
	const want = (pcOf(r) + iv.semis) % 12;
	const raw = (want - (NATURAL[letter] ?? 0) + 12) % 12;
	return nameOf({ letter, accidental: raw > 6 ? raw - 12 : raw });
}

export function midiOf(pc: number, octave: number): number {
	return 12 * (octave + 1) + pc;
}
export function octaveOf(midi: number): number {
	return Math.floor(midi / 12) - 1;
}
export function midiName(midi: number): string {
	return `${sharpName(midi % 12)}${octaveOf(midi)}`;
}
export function isBlack(midi: number): boolean {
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
export const CHORDS: Chord[] = [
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
export function chordOf(kind: string): Chord {
	return CHORDS.find((c) => c.key === kind) ?? MAJOR_CHORD;
}

// A note: its MIDI number, its name and its interval above the root.
export type Note = { midi: number; name: string; interval: string };

// The notes of a chord: root (a name), kind, octave and inversion (how many of its lowest notes
// go up an octave), from the lowest.
export function chordNotes(root: string, kind: string, octave: number, inversion: number): Note[] {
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
export function chordOfIntervals(intervals: Readonly<Pickable[]>): Chord | null {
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
export const SCALES: Scale[] = [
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
export function scaleOfKind(kind: string): Scale {
	return SCALES.find((s) => s.key === kind) ?? MAJOR_SCALE;
}
export function scaleOf(root: string, kind: string): string[] {
	return scaleOfKind(kind).intervals.map((i) => spell(root, i));
}
// The notes of a scale from the root up to the root an octave above.
export function scaleNotes(root: string, kind: string, octave: number): Note[] {
	const base = midiOf(pcOfName(root), octave);
	return scaleOfKind(kind)
		.intervals.concat(["P8"])
		.map((interval) => ({ midi: base + semisOf(interval), name: spell(root, interval), interval }));
}

// The circle of fifths, clockwise from the top: each major key and its relative minor.
type Key = { major: string; minor: string };
export const CIRCLE: Key[] = [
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
export function keyAt(i: number): Key {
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
export function signatureText(major: string): string {
	const sig = signatureOf(major);
	if (sig.length === 0) return "No sharps or flats";
	const kind = (sig[0] ?? "").endsWith("♯") ? "sharp" : "flat";
	return `${sig.length} ${kind}${sig.length === 1 ? "" : "s"}: ${sig.join(" ")}`;
}

export type SelectionKind = "note" | ChordKind;
export const SELECTION_KINDS: SelectionKind[] = [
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
export function selectionNotes(root: string, kind: string, octave: number): Note[] {
	return kind === "note"
		? [{ midi: midiOf(pcOfName(root), octave), name: root, interval: "P1" }]
		: chordNotes(root, kind, octave, 0);
}
export function selectionSymbol(root: string, kind: string): string {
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
export function offsetText(semis: number): string {
	if (semis === 0) return "No offset";
	const n = Math.abs(semis);
	return `${semis > 0 ? "+" : "−"}${n} semitone${n === 1 ? "" : "s"}: a ${OFFSET_NAMES[n] ?? "undefined"} ${semis > 0 ? "up" : "down"}`;
}
type Moved = { root: string; notes: Note[] };
export function offsetSelection(
	rootPc: number,
	kind: string,
	octave: number,
	semis: number,
): Moved {
	const midi = midiOf(rootPc, octave) + semis;
	const root = rootName(((midi % 12) + 12) % 12);
	return { root, notes: selectionNotes(root, kind, octaveOf(midi)) };
}
