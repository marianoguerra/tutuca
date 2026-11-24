// The async example as a pure-tutuca module: Weather asks the host for a forecast and shows
// the answer, or the error, when it comes back.

import { get, toJson } from "tutuca/data";
import { div, field, form, h, input, p, send, span, targetValue, when } from "tutuca/view";

// String(value) for what an error can be: a string or number as it is, anything else as JSON
// (JS's String gives "[object Object]" for a plain object).
function textOf(value: unknown): string {
	if (typeof value === "string") return value;
	if (typeof value === "number" || typeof value === "boolean") return String(value);
	return toJson(value, 0);
}

export type Weather = {
	city: string;
	status: "idle" | "loading" | "done" | "failed";
	report: string;
	readonly isLoading: boolean;
	readonly hasReport: boolean;
	readonly reportClass: string;
};
export interface WeatherAsks {
	/** The forecast for a city, answered by the host (the page or the story). */
	lookup(city: string): string;
}

export const Weather = {
	// reportClass computes the report's class: list what it can be for CSS compilers.
	meta: { "https://tutuca.dev/meta/classes": { classes: "alert alert-error alert-info" } },
	defaults: { city: "Lisbon", status: "idle", report: "" },
	queries: {
		get isLoading(): boolean {
			return this.status === "loading";
		},
		get hasReport(): boolean {
			return this.status === "done" || this.status === "failed";
		},
		get reportClass(): string {
			return this.status === "failed" ? "alert alert-error" : "alert alert-info";
		},
	},
	view: div(
		{ class: "flex max-w-sm flex-col gap-3" },
		form(
			{ class: "join", "on:submit+prevent": send("lookup") },
			input({
				class: "input join-item",
				"aria-label": "City",
				value: field("city"),
				"on:input": send("setCity", targetValue()),
			}),
			// h, not button: tutuca/view's button says type="button", this one submits the form.
			h("button", { class: "btn btn-primary join-item" }, "Look up"),
		),
		when(field("isLoading"), span({ class: "loading loading-dots" }), ""),
		when(field("hasReport"), p({ class: field("reportClass") }, field("report")), ""),
	),
	on: {
		setCity: {
			run(next, [city]: [string]) {
				next.city = city;
			},
		},
		lookup: {
			run(next, [], ctx) {
				next.status = "loading";
				ctx.ask("lookup", [this.city]);
			},
		},
	},
	answers: {
		lookup: {
			ok(next, [report]: [string], ctx) {
				next.status = "done";
				next.report = report;
			},
			error(next, [error]: [unknown], ctx) {
				next.status = "failed";
				const message = get(error, "message");
				next.report = textOf(message === undefined || message === null ? error : message);
			},
		},
	},
};

/** The host answers lookup (the book's askHandlers did, after a wait). */
export const hostAsks = ["lookup"];
