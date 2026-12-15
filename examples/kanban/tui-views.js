// The board in a terminal: the components of ./kanban.js, with views for a terminal target.
// Nothing here is the DOM's, and nothing in the components changed.
//
// A drop lands on a list, as on the page: where among its cards is read from where this target
// laid them out, as the page reads it from the page. A list is dragged by its header, onto the half of another it
// is to go to, as there. A card is edited with Enter on its title, or a click.
import { $if, call, eventValue, field, on, renderEach, send, tui } from "../../dist/tutuca.tui.js";
import { boardSpec, COMPOSERS, cardSpec, dropOnList, LABELS, listSpec } from "./kanban.js";

const { box, text, button, input } = tui.tags;

const row = (attrs, ...children) => box({ direction: "row", gap: 1, ...attrs }, ...children);
const click = (name, args) => ({ click: send(name, args) });

// How wide a list is, and what is left in it for an input: its border, and a card's. Three
// lists fit in 80 columns. A terminal doesn't scroll sideways as the page does: the lists
// that don't fit in it aren't shown.
const LIST_WIDTH = 26;
const INPUT_WIDTH = LIST_WIDTH - 4;

// A composer's input: what it holds, Enter to commit, Escape to close; leaving it commits
// too, when `blur` says so.
const composer = ({
	placeholder,
	value,
	type,
	commit,
	cancel,
	width = INPUT_WIDTH,
	blur = false,
}) =>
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
			...(blur ? { blur: send(commit, { text: eventValue() }) } : {}),
		},
	});
const composerButtons = (label, { commit, value, cancel }) =>
	row(
		{},
		button({ on: click(commit, { text: field(value) }) }, label),
		button({ on: click(cancel) }, "×"),
	);

export const defineKanbanTuiViews = (target) => {
	target.define(cardSpec, {
		main: $if(
			field("editing"),
			box(
				{ class: "card", border: true, title: "Edit" },
				composer({
					placeholder: "Card title",
					...COMPOSERS.editCard,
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
					drop: dropOnList(),
				},
			},
			row(
				{ draggable: true, dragtype: "list" },
				$if(
					field("renaming"),
					composer({ ...COMPOSERS.renameList, width: INPUT_WIDTH - 2, blur: true }),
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
						...COMPOSERS.addCard,
					}),
					composerButtons("Add card", COMPOSERS.addCard),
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
							...COMPOSERS.addList,
						}),
						composerButtons("Add list", COMPOSERS.addList),
					),
					button({ on: click("startAddList") }, "+ Add another list"),
				),
			),
			row({}, renderEach("lists")),
		),
	});
	return target;
};
