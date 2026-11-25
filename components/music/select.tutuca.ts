// components/music/select.js as a pure-tutuca module: the note or chord selector, the offset
// selector and the explorer that shows both on a piano or a guitar's neck.

import { div, each, field, input, label, p, render, send, span, targetValue } from "tutuca/view";
import { cardClass, cardHeader } from "../common/card.tutuca.ts";
import type { GuitarNeck } from "./guitar.tutuca.ts";
import type { Piano } from "./piano.tutuca.ts";
import {
	chordOf,
	offsetSelection,
	offsetText,
	rootName,
	SELECTION_KINDS,
	selectionNotes,
	selectionSymbol,
} from "./theory.tutuca.ts";
import type { KindItem, Marks, PaintName, Range, Swatch } from "./ui.tutuca.ts";
import {
	COLOR_BOTH,
	COLOR_NOTE,
	COLOR_OFFSET,
	COLOR_OFFSET_ROOT,
	COLOR_ROOT,
	INSTRUMENT_TOGGLE_CLASSES,
	INSTRUMENTS,
	instrumentToggle,
	instrumentView,
	kindSelect,
	NOTE,
	pair,
	pitchClass,
	ROOT_PICKER_CLASSES,
	rootPicker,
	rootsOf,
	togglesOf,
} from "./ui.tutuca.ts";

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
		cardHeader("Offset", "badge-secondary", [span({ class: "font-bold" }, field("symbol"))]),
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
