// @expect pure-tutuca::extends
// A component extends a name that isn't a component of the module.
export type More = { n: number };
export const More = { extends: "Missing" };
