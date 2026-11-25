// @expect pure-tutuca::extends
// A component extends another but its type lacks a member of the other's: the base's entries
// would run on a state without it.
export type Base = { n: number; label: string };
export const Base = {
	on: {
		bump: {
			pure: true,
			run(next, []: []) {
				next.n += 1;
			},
		},
	},
};
export type More = { n: number; extra: boolean };
export const More = { extends: "Base" };
