// @expect pure-tutuca::check
// A check of numbers named for a field of strings.
export const checks = {
	even(value: number): boolean {
		return value % 2 === 0;
	},
};
export type Named = { name: string };
export const Named = {
	constraints: { name: { check: "even" } },
};
