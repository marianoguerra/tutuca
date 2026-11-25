// What a handler's ctx offers helpers and events: MakeCtx, any handler's ctx, for a helper that
// makes; helpers that change the draft they're given; ctx.preventDefault() once a run decides;
// init's ctx.now(), the env's time; and svg's foreignObject and marker.
import {
	defs,
	div,
	eventKey,
	field,
	foreignObject,
	input,
	line,
	marker,
	path,
	render,
	renderEach,
	send,
	span,
	svg,
} from "tutuca/view";

export type Leaf = { n: number };
export const Leaf = { view: span({}, field("n")) };

// A helper any handler's ctx is given to (a message's, pure or not, an answer's, init's).
function leafOf(ctx: Readonly<MakeCtx>, n: number): Leaf {
	return ctx.make("Leaf", { n });
}

// A helper given a draft (a container written plainly may be changed): it changes it.
function stock(shelf: Shelf, n: number): void {
	shelf.count += 1;
	shelf.log.push(`stocked ${n}`);
}

export type Shelf = { leaves: Leaf[]; count: number; log: string[]; made: number; typed: string };

export const Shelf = {
	init(next, ctx) {
		next.made = ctx.now();
		next.leaves.push(leafOf(ctx, 0));
	},
	on: {
		add: {
			pure: true,
			run(next, [n]: [number], ctx) {
				next.leaves.push(leafOf(ctx, n));
				stock(next, n);
			},
		},
		// Prevents the key's default only for digits: what it decides from the key.
		key: {
			run(next, [key]: [string], ctx) {
				if ("0123456789".includes(key)) {
					ctx.preventDefault();
					next.typed += key;
					next.leaves.push(leafOf(ctx, "0123456789".indexOf(key)));
				}
			},
		},
	},
	view: div(
		{},
		input({ "on:keydown": send("key", eventKey()) }),
		span({}, field("typed")),
		renderEach(field("leaves")),
		svg(
			{ viewBox: "0 0 10 10" },
			defs(
				{},
				marker({ id: "tip", markerWidth: 4, markerHeight: 4 }, path({ d: "M0,0 L4,2 L0,4z" })),
			),
			line({ x1: 0, y1: 0, x2: 9, y2: 9, "marker-end": "url(#tip)" }),
			foreignObject({ width: 10, height: 10 }, div({ class: "note" }, field("count"))),
		),
	),
};

export type Room = { shelf: Shelf };
export const Room = { view: div({}, render(field("shelf"))) };
