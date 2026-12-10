// The board as a GTK app: the components of ./kanban.js, with views for a GTK target (gtk/).
// Nothing in the components changed, and nothing is styled by hand: a list is a boxed list
// of rows, a card is a row (its labels said beside its title), what is typed is typed in an
// entry row, as Adwaita has them.
//
// A card is edited by activating its row; Enter in an entry commits what it holds. A card is
// dragged by its row onto a list, where it goes among the list's cards; a list by its header,
// onto the half of another it is to go to: the same messages as the page's drags.
import { $if, call, eventValue, field, renderEach, send } from "../../dist/tutuca.full.js";
import { gtk } from "../../gtk/src/dialect.js";
import { dropAmong } from "../../gtk/src/event-args.js";
import { boardSpec, COMPOSERS, cardSpec, dropOnList, LABELS, listSpec } from "./kanban.js";

const {
	AdwActionRow,
	AdwButtonContent,
	AdwEntryRow,
	AdwHeaderBar,
	AdwToolbarView,
	AdwWindowTitle,
	GtkBox,
	GtkButton,
	GtkFlowBox,
	GtkLabel,
	GtkListBox,
	GtkListBoxRow,
	GtkScrolledWindow,
	GtkToggleButton,
} = gtk.tags;

const click = (name, args) => ({ clicked: send(name, args) });
const column = (attrs, ...children) =>
	GtkBox({ orientation: "vertical", spacing: 6, ...attrs }, ...children);
const boxedList = (...rows) => GtkListBox({ class: "boxed-list", selectionMode: "none" }, ...rows);
const iconButton = (iconName, tooltipText, on, extra = {}) =>
	GtkButton({ iconName, tooltipText, valign: "center", class: "flat", on, ...extra });

// An entry row that types into a field and commits it with Enter, or its apply button.
const entryRow = ({ title, value, type, commit, cancel }) =>
	AdwEntryRow(
		{
			title,
			text: field(value),
			focused: true,
			showApplyButton: true,
			on: {
				changed: send(type, { text: eventValue() }),
				"entry-activated": send(commit, { text: eventValue() }),
				apply: send(commit, { text: eventValue() }),
			},
		},
		iconButton("window-close-symbolic", "Cancel", click(cancel), { slot: "suffix" }),
	);

export const defineKanbanGtkViews = (target) => {
	target.define(cardSpec, {
		main: $if(
			field("editing"),
			GtkListBoxRow(
				{ activatable: false },
				column(
					{ marginTop: 6, marginBottom: 6, marginStart: 6, marginEnd: 6 },
					boxedList(
						entryRow({
							title: "Title",
							...COMPOSERS.editCard,
						}),
					),
					GtkFlowBox(
						{ selectionMode: "none", columnSpacing: 6, rowSpacing: 6 },
						LABELS.map((label) =>
							GtkToggleButton({
								label: label.name,
								class: "pill",
								active: call("hasLabel", label.name),
								on: { toggled: send("toggleLabel", { label: label.name }) },
							}),
						),
					),
					GtkBox(
						{ spacing: 6, halign: "end" },
						GtkButton({ class: "destructive-action", on: click("remove") }, "Delete"),
						GtkButton({ on: click("cancelEdit") }, "Cancel"),
						GtkButton(
							{ class: "suggested-action", on: click("commitEdit", { text: field("draft") }) },
							"Save",
						),
					),
				),
			),
			AdwActionRow(
				{
					title: field("title"),
					useMarkup: false,
					activatable: true,
					draggable: true,
					dragtype: "card",
					on: { activated: send("startEdit") },
				},
				LABELS.map((label) =>
					$if(
						call("hasLabel", label.name),
						GtkLabel({ slot: "suffix", class: "caption dim-label" }, label.name),
					),
				),
			),
		),
	});
	target.define(listSpec, {
		main: column(
			{
				widthRequest: 300,
				valign: "start",
				spacing: 12,
				on: {
					drop: dropOnList(dropAmong("card")),
				},
			},
			GtkBox(
				{ spacing: 6, draggable: true, dragtype: "list" },
				$if(
					field("renaming"),
					GtkBox(
						{ hexpand: true },
						boxedList(
							entryRow({
								title: "List title",
								...COMPOSERS.renameList,
							}),
						),
					),
					GtkButton(
						{
							class: "flat",
							hexpand: true,
							tooltipText: "Rename the list",
							on: click("startRename"),
						},
						GtkLabel({ class: "heading", xalign: 0 }, field("title")),
					),
				),
				GtkLabel({ class: "dim-label numeric" }, field("count")),
				iconButton("user-trash-symbolic", "Remove the list", click("remove")),
			),
			boxedList(
				renderEach("cards"),
				$if(
					field("adding"),
					entryRow({
						title: "New card",
						...COMPOSERS.addCard,
					}),
				),
			),
			$if(
				field("adding"),
				null,
				GtkButton(
					{ class: "flat", halign: "start", on: click("startAdd") },
					AdwButtonContent({ iconName: "list-add-symbolic" }, "Add a card"),
				),
			),
		),
	});
	target.define(boardSpec, {
		main: AdwToolbarView(
			{},
			AdwHeaderBar(
				{ slot: "top" },
				AdwWindowTitle({ slot: "title", title: field("title") }),
				iconButton("list-add-symbolic", "Add a list", click("startAddList"), { slot: "start" }),
			),
			GtkScrolledWindow(
				{ vexpand: true },
				GtkBox(
					{ spacing: 18, marginTop: 18, marginBottom: 18, marginStart: 18, marginEnd: 18 },
					renderEach("lists"),
					$if(
						field("addingList"),
						column(
							{ widthRequest: 300, valign: "start" },
							boxedList(
								entryRow({
									title: "New list",
									...COMPOSERS.addList,
								}),
							),
						),
					),
				),
			),
		),
	});
	return target;
};
