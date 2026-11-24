// Asks a thing's measurements one at a time when logging it
// (components/thing-tracker/panels/measurement-wizard.js as a pure-tutuca module). The panel's
// chrome and its closing messages (panel.js) are this module's own: component modules share
// only types.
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

const MUTED = "text-base-content/60";

/** What the wizard and the event editor need of the prompts they hold (prompt.tutuca.ts's
 * Prompt implements it). */
export interface Prompt {
	readonly measurementId: string;
	readonly base: number;
	readonly formatted: string;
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
