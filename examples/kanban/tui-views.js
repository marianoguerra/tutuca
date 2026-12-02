// The board in a terminal: the components of ./kanban.js, with views for a terminal target.
// Nothing here is the DOM's, and nothing in the components changed.
//
// A drop lands on a list, as on the page. Where among its cards is read there from the page
// (dropIndex) and here from the screen (DropAmong, below): how many of the list's cards have
// their middle above the pointer. A list is dragged by its header, onto the half of another it
// is to go to, as there. A card is edited with Enter on its title, or a click.
import {
	$if,
	call,
	dropHalf,
	eventDrag,
	eventValue,
	field,
	on,
	renderEach,
	send,
	tui,
} from "../../dist/tutuca.tui.js";
import { boardSpec, cardSpec, LABELS, listSpec } from "./kanban.js";

const { box, text, button, input } = tui.tags;

const row = (attrs, ...children) => box({ direction: "row", gap: 1, ...attrs }, ...children);
const click = (name, args) => ({ click: send(name, args) });

// How wide a list is, and what is left in it for an input: its border, and a card's. Three
// lists fit in 80 columns. A terminal doesn't scroll sideways as the page does: the lists
// that don't fit in it aren't shown.
const LIST_WIDTH = 26;
const INPUT_WIDTH = LIST_WIDTH - 4;

// A composer's input: what it holds, Enter to commit, Escape to close.
const composer = ({ placeholder, value, type, commit, cancel, width = INPUT_WIDTH }) =>
	input({
		width,
		placeholder,
		value: field(value),
		focused: true,
		on: {
			input: send(type, { text: eventValue() }),
			keydown: [
				on(send(commit, { text: eventValue() }), { key: "Enter", prevent: true }),
				on(send(cancel), { key: "Escape" }),
			],
		},
	});
const composerButtons = (label, commit, value, cancel) =>
	row(
		{},
		button({ on: click(commit, { text: field(value) }) }, label),
		button({ on: click(cancel) }, "×"),
	);

// Where among the nodes of a dragtype in the reacting node the pointer is: how many of them
// have their middle above it. All of them without a pointer. What `dropIndex` is on a page,
// read from what the terminal's target laid out (its event context's `laid`).
export class DropAmong {
	constructor(dragtype) {
		this.dragtype = dragtype;
	}
	resolve(context) {
		const { pointer, rect } = context.event;
		const items = context.laid.all().filter((node) => node.attrs.dragtype === this.dragtype);
		if (pointer === null || pointer === undefined) return items.length;
		// From a row of the layout to one of the screen: the reacting node is at both.
		const shift = rect.top - context.laid.y;
		// The pointer is on a cell, whose middle is half a row down.
		return items.filter((item) => item.y + shift + item.height / 2 < pointer.y + 0.5).length;
	}
}

export const defineKanbanTuiViews = (target) => {
	target.define(cardSpec, {
		main: $if(
			field("editing"),
			box(
				{ class: "card", border: true, title: "Edit" },
				composer({
					placeholder: "Card title",
					value: "draft",
					type: "typeEdit",
					commit: "commitEdit",
					cancel: "cancelEdit",
					width: INPUT_WIDTH - 2,
				}),
				// A label that is on says so with a full dot, in its color. Two to a row: a list is
				// narrow.
				[0, 2, 4].map((from) =>
					row(
						{},
						LABELS.slice(from, from + 2).map((label) =>
							button(
								{ color: label.color, on: click("toggleLabel", { label: label.name }) },
								$if(call("hasLabel", label.name), "●", "○"),
								` ${label.name}`,
							),
						),
					),
				),
				row(
					{},
					button({ on: click("commitEdit", { text: field("draft") }) }, "Save"),
					button({ on: click("cancelEdit") }, "Cancel"),
				),
				button({ on: click("remove") }, "Delete"),
			),
			box(
				// What can be dragged, and of what kind.
				{ class: "card", border: true, draggable: true, dragtype: "card" },
				$if(
					field("hasLabels"),
					row(
						{},
						LABELS.map((label) =>
							$if(call("hasLabel", label.name), text({ color: label.color }, "▬▬")),
						),
					),
				),
				// A terminal has a key where a page has a click: Enter on the title edits the card.
				text({ focusable: true, wrap: true, on: click("startEdit") }, field("title")),
			),
		),
	});
	target.define(listSpec, {
		main: box(
			{
				class: "list",
				border: true,
				width: LIST_WIDTH,
				on: {
					drop: send("dropped", {
						drag: eventDrag(),
						at: new DropAmong("card"),
						half: dropHalf("x"),
					}),
				},
			},
			row(
				{ draggable: true, dragtype: "list" },
				$if(
					field("renaming"),
					input({
						width: INPUT_WIDTH - 2,
						value: field("nameDraft"),
						focused: true,
						on: {
							input: send("typeName", { text: eventValue() }),
							keydown: [
								on(send("commitRename", { text: eventValue() }), { key: "Enter", prevent: true }),
								on(send("cancelRename"), { key: "Escape" }),
							],
							blur: send("commitRename", { text: eventValue() }),
						},
					}),
					box(
						{ grow: true },
						text({ focusable: true, bold: true, on: click("startRename") }, field("title")),
					),
				),
				text({ dim: true }, field("count")),
				button({ on: click("remove") }, "×"),
			),
			renderEach("cards"),
			$if(
				field("adding"),
				box(
					{},
					composer({
						placeholder: "A title for this card…",
						value: "newTitle",
						type: "typeNew",
						commit: "addCard",
						cancel: "cancelAdd",
					}),
					composerButtons("Add card", "addCard", "newTitle", "cancelAdd"),
				),
				button({ on: click("startAdd") }, "+ Add a card"),
			),
		),
	});
	target.define(boardSpec, {
		main: box(
			{ class: "board", gap: 1 },
			row(
				{ gap: 2 },
				text({ bold: true }, field("title")),
				$if(
					field("addingList"),
					row(
						{},
						composer({
							placeholder: "List title…",
							value: "newListTitle",
							type: "typeList",
							commit: "addList",
							cancel: "cancelAddList",
						}),
						composerButtons("Add list", "addList", "newListTitle", "cancelAddList"),
					),
					button({ on: click("startAddList") }, "+ Add another list"),
				),
			),
			row({}, renderEach("lists")),
		),
	});
	return target;
};
