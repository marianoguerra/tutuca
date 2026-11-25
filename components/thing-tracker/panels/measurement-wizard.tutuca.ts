// Asks a thing's measurements one at a time when logging it
// (components/thing-tracker/panels/measurement-wizard.js as a pure-tutuca module). The panel's
// chrome (panel.tutuca.ts) is imported; its closing messages (panel.js's closing()) are its
// own.
import {
	button,
	div,
	eventKey,
	field,
	footer,
	h2,
	header,
	p,
	render,
	send,
	seqItem,
	span,
	when,
} from "tutuca/view";
import { MUTED } from "../common.tutuca.ts";
import { panel } from "../panel.tutuca.ts";

/** What the wizard and the event editor need of the prompts they hold (prompt.tutuca.ts's
 * Prompt implements it). */
export interface Prompt {
	readonly measurementId: string;
	readonly base: number;
	readonly formatted: string;
}

export type MeasureValue = { measurementId: string; value: number };

export type MeasurementWizard = {
	thingId: string;
	emoji: string;
	title: string;
	prompts: Prompt[];
	step: number;
	confirming: boolean;
	readonly confirmTitle: string;
	readonly confirmText: string;
	readonly keepLabel: string;
	readonly heading: string;
	readonly isMulti: boolean;
	readonly stepText: string;
	readonly progressStyle: string;
	readonly hasBack: boolean;
	readonly isLast: boolean;
	readonly current: Prompt | undefined;
	readonly cannotGo: boolean;
	readonly primaryLabel: string;
};
export interface MeasurementWizardNotifies {
	closePanel(): void;
	commitLog(thingId: string, values: MeasureValue[]): void;
}

export const MeasurementWizard = {
	defaults: { thingId: "", emoji: "", title: "", prompts: [], step: 0, confirming: false },
	constraints: { prompts: { minLength: 1 }, step: { keyOf: "prompts" } },
	queries: {
		get confirmTitle(): string {
			return "Discard this entry?";
		},
		get confirmText(): string {
			return "Nothing has been logged yet.";
		},
		get keepLabel(): string {
			return "Keep going";
		},
		get heading(): string {
			return `${this.emoji} ${this.title}`;
		},
		get isMulti(): boolean {
			return this.prompts.length > 1;
		},
		get stepText(): string {
			return `${this.step + 1} of ${this.prompts.length}`;
		},
		get progressStyle(): string {
			return `width: ${Math.round(((this.step + 1) / this.prompts.length) * 100)}%`;
		},
		get hasBack(): boolean {
			return this.step > 0;
		},
		get isLast(): boolean {
			return this.step === this.prompts.length - 1;
		},
		get current(): Prompt | undefined {
			return this.prompts[this.step];
		},
		get cannotGo(): boolean {
			const current = this.current;
			return current === undefined || !(current.base > 0);
		},
		get primaryLabel(): string {
			const current = this.current;
			return this.isLast ? `Log ${current === undefined ? "" : current.formatted}` : "Next";
		},
	},
	view: panel(
		field("heading"),
		"",
		when(field("isMulti"), span({ class: `text-xs tabular-nums ${MUTED}` }, field("stepText")), ""),
		field("progressStyle"),
		render(seqItem("prompts", "step")),
		[
			when(
				field("hasBack"),
				button({ class: "btn btn-outline h-12 shrink-0", "on:click": send("back") }, "← Back"),
				"",
			),
			button(
				{
					class: "btn btn-primary h-12 flex-1 text-base",
					disabled: field("cannotGo"),
					"on:click": send("next"),
				},
				field("primaryLabel"),
			),
		],
	),
	on: {
		/** Escape and ✕ ask first: the wizard always has something to lose. */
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
		back: {
			changes: ["step"],
			run(next, []: []) {
				if (this.step > 0) next.step = this.step - 1;
			},
		},
		next: {
			changes: ["step"],
			run(next, [], ctx) {
				if (this.cannotGo) return;
				if (!this.isLast) {
					next.step = this.step + 1;
					return;
				}
				const values = this.prompts.map((pr) => ({
					measurementId: pr.measurementId,
					value: pr.base,
				}));
				ctx.notify("commitLog", [this.thingId, values]);
			},
		},
	},
};

export const register = { MeasurementWizard: "MeasurementWizard" };
