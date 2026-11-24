// Components and an interface another module (holder.tutuca.ts) imports: a component's state
// type imported is that component, as an interface is.
import { span } from "tutuca/view";

export interface Shape {
	readonly area: number;
	grow(by: number): Pure;
}

/** A type of this module a component's field names: a module importing Leaf reads it too. */
export type Tag = { label: string };

export type Leaf = { n: number; tags: Tag[]; readonly twice: number };
export const Leaf = {
	defaults: { n: 1, tags: [{ label: "a" }] },
	queries: {
		get twice(): number {
			return this.n * 2;
		},
	},
	on: {
		bump: {
			pure: true,
			run(next, [by]: [number]) {
				next.n = this.n + by;
			},
		},
	},
	view: span({ class: "leaf" }, "leaf"),
};

export type Square = { side: number; readonly area: number };
export const Square = {
	implements: ["Shape"],
	defaults: { side: 2 },
	queries: {
		get area(): number {
			return this.side * this.side;
		},
	},
	on: {
		grow: {
			pure: true,
			run(next, [by]: [number]) {
				next.side = this.side + by;
			},
		},
	},
	view: span({ class: "square" }, "square"),
};
