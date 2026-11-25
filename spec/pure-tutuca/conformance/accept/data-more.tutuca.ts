// tutuca/data's text, date, parsing and trigonometry members, and what reads a held component
// (nameOf, fieldsOf, metaOf), in queries and in handlers, as tutuca and tutuca-wasm give them.
import {
	atan2,
	civilFromDays,
	compareText,
	cos,
	dateParts,
	daysFromCivil,
	decodeUriComponent,
	fieldsOf,
	foldText,
	kindOf,
	matches,
	metaOf,
	nameOf,
	parseJsonResult,
	parseUrl,
	sin,
	toJson,
	validateJsonSchema,
	words,
} from "tutuca/data";
import { div, field, span } from "tutuca/view";

export type Chip = { size: number | null; tone: string };
export const Chip = {
	metaSchema: "urn:example:chip",
	defaults: { tone: "plain" },
};

export type Part = { label: string; count: number };
export const Part = {
	meta: { "urn:example:chip": { size: 3 }, "urn:example:other": { note: "free" } },
	defaults: { label: "a part", count: 1 },
	on: {
		bump: {
			pure: true,
			run(next, []: []) {
				next.count = this.count + 1;
			},
		},
	},
	view: span({}, field("label")),
};

export type Lab = {
	part: Part;
	log: string[];
	readonly partName: string | null;
	readonly partFields: string;
	readonly partMeta: string;
	readonly head: string;
};

export const Lab = {
	defaults: { log: [] },
	queries: {
		get partName(): string | null {
			return nameOf(this.part);
		},
		get partFields(): string {
			return toJson(fieldsOf(this.part), 0);
		},
		get partMeta(): string {
			return `${toJson(metaOf(this.part, "urn:example:chip"), 0)} ${toJson(metaOf(this.part, "urn:example:other"), 0)} ${toJson(metaOf(this.part, "urn:example:none"), 0)}`;
		},
		// An arrow's head from (0, 0) to the part's count along a diagonal.
		get head(): string {
			const a = atan2(this.part.count, this.part.count * 2);
			return `${cos(a + 0.45) * 32},${sin(a - 0.45) * 32}`;
		},
	},
	on: {
		text: {
			pure: true,
			run(next, [text]: [string]) {
				next.log.push(
					toJson(
						[foldText(text), words(text), matches(text, "^\\p{Lu}"), decodeUriComponent(text)],
						0,
					),
				);
			},
		},
		sort: {
			pure: true,
			run(next, [names]: [string[]]) {
				const sorted = names.slice().sort((a, b) => compareText(a, b));
				next.log.push(toJson(sorted, 0));
			},
		},
		json: {
			pure: true,
			run(next, [text]: [string]) {
				const r = parseJsonResult(text);
				next.log.push(r.err !== undefined ? "err" : toJson(r.ok, 0));
			},
		},
		date: {
			pure: true,
			run(next, [ms]: [number]) {
				const parts = dateParts(ms);
				const days = parts === null ? 0 : daysFromCivil(parts.year, parts.month, parts.day);
				next.log.push(toJson([parts, days, civilFromDays(days)], 0));
			},
		},
		civil: {
			pure: true,
			run(next, [y, m, d]: [number, number, number]) {
				next.log.push(toJson([daysFromCivil(y, m, d), civilFromDays(daysFromCivil(y, m, d))], 0));
			},
		},
		url: {
			pure: true,
			run(next, [text]: [string]) {
				next.log.push(toJson(parseUrl(text), 0));
			},
		},
		check: {
			pure: true,
			run(next, [schema, value]: [unknown, unknown]) {
				next.log.push(toJson(validateJsonSchema(schema, value), 0));
			},
		},
		trig: {
			pure: true,
			run(next, [y, x]: [number, number]) {
				// -y of 0 is -0, which atan2 tells from 0.
				next.log.push(`${atan2(y, x)} ${atan2(-y, x)} ${cos(x)} ${sin(y)}`);
			},
		},
		held: {
			pure: true,
			run(next, []: []) {
				next.part = tutuca.apply(this.part, "bump");
				next.log.push(
					toJson(
						[
							nameOf(next.part),
							kindOf(this.part),
							nameOf(this.log),
							fieldsOf(next.part),
							fieldsOf(3),
						],
						0,
					),
				);
			},
		},
	},
	view: div({}, span({}, field("partName")), span({}, field("head"))),
};
