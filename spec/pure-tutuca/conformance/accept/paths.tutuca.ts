// ctx.path and ctx.drag.path: the keys from the root to the handling component, and to the
// component a drag started in, as values code compares. A box dropped on another says where
// from and where to, and refuses a drop into its own subtree; a drop of a box's own child
// says so.
import { range } from "tutuca/data";
import { div, field, render, renderEach, send, span } from "tutuca/view";

type Keys = (string | number)[];

// Whether a's keys start b's: b is a or under it.
function startsWith(b: Readonly<Keys>, a: Readonly<Keys>): boolean {
	if (a.length > b.length) return false;
	for (const i of range(0, a.length)) if (b[i] !== a[i]) return false;
	return true;
}

export type Box = { name: string; kids: Box[]; said: string };

export const Box = {
	on: {
		drop: {
			run(next, []: [], ctx) {
				const drag = ctx.drag;
				if (drag === null) return;
				const from = drag.path;
				const to = ctx.path;
				if (startsWith(to, from)) next.said = `not into itself: ${to.join("/")}`;
				else if (from.length === to.length + 2 && startsWith(from, to))
					next.said = `already mine: ${from.join("/")}`;
				else next.said = `${from.join("/")} -> ${to.join("/")}`;
			},
		},
	},
	view: div(
		{ class: "box", draggable: "true", "data-dragtype": "box", "on:drop": send("drop") },
		span({}, field("name")),
		span({}, field("said")),
		renderEach(field("kids")),
	),
};

export type Tree = { root: Box };

export const Tree = {
	init(next, ctx) {
		const c = ctx.make("Box", { name: "c" });
		const b = ctx.make("Box", { name: "b", kids: [c] });
		const d = ctx.make("Box", { name: "d" });
		next.root = ctx.make("Box", { name: "a", kids: [b, d] });
	},
	view: div({}, render(field("root"))),
};
