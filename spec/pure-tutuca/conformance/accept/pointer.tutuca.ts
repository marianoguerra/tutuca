// Pure messages that make what they hold (their ctx only makes), applied by a holder too, and
// send args that read where the pointer is: the half of an element (dropHalf), how many items
// are before it (dropIndex), its point in an svg (svgPoint), with +capture.
import {
	button,
	div,
	dropHalf,
	dropIndex,
	each,
	field,
	li,
	rect,
	render,
	send,
	sourceKey,
	span,
	svg,
	svgPoint,
	ul,
} from "tutuca/view";

export type Note = { text: string };
export const Note = {
	defaults: { text: "" },
	view: span({ class: "note" }, field("text")),
};

export type Board = { notes: Note[]; log: string[]; point: number[] };
export const Board = {
	defaults: { notes: [], log: [], point: [] },
	on: {
		add: {
			pure: true,
			run(next, [text]: [string], ctx) {
				next.notes.push(ctx.make("Note", { text }));
			},
		},
		half: {
			run(next, [i, half]: [number, "before" | "after"]) {
				next.log.push(`${i} ${half === "after" ? "after" : "before"}`);
			},
		},
		at: {
			run(next, [n]: [number]) {
				next.log.push(`at ${n}`);
			},
		},
		press: {
			run(next, [p]: [[number, number] | null]) {
				if (p === null) next.point = [];
				else next.point = [p[0], p[1]];
			},
		},
	},
	view: div(
		{},
		button({ "on:click": send("add", "new") }, "add"),
		ul(
			{ "on:click": send("at", dropIndex("li")) },
			each(
				field("notes"),
				li(
					{
						"on:click+stop": send("half", sourceKey(), dropHalf()),
						"on:dblclick+stop": send("half", sourceKey(), dropHalf("x")),
					},
					field("text"),
				),
			),
		),
		svg(
			{ viewBox: "0 0 100 100", "on:pointerdown+capture": send("press", svgPoint()) },
			rect({ x: "10", y: "10", width: "20", height: "20" }),
		),
		each(field("log"), span({ class: "log" }, field("it"))),
	),
};

/** Holds a board and fills it through its pure message, which makes the note in its scope. */
export type Holder = { board: Board };
export const Holder = {
	defaults: {},
	on: {
		fill: {
			run(next, [text]: [string]) {
				next.board = tutuca.apply(this.board, "add", text);
			},
		},
	},
	view: div({}, button({ "on:click": send("fill", "held") }, "fill"), render(field("board"))),
};
