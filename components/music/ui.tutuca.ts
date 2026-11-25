// components/music/ui.js as a pure-tutuca module of helpers: what the music cards share (the
// palette, the root picker, the octave stepper, the instrument toggle, marking notes). The card
// chrome is ../common/card.tutuca.ts's.

import {
	button,
	div,
	each,
	field,
	option,
	render,
	select,
	send,
	sourceKey,
	span,
	targetValue,
	when,
} from "tutuca/view";
import { SMALL_BUTTON } from "../common/card.tutuca.ts";
import type { Note } from "./theory.tutuca.ts";
import { midiOf, octaveOf, parseNoteName, ROOT_NAMES } from "./theory.tutuca.ts";

// What the cards share (ui.js, ../common/card.js, ../common/ui.js).

export const COLOR_ROOT = "#f59e0b";
export const COLOR_NOTE = "#38bdf8";
export const COLOR_OFFSET_ROOT = "#db2777";
export const COLOR_OFFSET = "#f9a8d4";
export const COLOR_BOTH = "#a78bfa";
type Paint = { name: string; hex: string };
export const PALETTE: Paint[] = [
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

export const NOTE = "text-xs opacity-80";
// A number typed in an input, or null when it isn't one (the field then keeps what it had).
export function between(n: number | null, lo: number, hi: number): boolean {
	return n !== null && Number.isInteger(n) && n >= lo && n <= hi;
}
// A row of buttons joined into one control, one per item of the query items ({ cls, pressed,
// ... }), each sending msg with its index.
export function pickerRow(
	ariaLabel: string,
	items: string,
	msg: string,
	labelName: string,
): unknown {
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
export const PALETTE_CLASSES =
	"size-5 cursor-pointer rounded-full border-2 border-base-content border-transparent";
export type Swatch = { name: string; style: string; cls: string; pressed: string };
export function swatchesOf(paint: string): Swatch[] {
	return PALETTE.map((pt) => ({
		name: `Paint ${pt.name}`,
		style: `background:${pt.hex}`,
		cls: `${SWATCH} ${pt.hex === paint ? SWATCH_PAINT : SWATCH_OTHER}`,
		pressed: pt.hex === paint ? "true" : "false",
	}));
}
export const palette = div(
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
export const ROOT_PICKER_CLASSES =
	"btn btn-xs join-item flex-1 px-0 btn-primary btn-soft btn-neutral bg-base-100";
export type RootButton = { name: string; cls: string; pressed: string };
export function rootsOf(root: number): RootButton[] {
	return ROOT_NAMES.map((name, i) => {
		const look =
			i === root ? "btn-primary" : name.length > 1 ? "btn-soft btn-neutral" : "bg-base-100";
		return { name, cls: `${ROOT_BUTTON} ${look}`, pressed: i === root ? "true" : "false" };
	});
}
export const rootPicker = div(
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
export const octaveStepper = div(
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
export const INSTRUMENTS: Instrument[] = ["piano", "guitar"];
export const TOGGLE_BUTTON = "btn btn-xs join-item flex-1";
export const TOGGLE_PICKED = "btn-primary";
export const TOGGLE_OTHER = "bg-base-100";
export const INSTRUMENT_TOGGLE_CLASSES = "btn btn-xs join-item flex-1 btn-primary bg-base-100";
export type Toggle = { text: string; cls: string; pressed: string };
export function togglesOf(instrument: Instrument): Toggle[] {
	return INSTRUMENTS.map((name) => ({
		text: name === "piano" ? "🎹 Piano" : "🎸 Guitar",
		cls: `${TOGGLE_BUTTON} ${name === instrument ? TOGGLE_PICKED : TOGGLE_OTHER}`,
		pressed: name === instrument ? "true" : "false",
	}));
}
export const instrumentToggle = div(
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
export const instrumentView = when(
	field("onPiano"),
	render(field("piano")),
	render(field("guitar")),
);

export function pair(left: unknown, right: unknown): unknown {
	return div({ class: "grid grid-cols-2 items-center gap-2" }, left, right);
}
const CHIP =
	"inline-flex flex-1 items-baseline justify-center gap-1 rounded border border-base-300 px-1 text-sm";
const SELECT = "select select-bordered select-xs w-full";
export function noteChips(warning: string, detail: string): unknown {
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
export function kindSelect(ariaLabel: string): unknown {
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
export type KindItem = { key: string; text: string };

// The marks of notes on a piano (by MIDI number) and on a guitar's neck (by pitch class, each
// once), the root in amber and the others in blue, as mark takes them.
export type Marks = { marked: number[]; labels: string[]; colors: string[] };
export function pitchClass(midi: number): number {
	return ((midi % 12) + 12) % 12;
}
function rootColors(notes: Readonly<Note[]>, root: string, other: string): string[] {
	return notes.map((n) => (n.interval === "P1" ? root : other));
}
export function pianoMarks(notes: Readonly<Note[]>): Marks {
	return {
		marked: notes.map((n) => n.midi),
		labels: notes.map((n) => n.name),
		colors: rootColors(notes, COLOR_ROOT, COLOR_NOTE),
	};
}
export function neckMarks(notes: Readonly<Note[]>): Marks {
	const pcs = notes.map((n) => pitchClass(n.midi));
	const once = notes.filter((n, i) => pcs.indexOf(pcs[i] ?? -1) === i);
	return {
		marked: once.map((n) => pitchClass(n.midi)),
		labels: once.map((n) => n.name),
		colors: rootColors(once, COLOR_ROOT, COLOR_NOTE),
	};
}
// The notes outside a piano's keys (lo to hi), said, or "".
export type Range = { lo: number; hi: number };
export function outsideText(keys: Readonly<Range>, notes: Readonly<Note[]>): string {
	const out = notes.filter((n) => n.midi < keys.lo || n.midi > keys.hi);
	return out.length === 0
		? ""
		: `${out.map((n) => `${n.name}${octaveOf(n.midi)}`).join(" ")} ${out.length === 1 ? "is" : "are"} off the keyboard: edit it to widen it or move it.`;
}

// What an agent marks an instrument with, by note names (each checked as one by the message's
// constraints: { items: { check: "noteName" } }).
type Mark = { value: number; label: string; color: string };
export function agentMarks(notes: Readonly<string[]>, color: string, byPc: boolean): Mark[] {
	return notes.map((t) => {
		const note = parseNoteName(t) ?? { name: "", pc: 0, octave: null };
		const value = byPc ? note.pc : midiOf(note.pc, note.octave ?? 4);
		return { value, label: note.name, color: paintOf(color) };
	});
}
export function currentMarks(
	marked: Readonly<number[]>,
	labels: Readonly<string[]>,
	colors: Readonly<string[]>,
): Mark[] {
	return marked.map((value, i) => ({ value, label: labels[i] ?? "", color: colors[i] ?? "" }));
}
export function addedMarks(current: Readonly<Mark[]>, added: Readonly<Mark[]>): Mark[] {
	return current.filter((m) => !added.some((a) => a.value === m.value)).concat(added);
}

// An agent tool that takes nothing.
export const NO_PARAMS: string[] = [];
export const MUSIC_PROMPT =
	"Name notes as C, F♯ or Bb (b and # work for ♭ and ♯). Explain the theory in plain words when you change something.";
