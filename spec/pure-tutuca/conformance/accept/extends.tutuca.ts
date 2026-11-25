// extends: "Base" merges another component of the module under this one, as data: its
// defaults, constraints, queries, messages, answers, invariants, views, loops and binds by
// name, its own winning; its view and init when it has none. Its type declares every member of
// the base's, as the base does (the base's entries run on it), and its examples are its own.
import { button, div, field, send, span } from "tutuca/view";

export interface ProbeAsks {
	lookup(key: string): string;
}

export type Probe = { sent: string; count: number; readonly summary: string };

export const Probe = {
	defaults: { sent: "nothing yet" },
	constraints: { count: { int: true, min: 0, max: 9 } },
	queries: {
		get summary(): string {
			return `${this.count}: ${this.sent}`;
		},
	},
	invariants: {
		counted(): boolean {
			return this.count >= 0;
		},
	},
	on: {
		send: {
			pure: true,
			run(next, [text]: [string]) {
				next.sent = text;
				next.count += 1;
			},
		},
		reset: {
			pure: true,
			run(next, []: []) {
				next.count = 0;
			},
		},
		look: {
			run(_next, [key]: [string], ctx) {
				ctx.ask("lookup", [key]);
			},
		},
	},
	answers: {
		lookup: {
			ok(next, [value]: [string]) {
				next.sent = `found ${value}`;
			},
			unhandled(next, []: []) {
				next.sent = "nobody looked";
			},
		},
	},
	view: div(
		{ class: "probe" },
		span({}, field("summary")),
		button({ "on:click": send("send", "clicked") }, "send"),
	),
};

export type CheckingProbe = {
	sent: string;
	count: number;
	readonly summary: string;
	checked: string;
};

export const CheckingProbe = {
	extends: "Probe",
	defaults: { checked: "" },
	on: {
		// Its own send: it checks the text first.
		send: {
			pure: true,
			pre(prev, [text]: [string]) {
				return text !== "";
			},
			why: "there's nothing to send",
			run(next, [text]: [string]) {
				next.sent = `checked ${text}`;
				next.count += 1;
			},
		},
		check: {
			pure: true,
			run(next, [source]: [string]) {
				next.checked = source.length > 3 ? "ok" : "too short";
			},
		},
	},
	examples: {
		sends: {
			steps: [{ send: "send", args: ["a"] }, { expect: { sent: "checked a", count: 1 } }],
		},
	},
};

export type LoudProbe = {
	sent: string;
	count: number;
	readonly summary: string;
	checked: string;
};

// A chain: what CheckingProbe has, its base's among it, with a view of its own.
export const LoudProbe = {
	extends: "CheckingProbe",
	constraints: { count: { int: true, min: 0, max: 3 } },
	view: div({ class: "loud" }, span({}, field("summary")), span({}, field("checked"))),
};
