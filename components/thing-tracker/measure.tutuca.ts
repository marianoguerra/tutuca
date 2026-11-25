// The built-in measurements and their unit math (components/thing-tracker/measure.js), for the
// ports to import for their values: the prompt and the thing editor. Values are stored in a
// measurement's base unit; a unit converts with base = value * factor + offset (0 when JS's
// unit has none). findMeasurement takes the id only: every port looks in MEASUREMENTS.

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

function makeUnit(
	id: string,
	name: string,
	symbol: string,
	factor: number,
	precision: number,
): Unit {
	return { id, label: name, symbol, factor, precision, offset: 0 };
}
function makeOffsetUnit(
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
		makeUnit("ms", "milliseconds", "ms", 1, 0),
		makeUnit("s", "seconds", "s", 1000, 0),
		makeUnit("min", "minutes", "m", 60000, 0),
		makeUnit("h", "hours", "h", 3600000, 2),
		makeUnit("d", "days", "d", 86400000, 2),
	],
	steps: [1, 5, 10, 15, 30, 60],
	stepUnit: "min",
};
const ONE: Unit = makeUnit("x", "times", "×", 1, 0);
export const MEASUREMENTS: Measurement[] = [
	DURATION,
	{
		id: "count",
		name: "Count",
		emoji: "🔢",
		baseUnit: "x",
		defaultUnit: "x",
		units: [makeUnit("x", "times", "×", 1, 0)],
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
			makeUnit("cm", "centimetres", "cm", 0.01, 1),
			makeUnit("m", "metres", "m", 1, 1),
			makeUnit("km", "kilometres", "km", 1000, 2),
			makeUnit("in", "inches", "in", 0.0254, 1),
			makeUnit("ft", "feet", "ft", 0.3048, 1),
			makeUnit("yd", "yards", "yd", 0.9144, 1),
			makeUnit("mi", "miles", "mi", 1609.344, 2),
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
			makeUnit("g", "grams", "g", 1, 0),
			makeUnit("kg", "kilograms", "kg", 1000, 2),
			makeUnit("oz", "ounces", "oz", 28.349523125, 1),
			makeUnit("lb", "pounds", "lb", 453.59237, 2),
			makeUnit("st", "stone", "st", 6350.29318, 2),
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
			makeUnit("ml", "millilitres", "ml", 1, 0),
			makeUnit("l", "litres", "l", 1000, 2),
			makeUnit("floz", "fluid ounces (US)", "fl oz", 29.5735295625, 1),
			makeUnit("cup", "cups (US)", "cup", 236.5882365, 2),
			makeUnit("pt", "pints (US)", "pt", 473.176473, 2),
			makeUnit("galuk", "gallons (UK)", "gal", 4546.09, 2),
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
			makeUnit("c", "Celsius", "°C", 1, 1),
			makeOffsetUnit("f", "Fahrenheit", "°F", 5 / 9, 1, -160 / 9),
			makeOffsetUnit("k", "Kelvin", "K", 1, 1, -273.15),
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
			makeUnit("kcal", "kilocalories", "kcal", 1, 0),
			makeUnit("kj", "kilojoules", "kJ", 0.239005736, 0),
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
		units: [makeUnit("step", "steps", " steps", 1, 0)],
		steps: [100, 500, 1000, 2500, 5000],
		stepUnit: "step",
	},
	{
		id: "rating",
		name: "Rating",
		emoji: "⭐",
		baseUnit: "pt",
		defaultUnit: "pt",
		units: [makeUnit("pt", "out of 10", "/10", 1, 1)],
		steps: [0.5, 1, 2],
		stepUnit: "pt",
	},
];

/** The measurement of an id; every MeasurementId has one. */
export function measurementOf(id: string): Readonly<Measurement> {
	return MEASUREMENTS.find((m) => m.id === id) ?? DURATION;
}
export function findUnit(units: Readonly<Unit[]>, id: string): Readonly<Unit> | undefined {
	return units.find((u) => u.id === id);
}
/** The first unit of a measurement; every one has one. */
export function firstUnit(m: Readonly<Measurement>): Readonly<Unit> {
	return m.units[0] ?? ONE;
}
/** The symbol a unit shows, its label when it has none. */
export function symbolOf(u: Readonly<Unit>): string {
	return u.symbol.trim() !== "" ? u.symbol.trim() : u.label;
}
export function toBase(value: number, u: Readonly<Unit>): number {
	return value * u.factor + u.offset;
}
export function fromBase(base: number, u: Readonly<Unit>): number {
	return (base - u.offset) / u.factor;
}
/** 10 ** precision for the precisions units have (pure-js leaves out **). */
export function scaleOf(precision: number): number {
	return [1, 10, 100, 1000][precision] ?? 1;
}
export function roundTo(value: number, precision: number): number {
	return Math.round(value * scaleOf(precision)) / scaleOf(precision);
}
export function formatDurationMs(ms: number): string {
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
export function formatMeasurement(
	m: Readonly<Measurement>,
	base: number,
	preferredUnitId: string,
): string {
	if (m.baseUnit === "ms") return formatDurationMs(base);
	const u = findUnit(m.units, preferredUnitId) ?? findUnit(m.units, m.defaultUnit) ?? firstUnit(m);
	return `${roundTo(fromBase(base, u), u.precision)}${u.symbol}`;
}
/** The values seen most often, ties to the smaller one. */
export function commonValues(values: readonly number[]): number[] {
	const seen = values.filter((v, i) => values.indexOf(v) === i);
	const counted = seen.map((v) => ({ v, n: values.filter((w) => w === v).length }));
	return counted
		.sort((a, b) => (b.n !== a.n ? b.n - a.n : a.v - b.v))
		.slice(0, 6)
		.map((c) => c.v);
}
/** The text an input shows for base in unit u. */
export function textIn(base: number, u: Readonly<Unit>): string {
	return String(roundTo(fromBase(base, u), u.precision));
}

/** The measurement of id, if there is one (measure.js's findMeasurement(MEASUREMENTS, id)). */
export function findMeasurement(id: string): Readonly<Measurement> | undefined {
	return MEASUREMENTS.find((m) => m.id === id);
}
