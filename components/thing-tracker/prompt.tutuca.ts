// The value of one measurement, as the measurement wizard asks it (main) or as the event
// editor shows it (field): components/thing-tracker/prompt.js as a pure-tutuca module, with
// the measurements and their unit math (measure.js) as its constants and helpers.

import {
	button,
	div,
	each,
	field,
	h2,
	h3,
	input,
	label,
	p,
	send,
	targetValue,
	when,
} from "tutuca/view";
import type { Prompt as PromptInterface } from "./panels/measurement-wizard.tutuca.ts";

export type MeasurementId =
	| "duration"
	| "count"
	| "distance"
	| "weight"
	| "volume"
	| "temperature"
	| "energy"
	| "steps"
	| "rating";

/** A unit: base = value * factor + offset. */
export type Unit = {
	id: string;
	label: string;
	symbol: string;
	factor: number;
	precision: number;
	offset: number;
};
export type Measurement = {
	id: string;
	name: string;
	emoji: string;
	baseUnit: string;
	defaultUnit: string;
	units: Unit[];
	steps: number[];
	stepUnit: string;
};

function unit(id: string, name: string, symbol: string, factor: number, precision: number): Unit {
	return { id, label: name, symbol, factor, precision, offset: 0 };
}
function offsetUnit(
	id: string,
	name: string,
	symbol: string,
	factor: number,
	precision: number,
	offset: number,
): Unit {
	return { id, label: name, symbol, factor, precision, offset };
}

const DURATION: Measurement = {
	id: "duration",
	name: "Duration",
	emoji: "⏱️",
	baseUnit: "ms",
	defaultUnit: "min",
	units: [
		unit("ms", "milliseconds", "ms", 1, 0),
		unit("s", "seconds", "s", 1000, 0),
		unit("min", "minutes", "m", 60000, 0),
		unit("h", "hours", "h", 3600000, 2),
		unit("d", "days", "d", 86400000, 2),
	],
	steps: [1, 5, 10, 15, 30, 60],
	stepUnit: "min",
};
const ONE: Unit = unit("x", "times", "×", 1, 0);
const MEASUREMENTS: Measurement[] = [
	DURATION,
	{
		id: "count",
		name: "Count",
		emoji: "🔢",
		baseUnit: "x",
		defaultUnit: "x",
		units: [unit("x", "times", "×", 1, 0)],
		steps: [1, 2, 5, 10, 25, 100],
		stepUnit: "x",
	},
	{
		id: "distance",
		name: "Distance",
		emoji: "📏",
		baseUnit: "m",
		defaultUnit: "km",
		units: [
			unit("cm", "centimetres", "cm", 0.01, 1),
			unit("m", "metres", "m", 1, 1),
			unit("km", "kilometres", "km", 1000, 2),
			unit("in", "inches", "in", 0.0254, 1),
			unit("ft", "feet", "ft", 0.3048, 1),
			unit("yd", "yards", "yd", 0.9144, 1),
			unit("mi", "miles", "mi", 1609.344, 2),
		],
		steps: [0.1, 0.5, 1, 2, 5, 10],
		stepUnit: "km",
	},
	{
		id: "weight",
		name: "Weight",
		emoji: "⚖️",
		baseUnit: "g",
		defaultUnit: "kg",
		units: [
			unit("g", "grams", "g", 1, 0),
			unit("kg", "kilograms", "kg", 1000, 2),
			unit("oz", "ounces", "oz", 28.349523125, 1),
			unit("lb", "pounds", "lb", 453.59237, 2),
			unit("st", "stone", "st", 6350.29318, 2),
		],
		steps: [0.1, 0.5, 1, 2, 5, 10],
		stepUnit: "kg",
	},
	{
		id: "volume",
		name: "Volume",
		emoji: "🥤",
		baseUnit: "ml",
		defaultUnit: "ml",
		units: [
			unit("ml", "millilitres", "ml", 1, 0),
			unit("l", "litres", "l", 1000, 2),
			unit("floz", "fluid ounces (US)", "fl oz", 29.5735295625, 1),
			unit("cup", "cups (US)", "cup", 236.5882365, 2),
			unit("pt", "pints (US)", "pt", 473.176473, 2),
			unit("galuk", "gallons (UK)", "gal", 4546.09, 2),
		],
		steps: [50, 100, 250, 330, 500, 1000],
		stepUnit: "ml",
	},
	{
		id: "temperature",
		name: "Temperature",
		emoji: "🌡️",
		baseUnit: "c",
		defaultUnit: "c",
		units: [
			unit("c", "Celsius", "°C", 1, 1),
			offsetUnit("f", "Fahrenheit", "°F", 5 / 9, 1, -160 / 9),
			offsetUnit("k", "Kelvin", "K", 1, 1, -273.15),
		],
		steps: [0.1, 0.5, 1, 5],
		stepUnit: "c",
	},
	{
		id: "energy",
		name: "Energy",
		emoji: "🔥",
		baseUnit: "kcal",
		defaultUnit: "kcal",
		units: [
			unit("kcal", "kilocalories", "kcal", 1, 0),
			unit("kj", "kilojoules", "kJ", 0.239005736, 0),
		],
		steps: [10, 50, 100, 250, 500],
		stepUnit: "kcal",
	},
	{
		id: "steps",
		name: "Steps",
		emoji: "👣",
		baseUnit: "step",
		defaultUnit: "step",
		units: [unit("step", "steps", " steps", 1, 0)],
		steps: [100, 500, 1000, 2500, 5000],
		stepUnit: "step",
	},
	{
		id: "rating",
		name: "Rating",
		emoji: "⭐",
		baseUnit: "pt",
		defaultUnit: "pt",
		units: [unit("pt", "out of 10", "/10", 1, 1)],
		steps: [0.5, 1, 2],
		stepUnit: "pt",
	},
];

/** The measurement of an id; every MeasurementId has one. */
function measurementOf(id: string): Readonly<Measurement> {
	return MEASUREMENTS.find((m) => m.id === id) ?? DURATION;
}
function findUnit(units: Readonly<Unit[]>, id: string): Readonly<Unit> | undefined {
	return units.find((u) => u.id === id);
}
/** The first unit of a measurement; every one has one. */
function firstUnit(m: Readonly<Measurement>): Readonly<Unit> {
	return m.units[0] ?? ONE;
}
/** The symbol a unit shows, its label when it has none. */
function symbolOf(u: Readonly<Unit>): string {
	return u.symbol.trim() !== "" ? u.symbol.trim() : u.label;
}
function toBase(value: number, u: Readonly<Unit>): number {
	return value * u.factor + u.offset;
}
function fromBase(base: number, u: Readonly<Unit>): number {
	return (base - u.offset) / u.factor;
}
/** 10 ** precision for the precisions units have (pure-js leaves out **). */
function scaleOf(precision: number): number {
	return [1, 10, 100, 1000][precision] ?? 1;
}
function roundTo(value: number, precision: number): number {
	return Math.round(value * scaleOf(precision)) / scaleOf(precision);
}
function formatDurationMs(ms: number): string {
	if (ms <= 0) return "0m";
	const d = Math.floor(ms / 86400000);
	const h = Math.floor((ms % 86400000) / 3600000);
	const m = Math.floor((ms % 3600000) / 60000);
	const s = Math.round((ms % 60000) / 1000);
	if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
	if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
	if (m > 0) return s > 0 && m < 5 ? `${m}m ${s}s` : `${m}m`;
	return `${s}s`;
}
function formatMeasurement(
	m: Readonly<Measurement>,
	base: number,
	preferredUnitId: string,
): string {
	if (m.baseUnit === "ms") return formatDurationMs(base);
	const u = findUnit(m.units, preferredUnitId) ?? findUnit(m.units, m.defaultUnit) ?? firstUnit(m);
	return `${roundTo(fromBase(base, u), u.precision)}${u.symbol}`;
}
/** The values seen most often, ties to the smaller one. */
function commonValues(values: readonly number[]): number[] {
	const seen = values.filter((v, i) => values.indexOf(v) === i);
	const counted = seen.map((v) => ({ v, n: values.filter((w) => w === v).length }));
	return counted
		.sort((a, b) => (b.n !== a.n ? b.n - a.n : a.v - b.v))
		.slice(0, 6)
		.map((c) => c.v);
}
/** The text an input shows for base in unit u. */
function textIn(base: number, u: Readonly<Unit>): string {
	return String(roundTo(fromBase(base, u), u.precision));
}

const MUTED = "text-base-content/60";
const CHIP = "rounded-full border px-3 py-1.5 text-xs font-medium";
const CHIP_ON = `${CHIP} border-transparent bg-primary text-primary-content`;
const CHIP_OFF = `${CHIP} border-base-300 ${MUTED}`;
const UNIT_BTN = "rounded px-2 py-1 text-xs font-medium";
const UNIT_BTN_ON = `${UNIT_BTN} bg-primary text-primary-content`;
const UNIT_BTN_OFF = `${UNIT_BTN} bg-base-200 ${MUTED}`;
const USUAL_ON =
	"min-h-11 rounded-xl border border-transparent bg-primary px-4 text-sm font-medium tabular-nums text-primary-content";
const USUAL_OFF =
	"min-h-11 rounded-xl border border-base-300 px-4 text-sm font-medium tabular-nums";
const ADJUST =
	"flex min-h-12 items-center justify-center gap-1 rounded-xl border border-base-300 text-sm font-medium tabular-nums disabled:opacity-40";

export type UnitChip = {
	value: string;
	label: string;
	symbol: string;
	pill: string;
	button: string;
};
export type Usual = { value: string; label: string; cls: string };
export type Adjust = { value: string; label: string; aria: string; disabled: boolean };

export type Prompt = {
	measurementId: MeasurementId;
	unitId: string;
	base: number;
	text: string;
	history: number[];
	readonly measurement: Measurement;
	readonly unit: Unit;
	readonly heading: string;
	readonly name: string;
	readonly formatted: string;
	readonly hasValue: boolean;
	readonly hasUnits: boolean;
	readonly unitChips: UnitChip[];
	readonly usual: Usual[];
	readonly hasUsual: boolean;
	readonly stepUnit: Unit;
	readonly adjustTitle: string;
	readonly adjusts: Adjust[];
};

export const Prompt = {
	/** What the measurement wizard and the event editor hold it as. */
	implements: ["Prompt"],
	meta: {
		"https://tutuca.dev/meta/classes": {
			classes: `${CHIP_ON} ${CHIP_OFF} ${UNIT_BTN_ON} ${UNIT_BTN_OFF} ${USUAL_ON} ${USUAL_OFF}`,
		},
	},
	defaults: { measurementId: "duration", unitId: "", base: 0, text: "", history: [] },
	constraints: { base: { min: 0 } },
	queries: {
		get measurement(): Measurement {
			return measurementOf(this.measurementId);
		},
		get unit(): Unit {
			return findUnit(this.measurement.units, this.unitId) ?? firstUnit(this.measurement);
		},
		get heading(): string {
			return `${this.measurement.emoji} ${this.measurement.name}`;
		},
		get name(): string {
			return this.measurement.name;
		},
		get formatted(): string {
			return formatMeasurement(this.measurement, this.base, this.unit.id);
		},
		get hasValue(): boolean {
			return this.base > 0;
		},
		get hasUnits(): boolean {
			return this.measurement.units.length > 1;
		},
		get unitChips(): UnitChip[] {
			return this.measurement.units.map((u) => {
				const on = u.id === this.unit.id;
				return {
					value: u.id,
					label: u.label,
					symbol: symbolOf(u),
					pill: on ? CHIP_ON : CHIP_OFF,
					button: on ? UNIT_BTN_ON : UNIT_BTN_OFF,
				};
			});
		},
		get usual(): Usual[] {
			return commonValues(this.history).map((v) => ({
				value: String(v),
				label: formatMeasurement(this.measurement, v, this.unit.id),
				cls: v === this.base ? USUAL_ON : USUAL_OFF,
			}));
		},
		get hasUsual(): boolean {
			return this.history.length > 0;
		},
		get stepUnit(): Unit {
			return findUnit(this.measurement.units, this.measurement.stepUnit) ?? this.unit;
		},
		get adjustTitle(): string {
			return `Adjust (${symbolOf(this.stepUnit)})`;
		},
		get adjusts(): Adjust[] {
			const steps = this.measurement.steps;
			const name = this.stepUnit.label;
			const ups = steps.map((v) => ({
				value: String(v),
				label: `+${v}`,
				aria: `Add ${v} ${name}`,
				disabled: false,
			}));
			const downs = steps.map((v) => ({
				value: String(-v),
				label: `−${v}`,
				aria: `Subtract ${v} ${name}`,
				disabled: this.base <= 0,
			}));
			return ups.concat(downs);
		},
	},
	views: {
		main: div(
			{ class: "flex flex-col" },
			h2(
				{
					class:
						"mb-4 flex items-center justify-center gap-1.5 text-center text-base font-semibold",
				},
				field("heading"),
			),
			input({
				type: "number",
				inputmode: "decimal",
				min: "0",
				step: "any",
				class: "input mx-auto block h-16 w-44 text-center text-3xl font-semibold tabular-nums",
				"aria-label": field("name"),
				value: field("text"),
				"on:input": send("setText", targetValue()),
			}),
			p({ class: `mt-2 text-center text-sm ${MUTED}`, "aria-live": "polite" }, field("formatted")),
			when(
				field("hasUnits"),
				div(
					{ class: "mt-4 flex flex-wrap justify-center gap-1.5" },
					each(
						field("unitChips"),
						button(
							{
								class: field("pill"),
								value: field("value"),
								"on:click": send("setUnit", targetValue()),
							},
							field("label"),
						),
					),
				),
				"",
			),
			when(
				field("hasUsual"),
				div(
					{ class: "mt-6" },
					h3({ class: `mb-2 text-xs font-medium ${MUTED}` }, "Usual"),
					div(
						{ class: "flex flex-wrap gap-2" },
						each(
							field("usual"),
							button(
								{
									class: field("cls"),
									value: field("value"),
									"on:click": send("setBase", targetValue()),
								},
								field("label"),
							),
						),
					),
				),
				"",
			),
			div(
				{ class: "mt-6" },
				h3({ class: `mb-2 text-xs font-medium ${MUTED}` }, field("adjustTitle")),
				div(
					{ class: "grid grid-cols-3 gap-2" },
					each(
						field("adjusts"),
						button(
							{
								class: ADJUST,
								value: field("value"),
								disabled: field("disabled"),
								"aria-label": field("aria"),
								"on:click": send("adjust", targetValue()),
							},
							field("label"),
						),
					),
				),
			),
		),
		field: div(
			{ class: "flex flex-col gap-1.5" },
			label({ class: "text-sm font-medium" }, field("name")),
			div(
				{ class: "flex items-start gap-2" },
				input({
					type: "number",
					inputmode: "decimal",
					min: "0",
					step: "any",
					placeholder: "0",
					class: "input input-sm w-24 tabular-nums",
					"aria-label": field("name"),
					value: field("text"),
					"on:input": send("setText", targetValue()),
				}),
				div(
					{ class: "flex max-h-20 flex-wrap gap-1 overflow-y-auto" },
					each(
						field("unitChips"),
						button(
							{
								class: field("button"),
								value: field("value"),
								"on:click": send("setUnit", targetValue()),
							},
							field("symbol"),
						),
					),
				),
			),
			when(
				field("hasValue"),
				p({ class: `text-xs tabular-nums ${MUTED}` }, field("formatted")),
				"",
			),
		),
	},
	on: {
		setText: {
			run(next, [text]: [string]) {
				next.text = text;
				const n = Number.parseFloat(text);
				next.base = text.trim() === "" || Number.isNaN(n) ? 0 : Math.max(0, toBase(n, this.unit));
			},
		},
		/** Shows the same value in another unit. */
		setUnit: {
			run(next, [unitId]: [string]) {
				const u = findUnit(this.measurement.units, unitId);
				if (u === undefined) return;
				next.unitId = u.id;
				next.text = this.base > 0 || this.text !== "" ? textIn(this.base, u) : "";
			},
		},
		setBase: {
			run(next, [value]: [string]) {
				const base = Number(value);
				if (!Number.isFinite(base) || base < 0) return;
				next.base = base;
				next.text = textIn(base, this.unit);
			},
		},
		adjust: {
			run(next, [value]: [string]) {
				const steps = Number(value);
				if (!Number.isFinite(steps)) return;
				const base = Math.max(0, this.base + steps * this.stepUnit.factor);
				next.base = base;
				next.text = textIn(base, this.unit);
			},
		},
	},
};

export const register = { Prompt: "Prompt" };
