// What a module holds of another's (parts.tutuca.ts): an imported component type is made as
// that component, its pure messages are applied with tutuca.apply, a union of a component and an
// interface it implements takes the messages both have; constraints may be a module constant;
// a union of numbers is an enum; an index of a field may be null.
import { button, div, field, send } from "tutuca/view";
import type { Leaf, Shape, Square } from "./parts.tutuca.ts";

const LIMITS = { total: { min: 0, max: 1000 }, pick: { keyOf: "names" } };

export type Holder = {
	leaf: Leaf;
	shape: Square | Shape;
	total: number;
	width: 2 | 1 | 4 | 8;
	names: string[];
	pick: number | null;
};
export const Holder = {
	defaults: { total: 0, width: 2, names: ["a", "b", "c"], pick: null },
	constraints: LIMITS,
	on: {
		bump: {
			pure: true,
			run(next, []: []) {
				next.leaf = tutuca.apply(this.leaf, "bump", 1);
			},
		},
		grow: {
			pure: true,
			run(next, []: []) {
				next.shape = tutuca.apply(this.shape, "grow", 1);
			},
		},
		sum: {
			pure: true,
			run(next, []: []) {
				next.total = this.shape.area + this.leaf.twice + this.leaf.tags.length;
			},
		},
		setWidth: {
			pure: true,
			run(next, [width]: [2 | 1 | 4 | 8]) {
				next.width = width;
			},
		},
		choose: {
			pure: true,
			run(next, [pick]: [number | null]) {
				next.pick = pick;
			},
		},
	},
	view: div(
		{},
		button({ "on:click": send("bump") }, "bump"),
		button({ "on:click": send("grow") }, "grow"),
		button({ "on:click": send("sum") }, "sum"),
		button({ "on:click": send("setWidth", 4) }, "width"),
		button({ "on:click": send("choose", 2) }, "choose"),
		field("total"),
	),
};
