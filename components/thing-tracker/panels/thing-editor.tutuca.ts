// Creates or edits a thing in steps: name and emoji, what to record, notes
// (components/thing-tracker/panels/thing-editor.js as a pure-tutuca module). The panel's chrome
// and closing messages (panel.js) and the measurements it offers (measure.js) are this
// module's own: component modules share only types.

import {
	button,
	div,
	each,
	eventKey,
	field,
	footer,
	h2,
	header,
	input,
	label,
	li,
	p,
	render,
	send,
	sourceKey,
	span,
	targetValue,
	textarea,
	ul,
	when,
} from "tutuca/view";
import type { EmojiPicker } from "./tag-editor.tutuca.ts";

const MUTED = "text-base-content/60";
const STEPS: string[] = ["Name & emoji", "What to record", "Notes"];
const UNIT_ON =
	"rounded-full border border-transparent bg-primary px-2 py-0.5 text-[0.6875rem] font-medium text-primary-content";
const UNIT_OFF = `rounded-full border border-base-300 px-2 py-0.5 text-[0.6875rem] font-medium ${MUTED}`;

/** A measurement as the editor offers it (measure.js's MEASUREMENTS, the ids and labels). */
export type UnitName = { id: string; label: string };
export type MeasurementName = {
	id: string;
	name: string;
	emoji: string;
	defaultUnit: string;
	units: UnitName[];
};

function u(id: string, name: string): UnitName {
	return { id, label: name };
}
const MEASUREMENTS: MeasurementName[] = [
	{
		id: "duration",
		name: "Duration",
		emoji: "⏱️",
		defaultUnit: "min",
		units: [
			u("ms", "milliseconds"),
			u("s", "seconds"),
			u("min", "minutes"),
			u("h", "hours"),
			u("d", "days"),
		],
	},
	{ id: "count", name: "Count", emoji: "🔢", defaultUnit: "x", units: [u("x", "times")] },
	{
		id: "distance",
		name: "Distance",
		emoji: "📏",
		defaultUnit: "km",
		units: [
			u("cm", "centimetres"),
			u("m", "metres"),
			u("km", "kilometres"),
			u("in", "inches"),
			u("ft", "feet"),
			u("yd", "yards"),
			u("mi", "miles"),
		],
	},
	{
		id: "weight",
		name: "Weight",
		emoji: "⚖️",
		defaultUnit: "kg",
		units: [
			u("g", "grams"),
			u("kg", "kilograms"),
			u("oz", "ounces"),
			u("lb", "pounds"),
			u("st", "stone"),
		],
	},
	{
		id: "volume",
		name: "Volume",
		emoji: "🥤",
		defaultUnit: "ml",
		units: [
			u("ml", "millilitres"),
			u("l", "litres"),
			u("floz", "fluid ounces (US)"),
			u("cup", "cups (US)"),
			u("pt", "pints (US)"),
			u("galuk", "gallons (UK)"),
		],
	},
	{
		id: "temperature",
		name: "Temperature",
		emoji: "🌡️",
		defaultUnit: "c",
		units: [u("c", "Celsius"), u("f", "Fahrenheit"), u("k", "Kelvin")],
	},
	{
		id: "energy",
		name: "Energy",
		emoji: "🔥",
		defaultUnit: "kcal",
		units: [u("kcal", "kilocalories"), u("kj", "kilojoules")],
	},
	{ id: "steps", name: "Steps", emoji: "👣", defaultUnit: "step", units: [u("step", "steps")] },
	{ id: "rating", name: "Rating", emoji: "⭐", defaultUnit: "pt", units: [u("pt", "out of 10")] },
];
/** By name, as localeCompare orders these: their names are capitalized ASCII words. */
const BY_NAME: MeasurementName[] = MEASUREMENTS.slice().sort((a, b) =>
	a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
);

function findMeasurement(id: string): Readonly<MeasurementName> | undefined {
	return MEASUREMENTS.find((m) => m.id === id);
}

/** The chrome of a full screen panel (panel.js); progress "" for none. */
function panel(
	title: unknown,
	description: unknown,
	extra: unknown,
	progress: unknown,
	body: unknown,
	foot: unknown[],
): unknown {
	return div(
		{
			class: "absolute inset-0 z-40 flex flex-col bg-base-100",
			role: "dialog",
			"aria-modal": "true",
			"on:keydown": send("key", eventKey()),
		},
		header(
			{ class: "shrink-0 border-b border-base-300 pt-2 pb-2" },
			div(
				{ class: "mx-auto flex max-w-2xl items-center gap-2 px-3" },
				button(
					{
						class: "btn btn-ghost btn-square",
						"aria-label": "Close",
						"on:click": send("requestClose"),
					},
					"✕",
				),
				div(
					{ class: "min-w-0 flex-1" },
					div({ class: "truncate text-sm font-medium" }, title),
					when(description, div({ class: `truncate text-xs ${MUTED}` }, description), ""),
				),
				extra,
			),
		),
		progress === ""
			? ""
			: div(
					{ class: "h-0.5 bg-base-200" },
					div({ class: "h-full bg-primary transition-all", style: progress }),
				),
		div(
			{ class: "min-h-0 flex-1 overflow-y-auto overscroll-contain" },
			div({ class: "mx-auto max-w-2xl px-4 py-4" }, body),
		),
		footer(
			{ class: "shrink-0 border-t border-base-300 pt-3 pb-3" },
			div({ class: "mx-auto flex max-w-2xl gap-2 px-4" }, ...foot),
		),
		when(
			field("confirming"),
			div(
				{ class: "absolute inset-0 z-50 flex items-center justify-center bg-black/50 p-4" },
				div(
					{
						class:
							"grid w-full max-w-xs gap-4 rounded-lg border border-base-300 bg-base-100 p-6 shadow-lg",
						role: "alertdialog",
					},
					div(
						{ class: "flex flex-col gap-2" },
						h2({ class: "text-lg leading-none font-semibold" }, field("confirmTitle")),
						p({ class: `text-sm ${MUTED}` }, field("confirmText")),
					),
					div(
						{ class: "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end" },
						button(
							{ class: "btn btn-outline btn-sm", "on:click": send("keepEditing") },
							field("keepLabel"),
						),
						button({ class: "btn btn-error btn-sm", "on:click": send("discard") }, "Discard"),
					),
				),
			),
			"",
		),
	);
}

export type MeasureRef = { measurementId: string; unit: string };
export type UnitChoice = { value: string; label: string; cls: string };
export type Choice = {
	id: string;
	label: string;
	checked: boolean;
	showUnits: boolean;
	units: UnitChoice[];
};
export type SavedThing = {
	id: string;
	emoji: string;
	title: string;
	description: string;
	measurements: MeasureRef[];
};

export type ThingEditor = {
	mode: "create" | "edit";
	thingId: string;
	step: number;
	emoji: string;
	title: string;
	description: string;
	measurements: MeasureRef[];
	pickerOpen: boolean;
	/** null only until init makes it: a field of an imported interface has no default. */
	picker: EmojiPicker | null;
	clash: string;
	confirming: boolean;
	readonly confirmText: string;
	readonly keepLabel: string;
	readonly heading: string;
	readonly stepName: string;
	readonly stepText: string;
	readonly progressStyle: string;
	readonly isStep0: boolean;
	readonly isStep1: boolean;
	readonly isStep2: boolean;
	readonly hasBack: boolean;
	readonly isEdit: boolean;
	readonly cannotGo: boolean;
	readonly primaryLabel: string;
	readonly deleteLabel: string;
	readonly hasClash: boolean;
	readonly choices: Choice[];
	readonly confirmTitle: string;
};
export interface ThingEditorNotifies {
	closePanel(): void;
	saveThing(mode: "create" | "edit", thing: SavedThing): void;
	deleteThing(id: string): void;
}

export const ThingEditor = {
	meta: { "https://tutuca.dev/meta/classes": { classes: `${UNIT_ON} ${UNIT_OFF}` } },
	defaults: {
		mode: "create",
		thingId: "",
		step: 0,
		emoji: "⭐",
		title: "",
		description: "",
		measurements: [],
		pickerOpen: false,
		picker: null,
		clash: "",
		confirming: false,
	},
	constraints: { step: { int: true, min: 0, max: 2 } },
	/** The picker, when it wasn't given: tutuca JS's t.component("EmojiPicker") makes one. */
	init(next, ctx) {
		if (this.picker === null) next.picker = ctx.make("EmojiPicker", {});
	},
	queries: {
		get confirmText(): string {
			return "Nothing has been saved yet.";
		},
		get keepLabel(): string {
			return "Keep editing";
		},
		get heading(): string {
			return this.mode === "edit" ? "Edit thing" : "New thing";
		},
		get stepName(): string {
			return STEPS[this.step] ?? "";
		},
		get stepText(): string {
			return `${this.step + 1} of 3`;
		},
		get progressStyle(): string {
			return `width: ${Math.round(((this.step + 1) / 3) * 100)}%`;
		},
		get isStep0(): boolean {
			return this.step === 0;
		},
		get isStep1(): boolean {
			return this.step === 1;
		},
		get isStep2(): boolean {
			return this.step === 2;
		},
		get hasBack(): boolean {
			return this.step > 0;
		},
		get isEdit(): boolean {
			return this.mode === "edit";
		},
		get cannotGo(): boolean {
			return this.step === 0 && (this.title.trim() === "" || this.emoji === "");
		},
		get primaryLabel(): string {
			return this.step < 2 ? "Next" : this.isEdit ? "Save" : "Create";
		},
		get deleteLabel(): string {
			return `Delete ${this.title}`;
		},
		get hasClash(): boolean {
			return this.clash !== "";
		},
		get choices(): Choice[] {
			return BY_NAME.map((m) => {
				const ref = this.measurements.find((r) => r.measurementId === m.id);
				const unit = ref === undefined ? undefined : ref.unit;
				return {
					id: m.id,
					label: `${m.emoji} ${m.name}`,
					checked: ref !== undefined,
					showUnits: ref !== undefined && m.units.length > 1,
					units: m.units.map((x) => ({
						value: `${m.id}|${x.id}`,
						label: x.label,
						cls: x.id === unit ? UNIT_ON : UNIT_OFF,
					})),
				};
			});
		},
		get confirmTitle(): string {
			return this.isEdit ? "Discard changes?" : "Discard this thing?";
		},
	},
	view: panel(
		field("heading"),
		field("stepName"),
		span({ class: `text-xs tabular-nums ${MUTED}` }, field("stepText")),
		field("progressStyle"),
		div(
			{},
			when(
				field("isStep0"),
				div(
					{ class: "flex flex-col gap-3" },
					div(
						{ class: "flex items-start gap-3" },
						div(
							{ class: "flex flex-col gap-1.5" },
							label({ class: "text-sm font-medium" }, "Emoji"),
							button(
								{
									class:
										"emoji flex size-14 items-center justify-center rounded-xl border border-base-300 text-3xl",
									"aria-label": "Choose an emoji",
									"on:click": send("togglePicker"),
								},
								field("emoji"),
							),
						),
						div(
							{ class: "flex flex-1 flex-col gap-1.5" },
							label({ class: "text-sm font-medium" }, "Name"),
							input({
								class: "input h-14 w-full text-base",
								placeholder: "Coffee",
								enterkeyhint: "done",
								"aria-label": "Name",
								value: field("title"),
								"on:input": send("setTitle", targetValue()),
							}),
						),
					),
					when(field("hasClash"), p({ class: `text-xs ${MUTED}` }, field("clash")), ""),
					when(field("pickerOpen"), render(field("picker")), ""),
				),
				"",
			),
			when(
				field("isStep1"),
				div(
					{ class: "flex flex-col gap-2" },
					label({ class: "text-sm font-medium" }, "Record a value when logging"),
					p(
						{ class: `text-xs ${MUTED}` },
						"Leave all unticked and one tap logs it outright. Tick any and tapping asks for them first, pre-filled with last time's.",
					),
					ul(
						{ class: "flex flex-col" },
						each(
							field("choices"),
							li(
								{ class: "flex flex-col" },
								label(
									{ class: "flex items-center gap-3 py-2 text-sm" },
									input({
										type: "checkbox",
										class: "checkbox checkbox-sm",
										checked: field("checked"),
										value: field("id"),
										"on:change": send("toggleMeasurement", sourceKey()),
									}),
									field("label"),
								),
								when(
									field("showUnits"),
									div(
										{ class: "flex flex-wrap gap-1 pb-1.5 pl-9" },
										each(
											field("units"),
											button(
												{
													class: field("cls"),
													value: field("value"),
													"on:click": send("setUnit", targetValue()),
												},
												field("label"),
											),
										),
									),
									"",
								),
							),
						),
					),
				),
				"",
			),
			when(
				field("isStep2"),
				div(
					{ class: "flex flex-col gap-1.5" },
					label({ class: "text-sm font-medium" }, "Notes (optional)"),
					textarea({
						class: "textarea w-full",
						rows: "3",
						"aria-label": "Notes",
						placeholder: "What counts as one of these?",
						value: field("description"),
						"on:input": send("setDescription", targetValue()),
					}),
				),
				"",
			),
		),
		[
			when(
				field("isEdit"),
				button(
					{
						class: "btn btn-outline btn-square size-12 text-error",
						"aria-label": field("deleteLabel"),
						"on:click": send("remove"),
					},
					"🗑",
				),
				"",
			),
			when(
				field("hasBack"),
				button({ class: "btn btn-outline h-12", "on:click": send("back") }, "Back"),
				"",
			),
			button(
				{
					class: "btn btn-primary h-12 flex-1",
					disabled: field("cannotGo"),
					"on:click": send("next"),
				},
				field("primaryLabel"),
			),
		],
	),
	on: {
		/** Escape and ✕ ask first: the editor always has something to lose. */
		requestClose: {
			changes: ["confirming"],
			run(next, []: []) {
				next.confirming = true;
			},
		},
		key: {
			changes: ["confirming"],
			run(next, [key]: [string]) {
				if (key !== "Escape") return;
				next.confirming = !this.confirming;
			},
		},
		keepEditing: {
			changes: ["confirming"],
			run(next, []: []) {
				next.confirming = false;
			},
		},
		discard: {
			changes: ["confirming"],
			run(next, [], ctx) {
				next.confirming = false;
				ctx.notify("closePanel", []);
			},
		},
		togglePicker: {
			changes: ["pickerOpen"],
			run(next, []: []) {
				next.pickerOpen = !this.pickerOpen;
			},
		},
		/** The picker's notify. */
		emojiPicked: {
			changes: ["emoji", "pickerOpen"],
			run(next, [emoji]: [string], ctx) {
				next.emoji = emoji;
				next.pickerOpen = false;
				ctx.stopNext();
			},
		},
		setTitle: {
			changes: ["title"],
			run(next, [text]: [string]) {
				next.title = text;
			},
		},
		setDescription: {
			changes: ["description"],
			run(next, [text]: [string]) {
				next.description = text;
			},
		},
		/** A checkbox's targetValue is whether it is checked, so the choice comes as its key. */
		toggleMeasurement: {
			changes: ["measurements"],
			constraints: { key: { keyOf: "choices" } },
			run(next, [key]: [number]) {
				const choice = this.choices[key];
				const m = choice === undefined ? undefined : findMeasurement(choice.id);
				if (m === undefined) return;
				const i = this.measurements.findIndex((r) => r.measurementId === m.id);
				if (i >= 0) next.measurements.splice(i, 1);
				else next.measurements.push({ measurementId: m.id, unit: m.defaultUnit });
			},
		},
		/** A chip's value is "measurementId|unitId". */
		setUnit: {
			changes: ["measurements"],
			run(next, [value]: [string]) {
				const parts = value.split("|");
				const measurementId = parts[0] ?? "";
				const unitId = parts[1] ?? "";
				const ref = next.measurements.find((r) => r.measurementId === measurementId);
				const m = findMeasurement(measurementId);
				if (ref !== undefined && m !== undefined && m.units.some((x) => x.id === unitId))
					ref.unit = unitId;
			},
		},
		back: {
			changes: ["step"],
			run(next, []: []) {
				if (this.step > 0) next.step = this.step - 1;
			},
		},
		next: {
			changes: ["step", "pickerOpen"],
			run(next, [], ctx) {
				if (this.cannotGo) return;
				if (this.step < 2) {
					next.step = this.step + 1;
					next.pickerOpen = false;
					return;
				}
				ctx.notify("saveThing", [
					this.mode,
					{
						id: this.thingId,
						emoji: this.emoji,
						title: this.title.trim(),
						description: this.description.trim(),
						measurements: this.measurements,
					},
				]);
			},
		},
		remove: {
			changes: [],
			run(next, [], ctx) {
				ctx.notify("deleteThing", [this.thingId]);
			},
		},
	},
};

export const register = { ThingEditor: "ThingEditor" };
