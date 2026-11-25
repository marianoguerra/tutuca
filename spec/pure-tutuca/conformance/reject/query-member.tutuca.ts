// @expect pure-tutuca::query-member
// A query without args reads as a field (this.total, field("total")): its state member is
// `readonly total: number`, not a method that this.total() would call.
import { div, field } from "tutuca/view";

export type Tally = { n: number; total(): number; readonly shown: number };
export const Tally = {
	defaults: { n: 2 },
	queries: {
		total(): number {
			return this.n * 2;
		},
		get shown(): number {
			return this.total();
		},
	},
	view: div({}, field("shown")),
};
