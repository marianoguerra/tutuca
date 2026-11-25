// Named checks and per-item constraints. A module's checks are a namespace of methods, each of
// one parameter, the value it checks; a constraint names one ({ check: "iso" }) for a field, a
// message's argument or, under items, each item of a list or a map. A value a check says no to
// isn't valid: a field made with one takes its default, a message given one isn't run.
import { div, field, span } from "tutuca/view";

export const checks = {
	// A date as YYYY-MM-DD.
	iso(value: string): boolean {
		if (value.length !== 10 || value[4] !== "-" || value[7] !== "-") return false;
		for (const i of [0, 1, 2, 3, 5, 6, 8, 9]) {
			const c = value[i];
			if (c === undefined || !"0123456789".includes(c)) return false;
		}
		return true;
	},
	even(value: number): boolean {
		return value % 2 === 0;
	},
	word(value: string): boolean {
		return value !== "" && !value.includes(" ");
	},
};

export type Note = {
	due: string;
	next: string | null;
	tags: string[];
	scores: number[];
	marks: { [key: string]: number };
};

export const Note = {
	defaults: { due: "2026-01-01", next: null },
	constraints: {
		due: { check: "iso" },
		next: { check: "iso" },
		tags: { maxLength: 3, items: { minLength: 2, check: "word" } },
		scores: { items: { int: true, check: "even" } },
		marks: { items: { min: 0 } },
	},
	on: {
		setDue: {
			pure: true,
			constraints: { due: { check: "iso" } },
			run(next, [due]: [string]) {
				next.due = due;
			},
		},
		setNext: {
			pure: true,
			run(next, [due]: [string | null]) {
				next.next = due;
			},
		},
		tag: {
			pure: true,
			constraints: { tag: { check: "word" } },
			run(next, [tag]: [string]) {
				next.tags.push(tag);
			},
		},
		setTags: {
			pure: true,
			constraints: { tags: { items: { check: "word" } } },
			run(next, [tags]: [string[]]) {
				next.tags = [...tags];
			},
		},
		// Not constrained as an argument: what it leaves is checked as the field.
		score: {
			pure: true,
			run(next, [n]: [number]) {
				next.scores.push(n);
			},
		},
		mark: {
			pure: true,
			run(next, [key, n]: [string, number]) {
				next.marks[key] = n;
			},
		},
	},
	view: div({}, span({}, field("due")), span({}, field("next"))),
};
