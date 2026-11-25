// tutuca.applyNamed: a child's pure message by a name the code computes, giving { ok: the child
// after it } or { err: what its error says }, never a throw. It changes nothing it's given: a
// draft child stays as it was until what ok gives is assigned.
import { range } from "tutuca/data";
import { div, field, render, renderEach, span } from "tutuca/view";

export type Dial = { at: number; max: number };

export const Dial = {
	defaults: { at: 0, max: 5 },
	on: {
		turn: {
			pure: true,
			pre(prev, [by]: [number]) {
				return prev.at + by <= prev.max;
			},
			why(prev, [by]: [number]): string {
				return `${prev.at + by} is past ${prev.max}`;
			},
			run(next, [by]: [number]) {
				next.at += by;
			},
		},
		zero: {
			pure: true,
			run(next, []: []) {
				next.at = 0;
			},
		},
		// Fails as it runs: what it applies to itself is refused.
		jam: {
			pure: true,
			run(next, []: []) {
				next.at = tutuca.apply(this, "turn", 100).at;
			},
		},
		// Not pure: a holder can't apply it.
		ring: {
			run(next, []: []) {
				next.at = -1;
			},
		},
	},
	view: span({}, field("at")),
};

export type Desk = { dial: Dial; dials: Dial[]; said: string[]; readonly saidText: string };

export const Desk = {
	defaults: { said: [] },
	init(next, ctx) {
		next.dials = [ctx.make("Dial", {}), ctx.make("Dial", { max: 2 })];
	},
	on: {
		// The message's name is the args' first.
		act: {
			run(next, [name, args]: [string, unknown[]]) {
				const r = tutuca.applyNamed(this.dial, name, args);
				if (r.ok === undefined) next.said.push(r.err ?? "");
				else next.dial = r.ok;
			},
		},
		// On a draft: what it changed so far is what the message is applied to, and an error
		// leaves the draft as it was.
		bumpThen: {
			pure: true,
			run(next, [name]: [string]) {
				next.dial = tutuca.apply(next.dial, "zero");
				const r = tutuca.applyNamed(next.dial, name, [1]);
				if (r.ok === undefined) next.said.push(r.err ?? "");
				else next.dial = r.ok;
			},
		},
		actAll: {
			pure: true,
			run(next, [name, args]: [string, unknown[]]) {
				for (const i of range(0, this.dials.length)) {
					const d = this.dials[i];
					if (d === undefined) continue;
					const r = tutuca.applyNamed(d, name, args);
					if (r.ok === undefined) next.said.push(`${i}: ${r.err ?? ""}`);
					else next.dials[i] = r.ok;
				}
			},
		},
	},
	queries: {
		get saidText(): string {
			return this.said.join(" | ");
		},
	},
	view: div({}, render(field("dial")), renderEach(field("dials")), span({}, field("saidText"))),
};
