// The value of one measurement, as the measurement wizard asks it (main) or as the event
// editor shows it (field): components/thing-tracker/prompt.js as a pure-tutuca module. The
// measurements and their unit math are measure.tutuca.ts's.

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
import { MUTED } from "./common.tutuca.ts";
import {
	commonValues,
	findUnit,
	firstUnit,
	formatMeasurement,
	measurementOf,
	symbolOf,
	textIn,
	toBase,
} from "./measure.tutuca.ts";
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
