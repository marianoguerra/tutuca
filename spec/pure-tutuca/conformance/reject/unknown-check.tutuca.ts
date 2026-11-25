// @expect pure-tutuca::check
// A constraint names a check the module's checks don't have.
export const checks = {
	word(value: string): boolean {
		return value !== "";
	},
};
export type Tagged = { tags: string[] };
export const Tagged = {
	constraints: { tags: { items: { check: "slug" } } },
};
