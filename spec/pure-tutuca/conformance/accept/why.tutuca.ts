// A message's why: words, or an entry with pre's signature giving them. A message whose pre
// doesn't hold isn't run, and its error says the why's words after the issue
// ("Gate.raise: pre (9 + 5 is over 10)"); so does tutuca.apply's ContractError.
import { button, div, field, send, span } from "tutuca/view";

export type Gate = { level: number; max: number };

export const Gate = {
	defaults: { level: 0, max: 10 },
	on: {
		raise: {
			pure: true,
			pre(prev, [by]: [number]) {
				return prev.level + by <= prev.max;
			},
			why(prev, [by]: [number]): string {
				return `${prev.level} + ${by} is over ${prev.max}`;
			},
			run(next, [by]: [number]) {
				next.level += by;
			},
		},
		lower: {
			pure: true,
			pre(prev, []: []) {
				return prev.level > 0;
			},
			why: "it is at 0",
			run(next, []: []) {
				next.level -= 1;
			},
		},
		// A why with nothing to say says nothing: the error is the issue alone.
		reset: {
			pure: true,
			pre(prev, []: []) {
				return prev.level !== 0;
			},
			why(prev, []: []): string {
				return "";
			},
			run(next, []: []) {
				next.level = 0;
			},
		},
	},
	view: div({}, span({}, field("level")), button({ "on:click": send("raise", 3) }, "+3")),
};

// A holder applies the gate's messages: a refused one fails its own message, with the gate's
// ContractError.
export type Panel = { gate: Gate; note: string };

export const Panel = {
	on: {
		push: {
			run(next, [by]: [number]) {
				next.gate = tutuca.apply(this.gate, "raise", by);
				next.note = "pushed";
			},
		},
		pull: {
			pure: true,
			run(next, []: []) {
				next.gate = tutuca.apply(this.gate, "lower");
			},
		},
	},
	view: div({}, field("note")),
};
