// The board as a GPUI app: the components of ./kanban.js, with views for a GPUI target
// (gpui/). Nothing in the components changed. The shell's base controls draw nothing of
// their own, so the look is all said here, in the theme's colors.
//
// A card is edited by clicking it; Enter in an input commits what it holds. A card is dragged
// onto a list, where it goes after the list's cards; a list by its header onto another, which
// it goes before: the shell doesn't say where in an element something was dropped.
import { $if, call, eventValue, field, renderEach, send } from "../../dist/tutuca.full.js";
import { gpui } from "../../gpui/src/dialect.js";
import { boardSpec, COMPOSERS, cardSpec, dropOnList, LABELS, listSpec } from "./kanban.js";

const { div, h_flex, v_flex, Button, Input } = gpui.tags;

// Colors are the theme's, so the board is light or dark as the system is, and an input's
// caret (the theme's `foreground`) shows on what is behind it. A label's is its own.
const color = (name) => `theme.colors.${name}`;
const COLORS = {
	page: color("background"),
	list: color("muted"),
	card: color("surface"),
	text: color("foreground"),
	dim: color("muted_foreground"),
	line: color("border"),
};
// What a button is drawn as: its background and its text.
const KINDS = {
	plain: [color("secondary"), color("secondary_foreground")],
	quiet: [color("muted"), color("foreground")],
	main: [color("primary"), color("primary_foreground")],
	danger: [color("destructive"), "#FFFFFF"],
};

const button = (label, on, kind = "plain", extra = {}) =>
	Button(
		{
			class: "cursor_pointer text_sm",
			px: 10,
			py: 5,
			rounded: 6,
			bg: KINDS[kind][0],
			text_color: KINDS[kind][1],
			accessibility_label: label,
			on,
			...extra,
		},
		label,
	);
const click = (name, args) => ({ click: send(name, args) });

// An input that types into a field and commits it with Enter, or its button. Its key is what
// keeps what is typed, whatever else comes and goes beside it.
const composer = ({ key, placeholder, value, type, commit, cancel }) =>
	v_flex(
		{ key, gap: 6 },
		Input({
			key: "input",
			class: "text_sm",
			h: 30,
			px: 8,
			rounded: 6,
			border: 1,
			border_color: color("ring"),
			bg: COLORS.page,
			text_color: COLORS.text,
			placeholder,
			value: field(value),
			on: {
				change: send(type, { text: eventValue() }),
				submit: send(commit, { text: eventValue() }),
			},
		}),
		h_flex(
			{ key: "buttons", gap: 6 },
			button("Save", click(commit, { text: field(value) }), "main"),
			button("Cancel", click(cancel)),
		),
	);

export const defineKanbanGpuiViews = (target) => {
	target.define(cardSpec, {
		main: $if(
			field("editing"),
			v_flex(
				{
					key: "editing",
					p: 8,
					gap: 8,
					rounded: 8,
					border: 1,
					border_color: COLORS.line,
					bg: COLORS.card,
				},
				composer({ key: "title", placeholder: "Title", ...COMPOSERS.editCard }),
				h_flex(
					{ key: "labels", class: "flex_wrap", gap: 4 },
					LABELS.map((label) =>
						Button(
							{
								key: label.name,
								class: "cursor_pointer text_sm",
								px: 8,
								py: 2,
								rounded: 10,
								border: 1,
								border_color: label.color,
								bg: $if(call("hasLabel", label.name), label.color, COLORS.card),
								text_color: $if(call("hasLabel", label.name), "#171924", COLORS.text),
								on: click("toggleLabel", { label: label.name }),
							},
							label.name,
						),
					),
				),
				h_flex({ key: "remove" }, button("Delete", click("remove"), "danger")),
			),
			v_flex(
				{
					key: "card",
					class: "cursor_pointer",
					p: 8,
					gap: 6,
					rounded: 8,
					border: 1,
					border_color: COLORS.line,
					bg: COLORS.card,
					draggable: true,
					dragtype: "card",
					on: click("startEdit"),
				},
				div({ key: "title", class: "text_sm" }, field("title")),
				$if(
					field("hasLabels"),
					h_flex(
						{ key: "labels", class: "flex_wrap", gap: 4 },
						LABELS.map((label) =>
							$if(
								call("hasLabel", label.name),
								div({ key: label.name, w: 28, h: 6, rounded: 3, bg: label.color }),
							),
						),
					),
				),
			),
		),
	});
	target.define(listSpec, {
		main: v_flex(
			{
				class: "flex_none",
				w: 280,
				p: 10,
				gap: 10,
				rounded: 10,
				bg: COLORS.list,
				// Dropped after its cards: the shell doesn't say where among them.
				on: { drop: dropOnList(field("count")) },
			},
			$if(
				field("renaming"),
				composer({ key: "renaming", placeholder: "List title", ...COMPOSERS.renameList }),
				h_flex(
					{ key: "header", class: "items_center", gap: 6, draggable: true, dragtype: "list" },
					Button(
						{
							key: "title",
							class: "flex_1 cursor_pointer font_semibold",
							text_color: COLORS.text,
							accessibility_label: "Rename the list",
							on: click("startRename"),
						},
						field("title"),
					),
					div({ key: "count", class: "text_sm", text_color: COLORS.dim }, field("count")),
					button("×", click("remove"), "quiet", {
						key: "remove",
						accessibility_label: "Remove the list",
					}),
				),
			),
			v_flex({ key: "cards", gap: 6 }, renderEach("cards")),
			$if(
				field("adding"),
				composer({ key: "adding", placeholder: "New card", ...COMPOSERS.addCard }),
				h_flex({ key: "add" }, button("+ Add a card", click("startAdd"), "quiet")),
			),
		),
	});
	target.define(boardSpec, {
		main: v_flex(
			{ class: "size_full", bg: COLORS.page, text_color: COLORS.text },
			h_flex(
				{
					key: "bar",
					class: "items_center flex_none border_b_1",
					px: 16,
					py: 10,
					gap: 12,
					border_color: COLORS.line,
				},
				div({ key: "title", class: "text_xl font_bold" }, field("title")),
				button("+ Add a list", click("startAddList"), "main", { key: "add" }),
			),
			h_flex(
				{ key: "lists", class: "flex_1 items_start overflow_x_scroll", p: 16, gap: 14 },
				renderEach("lists"),
				$if(
					field("addingList"),
					v_flex(
						{ key: "adding", class: "flex_none", w: 280, p: 10, rounded: 10, bg: COLORS.list },
						composer({ key: "composer", placeholder: "New list", ...COMPOSERS.addList }),
					),
				),
			),
		),
	});
	return target;
};
