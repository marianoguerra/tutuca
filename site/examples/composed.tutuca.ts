// The composed example as a pure-tutuca module: a Cart of Lines, each handling its own
// messages, telling the cart when it wants to go.
import { button, div, field, renderEach, send, span, strong } from "tutuca/view";

export type Line = { name: string; price: number; quantity: number; readonly subtotal: string };
export interface LineNotifies {
	/** A line can't remove itself: it tells its parent, which owns the list. */
	removeLine(): void;
}

export const Line = {
	defaults: { name: "", price: 0, quantity: 1 },
	constraints: { price: { min: 0 }, quantity: { int: true, min: 0 } },
	queries: {
		get subtotal(): string {
			return (this.price * this.quantity).toFixed(2);
		},
	},
	view: div(
		{ class: "flex items-center gap-3 rounded-box bg-base-200 p-2" },
		span({ class: "flex-1" }, field("name")),
		div(
			{ class: "join" },
			button({ class: "btn btn-sm join-item", "on:click": send("step", -1) }, "−"),
			span({ class: "btn btn-sm join-item pointer-events-none tabular-nums" }, field("quantity")),
			button({ class: "btn btn-sm join-item", "on:click": send("step", 1) }, "+"),
		),
		span({ class: "w-16 text-right tabular-nums" }, "$", field("subtotal")),
		button({ class: "btn btn-sm btn-ghost", "on:click": send("remove") }, "✕"),
	),
	on: {
		step: {
			constraints: { by: { int: true } },
			run(next, [by]: [number]) {
				next.quantity = Math.max(0, this.quantity + by);
			},
		},
		setQuantity: {
			constraints: { quantity: { int: true, min: 0 } },
			run(next, [quantity]: [number]) {
				next.quantity = quantity;
			},
		},
		remove: {
			run(next, [], ctx) {
				ctx.notify("removeLine", []);
			},
		},
	},
};

export type Cart = { lines: Line[]; readonly total: string; readonly count: number };

export const Cart = {
	defaults: { lines: [] },
	queries: {
		get total(): string {
			return this.lines.reduce((sum, line) => sum + line.price * line.quantity, 0).toFixed(2);
		},
		get count(): number {
			return this.lines.reduce((sum, line) => sum + line.quantity, 0);
		},
	},
	view: div(
		{ class: "flex max-w-md flex-col gap-2" },
		// Each line renders with its own view and handles its own messages.
		renderEach(field("lines")),
		div(
			{ class: "flex justify-between border-t border-base-300 pt-2" },
			span({}, field("count"), " items"),
			strong({}, "Total $", field("total")),
		),
	),
	on: {
		// sourceKey is the index of the line the notification came from.
		removeLine: {
			sourceKey: { keyOf: "lines" },
			run(next, [], ctx) {
				if (ctx.sourceKey !== undefined) next.lines.splice(ctx.sourceKey, 1);
				ctx.stopNext();
			},
		},
	},
};
