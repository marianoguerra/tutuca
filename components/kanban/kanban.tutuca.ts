// The kanban board (components/kanban/index.js) as a pure-tutuca module: columns of cards you
// drag within a column or across columns. Cards are draggable and drop targets: a drop on a
// card travels up as notifies (Card → Column → Board); a drop elsewhere in a column reaches the
// board's wrapper around it. Either way the board moves the card by the id of the value dragged.
// A drop on a card goes above or below it, by which half it lands on; a drop on a column goes
// among its cards by where it lands.
//
// What the original has that this doesn't: its other renders (tui, js, md, ps, docx,
// llmContext, llmTools: non-HTML targets).
import { get, parseJson, toJson } from "tutuca/data";
import {
	button,
	div,
	dropHalf,
	dropIndex,
	each,
	field,
	form,
	h2,
	input,
	renderEach,
	renderIt,
	section,
	send,
	sourceKey,
	span,
	targetValue,
} from "tutuca/view";

// The printed board: columns this wide, side by side; cards this tall, one under the other.
const PRINT = { column: 170, gap: 12, card: 30, cardGap: 6, header: 34, title: 26 };
const SLUG_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";

// A title as part of a tool's name, which can only have letters, digits, _ and -: each run of
// other characters one _, none at the ends.
function slug(title: string): string {
	const out = title
		.toLowerCase()
		.split("")
		.reduce((acc, c) => {
			if (SLUG_CHARS.includes(c)) return acc + c;
			return acc.endsWith("_") ? acc : `${acc}_`;
		}, "");
	const start = out.startsWith("_") ? 1 : 0;
	const end = out.endsWith("_") && out.length > start ? out.length - 1 : out.length;
	return out.slice(start, end);
}

// The id of the card being dragged, if a card is. What's dragged is the Card component, whose
// fields get can't read (it reads plain data only): its JSON can.
function draggedCardId(type: string | null, value: unknown): string | null {
	if (type !== "card") return null;
	const id = get(parseJson(toJson(value, 0)), "id");
	return typeof id === "string" ? id : null;
}

export type Card = { id: string; title: string; readonly printedTitle: string };
export interface CardNotifies {
	cardShifted(by: number): void;
	removeCard(): void;
	cardDropped(id: string, after: boolean): void;
}

export const Card = {
	defaults: { id: "", title: "" },
	queries: {
		// Printed, a title is as long as a card is wide: PostScript doesn't wrap text.
		get printedTitle(): string {
			return this.title.length > PRINT.title
				? `${this.title.slice(0, PRINT.title - 1)}…`
				: this.title;
		},
	},
	view: div(
		{
			class:
				"flex cursor-grab items-center gap-2 rounded-box border border-base-300 bg-base-100 px-3 py-2 shadow-sm data-[dragging]:opacity-40 data-[draggingover=card]:border-primary data-[draggingover=card]:bg-primary/10 data-[draggingover=card]:ring-2 data-[draggingover=card]:ring-primary",
			draggable: "true",
			"data-dragtype": "card",
			"on:drop": send("dropped", dropHalf()),
		},
		span({ class: "flex-1" }, field("title")),
		button({ class: "btn btn-ghost btn-xs", title: "Remove", "on:click": send("remove") }, "✕"),
	),
	on: {
		// Shifts it by columns, by: its column says which card, the board moves it.
		shift: {
			constraints: { by: { int: true } },
			run(next, [by]: [number], ctx) {
				ctx.notify("cardShifted", [by]);
			},
		},
		remove: {
			run(next, [], ctx) {
				ctx.notify("removeCard", []);
			},
		},
		// Something dropped on this card: a card goes above or below it, by the half it lands on.
		dropped: {
			run(next, [half]: ["before" | "after"], ctx) {
				const id = ctx.drag === null ? null : draggedCardId(ctx.drag.type, ctx.drag.value);
				if (id !== null) ctx.notify("cardDropped", [id, half === "after"]);
			},
		},
	},
};

export type Column = {
	title: string;
	cards: Card[];
	/** The new card's title, being typed. */
	text: string;
	readonly count: number;
	readonly addTool: string;
	readonly printedHeight: number;
	readonly printedBottom: number;
};
export interface ColumnNotifies {
	shiftCard(id: string, by: number): void;
	moveCard(id: string, at: number): void;
}

function printedHeight(cards: Readonly<Card[]>): number {
	return PRINT.header + Math.max(1, cards.length) * (PRINT.card + PRINT.cardGap) + 4;
}

export const Column = {
	defaults: { title: "", cards: [], text: "" },
	sync: { text: "none" },
	queries: {
		get count(): number {
			return this.cards.length;
		},
		get addTool(): string {
			return `add_card_to_${slug(this.title)}`;
		},
		// Printed, as tall as its cards (one card's room when it has none).
		get printedHeight(): number {
			return printedHeight(this.cards);
		},
		get printedBottom(): number {
			return -printedHeight(this.cards);
		},
	},
	view: section(
		{ class: "flex flex-col gap-2" },
		h2(
			{ class: "flex items-center justify-between font-bold" },
			span({}, field("title")),
			span({ class: "badge badge-sm" }, field("count")),
		),
		div({ class: "flex min-h-12 flex-col gap-2" }, renderEach(field("cards"))),
		form(
			{ class: "join", "on:submit+prevent": send("add") },
			input({
				class: "input input-sm join-item",
				placeholder: "New card",
				"aria-label": "New card",
				value: field("text"),
				"on:input": send("setText", targetValue()),
			}),
			button({ class: "btn btn-sm join-item" }, "Add"),
		),
	),
	on: {
		setText: {
			run(next, [text]: [string]) {
				next.text = text;
			},
		},
		add: {
			run(next, [], ctx) {
				const title = this.text.trim();
				if (title === "") return;
				next.cards.push(ctx.make("Card", { id: ctx.uuid(), title }));
				next.text = "";
			},
		},
		// A card titled title at the end, leaving what's typed.
		addCard: {
			constraints: { title: { minLength: 1 } },
			run(next, [title]: [string], ctx) {
				next.cards.push(ctx.make("Card", { id: ctx.uuid(), title }));
			},
		},
		// What the board does to move a card: take it out, put it in at a position.
		takeCard: {
			pure: true,
			constraints: { i: { keyOf: "cards" } },
			run(next, [i]: [number]) {
				next.cards.splice(i, 1);
			},
		},
		putCard: {
			pure: true,
			constraints: { at: { int: true, min: 0 } },
			run(next, [card, at]: [Card, number]) {
				next.cards.splice(at, 0, card);
			},
		},
		// From a card, which ctx.sourceKey points at.
		removeCard: {
			sourceKey: { keyOf: "cards" },
			post(prev, next, []: []) {
				return next.cards.length === prev.cards.length - 1;
			},
			run(next, [], ctx) {
				if (ctx.sourceKey !== undefined) next.cards.splice(ctx.sourceKey, 1);
				ctx.stopNext();
			},
		},
		// From the card at ctx.sourceKey: shift it by columns.
		cardShifted: {
			sourceKey: { keyOf: "cards" },
			constraints: { by: { int: true } },
			run(next, [by]: [number], ctx) {
				ctx.stopNext();
				const card = ctx.sourceKey === undefined ? undefined : this.cards[ctx.sourceKey];
				if (card !== undefined) ctx.notify("shiftCard", [card.id, by]);
			},
		},
		// From the card at ctx.sourceKey: the card id was dropped on it, below it if after.
		cardDropped: {
			sourceKey: { keyOf: "cards" },
			run(next, [id, after]: [string, boolean], ctx) {
				ctx.stopNext();
				if (ctx.sourceKey !== undefined)
					ctx.notify("moveCard", [id, ctx.sourceKey + (after ? 1 : 0)]);
			},
		},
	},
};

/** A board as plain JSON, what load takes and domain gives. */
export type CardJson = { id: string; title: string };
export type ColumnJson = { title: string; cards: CardJson[] };
export type BoardJson = { columns: ColumnJson[] };

export type Board = {
	columns: Column[];
	readonly summary: string;
	readonly domain: BoardJson;
	readonly cardChoices: { id: string; label: string }[];
	readonly hasCards: boolean;
	readonly pageWidth: number;
	readonly pageHeight: number;
};

function allIdsUnique(ids: Readonly<string[]>): boolean {
	return ids.every((id, i) => ids.indexOf(id) === i);
}
// Where the card id is: [column, index], or null.
function findCard(columns: Readonly<Column[]>, id: string): [number, number] | null {
	const from = columns.findIndex((column) => column.cards.some((c) => c.id === id));
	if (from === -1) return null;
	const column = columns[from];
	if (column === undefined) return null;
	return [from, column.cards.findIndex((c) => c.id === id)];
}
function hasCard(columns: Readonly<Column[]>, id: string): boolean {
	return findCard(columns, id) !== null;
}
function hasColumn(columns: Readonly<Column[]>, i: number): boolean {
	return Number.isInteger(i) && i >= 0 && i < columns.length;
}
// Moves the card id to position at of column to, wherever it is now.
function moveCard(
	columns: Readonly<Column[]>,
	next: Column[],
	id: string,
	to: number,
	at: number,
): void {
	const found = findCard(columns, id);
	if (found === null) return;
	const [from, cardIndex] = found;
	const fromColumn = next[from];
	const was = columns[from];
	if (fromColumn === undefined || was === undefined) return;
	const card = was.cards[cardIndex];
	if (card === undefined) return;
	// Its own place doesn't count once it's taken out.
	const target = from === to && at > cardIndex ? at - 1 : at;
	next[from] = tutuca.apply(fromColumn, "takeCard", cardIndex);
	const toColumn = next[to];
	if (toColumn !== undefined) next[to] = tutuca.apply(toColumn, "putCard", card, target);
}

const WEEK: BoardJson = {
	columns: [
		{
			title: "To do",
			cards: [
				{ id: "c00", title: "Write the drag and drop docs" },
				{ id: "c01", title: "Port the touch support" },
			],
		},
		{ title: "Doing", cards: [{ id: "c10", title: "Review the event routing" }] },
		{ title: "Done", cards: [] },
	],
};

export const Board = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Kanban board",
			icon: "🗂️",
			description: "Cards you drag between columns.",
		},
		// What the board says to an agent that drives it: its tools are its own messages and
		// queries.
		"https://tutuca.dev/meta/agent": {
			prompt:
				"A kanban board: columns, by index from 0, of cards, each with an id and a title. Move cards between columns as work progresses.",
			summary: "summary",
			tools: [
				{
					name: "add_card",
					kind: "message",
					target: null,
					description: "Add a card at the end of a column.",
					params: ["column", "title"],
					result: null,
				},
				{
					name: "move_card",
					kind: "message",
					target: null,
					description: "Move a card to a position in a column.",
					params: ["id", "column", "at"],
					result: null,
				},
				{
					name: "rename_card",
					kind: "message",
					target: null,
					description: "Change a card's title.",
					params: ["id", "title"],
					result: null,
				},
				{
					name: "remove_card",
					kind: "message",
					target: null,
					description: "Remove a card.",
					params: ["id"],
					result: null,
				},
				{
					name: "add_column",
					kind: "message",
					target: null,
					description: "Add a column at the end.",
					params: ["title"],
					result: null,
				},
				{
					name: "cards_in",
					kind: "query",
					target: null,
					description: "The cards of a column, as JSON.",
					params: ["column"],
					result: null,
				},
			],
			skills: {
				"workflow.md":
					"Cards flow left to right: To do, Doing, Done. Keep at most 3 cards in Doing; when asked to start something with Doing full, say so instead.",
			},
		},
		// The board as JSON: load replaces it, domain reads it back.
		"https://tutuca.dev/meta/data": { load: "load", data: "domain", samples: { week: WEEK } },
	},
	defaults: { columns: [] },
	queries: {
		// A line per column, with its index and its cards' ids, for the agent's prompt.
		get summary(): string {
			if (this.columns.length === 0) return "No columns.";
			return this.columns
				.map((col, i) => {
					const cards = col.cards.map((c) => `${c.id} "${c.title}"`).join(", ");
					return `${i}. ${col.title} (${col.cards.length}): ${cards === "" ? "empty" : cards}`;
				})
				.join("\n");
		},
		get domain(): BoardJson {
			return {
				columns: this.columns.map((col) => ({
					title: col.title,
					cards: col.cards.map((c) => ({ id: c.id, title: c.title })),
				})),
			};
		},
		// Every card, with its column's title: what the tools offer to pick from.
		get cardChoices(): { id: string; label: string }[] {
			return this.columns.flatMap((col) =>
				col.cards.map((c) => ({ id: c.id, label: `${c.title} (in ${col.title})` })),
			);
		},
		get hasCards(): boolean {
			return this.columns.some((col) => col.cards.length > 0);
		},
		// The printed board's page: its columns side by side, as tall as the tallest.
		get pageWidth(): number {
			return 48 + Math.max(1, this.columns.length) * (PRINT.column + PRINT.gap) - PRINT.gap;
		},
		get pageHeight(): number {
			const cards = this.columns.reduce((most, col) => Math.max(most, col.cards.length), 1);
			return 120 + PRINT.header + cards * (PRINT.card + PRINT.cardGap);
		},
		cards_in(column: number): CardJson[] {
			const col = this.columns[column];
			if (col === undefined) return [];
			return col.cards.map((c) => ({ id: c.id, title: c.title }));
		},
	},
	view: div(
		{ class: "grid gap-4 sm:grid-cols-3" },
		each(
			field("columns"),
			div(
				{
					// Over a card, the card is the drop target; elsewhere in the column, this is. A
					// transparent outline keeps the layout still when it turns on.
					class:
						"rounded-box border border-base-300 bg-base-200 p-3 outline-2 outline-dashed outline-offset-2 outline-transparent data-[draggingover=card]:bg-primary/10 data-[draggingover=card]:outline-primary",
					"on:drop": send("dropCard", sourceKey(), dropIndex('[data-dragtype="card"]')),
				},
				renderIt(),
			),
		),
	),
	invariants: {
		uniqueCardIds() {
			return allIdsUnique(this.columns.flatMap((column) => column.cards.map((card) => card.id)));
		},
	},
	on: {
		// A card dropped on the column at index to, not on one of its cards, at, among its cards;
		// anything else dropped is ignored.
		dropCard: {
			constraints: { to: { keyOf: "columns" } },
			run(next, [to, at]: [number, number], ctx) {
				const id = ctx.drag === null ? null : draggedCardId(ctx.drag.type, ctx.drag.value);
				if (id !== null) moveCard(this.columns, next.columns, id, to, at);
			},
		},
		// The agent's: a new card, with a new id, at the end of column.
		add_card: {
			constraints: { column: { int: true, min: 0 }, title: { minLength: 1 } },
			pre(prev, [column, title]: [number, string], info) {
				return hasColumn(prev.columns, column);
			},
			why: "there's no such column",
			run(next, [column, title]: [number, string], ctx) {
				const col = next.columns[column];
				const was = this.columns[column];
				if (col === undefined || was === undefined) return;
				const card = ctx.make("Card", { id: ctx.uuid(), title });
				next.columns[column] = tutuca.apply(col, "putCard", card, was.cards.length);
			},
		},
		move_card: {
			pure: true,
			constraints: { column: { int: true, min: 0 }, at: { int: true, min: 0 } },
			pre(prev, [id, column, at]: [string, number, number], info) {
				return hasCard(prev.columns, id) && hasColumn(prev.columns, column);
			},
			why: "there's no such card or column",
			run(next, [id, column, at]: [string, number, number]) {
				const col = this.columns[column];
				if (col === undefined) return;
				moveCard(this.columns, next.columns, id, column, Math.min(at, col.cards.length));
			},
		},
		rename_card: {
			pure: true,
			constraints: { title: { minLength: 1 } },
			pre(prev, [id, title]: [string, string], info) {
				return hasCard(prev.columns, id);
			},
			why: "there's no such card",
			run(next, [id, title]: [string, string], ctx) {
				const found = findCard(this.columns, id);
				if (found === null) return;
				const [column, at] = found;
				const col = next.columns[column];
				if (col === undefined) return;
				const card = ctx.make("Card", { id, title });
				const taken = tutuca.apply(col, "takeCard", at);
				next.columns[column] = tutuca.apply(taken, "putCard", card, at);
			},
		},
		remove_card: {
			pure: true,
			pre(prev, [id]: [string], info) {
				return hasCard(prev.columns, id);
			},
			why: "there's no such card",
			run(next, [id]: [string]) {
				const found = findCard(this.columns, id);
				if (found === null) return;
				const [column, at] = found;
				const col = next.columns[column];
				if (col !== undefined) next.columns[column] = tutuca.apply(col, "takeCard", at);
			},
		},
		add_column: {
			pure: true,
			constraints: { title: { minLength: 1 } },
			run(next, [title]: [string], ctx) {
				const cards: Card[] = [];
				next.columns.push(ctx.make("Column", { title, cards }));
			},
		},
		// The whole board from JSON, replacing it: the agent's samples start from here.
		load: {
			pure: true,
			pre(prev, [board]: [BoardJson], info) {
				return allIdsUnique(board.columns.flatMap((column) => column.cards.map((card) => card.id)));
			},
			why: "two cards have the same id",
			run(next, [board]: [BoardJson], ctx) {
				next.columns = board.columns.map((col) =>
					ctx.make("Column", {
						title: col.title,
						cards: col.cards.map((card) => ctx.make("Card", { id: card.id, title: card.title })),
					}),
				);
			},
		},
		// From the column at ctx.sourceKey: shift its card id by columns, to the end of the one
		// it lands in. Past the first or last column it stays.
		shiftCard: {
			sourceKey: { keyOf: "columns" },
			constraints: { by: { int: true } },
			run(next, [id, by]: [string, number], ctx) {
				ctx.stopNext();
				if (ctx.sourceKey === undefined) return;
				const to = ctx.sourceKey + by;
				const column = this.columns[to];
				if (hasColumn(this.columns, to) && column !== undefined)
					moveCard(this.columns, next.columns, id, to, column.cards.length);
			},
		},
		// From the column at ctx.sourceKey: the card id was dropped on one of its cards.
		moveCard: {
			sourceKey: { keyOf: "columns" },
			constraints: { at: { int: true, min: 0 } },
			run(next, [id, at]: [string, number], ctx) {
				ctx.stopNext(); // The board may be inside another component.
				if (ctx.sourceKey !== undefined)
					moveCard(this.columns, next.columns, id, ctx.sourceKey, at);
			},
		},
	},
};

export const register = { Board: "Board", Column: "Column", Card: "Card" };
