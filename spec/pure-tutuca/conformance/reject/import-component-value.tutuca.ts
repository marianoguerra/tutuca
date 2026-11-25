// @expect pure-tutuca::import
// A component is imported for its type, not its value.
import { div } from "tutuca/view";
import { Leaf } from "../accept/parts.tutuca.ts";

export type Holder = { n: number };
export const Holder = { defaults: { n: Leaf.defaults.n }, view: div({}, "x") };
