// Who writes a component's fields: its own handlers and pure messages. A handler that writes a
// descendant's fields instead of applying one of its pure messages is reported
// (foreign-write:Owner.field); replacing, adding or moving children is the holder's own write,
// and so is putting back a version of a child it already had (an undo).
import { div } from "tutuca/view";

export type Leaf = { n: number; tags: string[] };
export const Leaf = {
	defaults: { n: 0, tags: [] },
	on: {
		bump: {
			pure: true,
			run(next, []: []) {
				next.n = this.n + 1;
			},
		},
	},
	view: div({}),
};

export type Mid = { leaf: Leaf };
export const Mid = {
	on: {
		// A pure message of Mid writing its child's field: Mid's write, not Leaf's.
		bumpLeafDirectly: {
			pure: true,
			run(next, []: []) {
				next.leaf.n = this.leaf.n + 1;
			},
		},
		bumpLeaf: {
			pure: true,
			run(next, []: []) {
				next.leaf = tutuca.apply(this.leaf, "bump");
			},
		},
	},
	view: div({}),
};

export type Root = { mids: Mid[]; count: number; past: Leaf[]; keep: Leaf };
export const Root = {
	defaults: { mids: [], count: 0, past: [] },
	on: {
		addMid: {
			run(next, []: [], ctx) {
				next.mids.push(ctx.make("Mid", { leaf: ctx.make("Leaf", { n: 1 }) }));
			},
		},
		writeLeaf: {
			run(next, []: []) {
				const mid = next.mids[0];
				if (mid === undefined) return;
				mid.leaf.n = 9;
				mid.leaf.tags.push("x");
			},
		},
		applyLeaf: {
			run(next, []: []) {
				const mid = next.mids[0];
				const was = this.mids[0];
				if (mid === undefined || was === undefined) return;
				mid.leaf = tutuca.apply(was.leaf, "bump");
			},
		},
		applyMid: {
			run(next, []: []) {
				const was = this.mids[0];
				if (was !== undefined) next.mids[0] = tutuca.apply(was, "bumpLeaf");
			},
		},
		applyMidDirect: {
			run(next, []: []) {
				const was = this.mids[0];
				if (was !== undefined) next.mids[0] = tutuca.apply(was, "bumpLeafDirectly");
			},
		},
		ownFields: {
			run(next, []: []) {
				next.count = this.count + 1;
				const was = this.mids[0];
				if (was !== undefined) next.mids.push(was);
				next.mids.reverse();
			},
		},
		replaceChild: {
			run(next, []: [], ctx) {
				next.mids[0] = ctx.make("Mid", { leaf: ctx.make("Leaf", { n: 5 }) });
			},
		},
		snapshot: {
			run(next, []: []) {
				next.past.push(this.keep);
				next.keep = tutuca.apply(this.keep, "bump");
			},
		},
		undo: {
			run(next, []: []) {
				const last = this.past[this.past.length - 1];
				if (last === undefined) return;
				next.keep = last;
				next.past.pop();
			},
		},
		writeKept: {
			run(next, []: []) {
				next.keep.n = this.keep.n + 10;
			},
		},
	},
	view: div({}),
};
