// The board in a page: the components of ./kanban.js, with views for the DOM, styled by
// margaui's classes. All that is the page's is here; the components are the same for the
// terminal (./tui-views.js) and GTK (./gtk-views.js).
import {
	$if,
	call,
	dropIndex,
	eventValue,
	field,
	html,
	on,
	renderEach,
	send,
} from "../../dist/tutuca.full.js";
import { boardSpec, COMPOSERS, cardSpec, dropOnList, LABELS, listSpec } from "./kanban.js";

const { header, h1, h2, section, div, span, button, input } = html.tags;

const LABEL_ON = "h-8 w-9 rounded cursor-pointer ring-2 ring-offset-1 ring-base-content";
const LABEL_OFF = "h-8 w-9 rounded cursor-pointer opacity-60 hover:opacity-100";
// A composer's input: what it holds, Enter to commit, Escape to close; leaving it commits
// too, when `blur` says so.
const composer = ({
	placeholder = null,
	label = placeholder,
	value,
	type,
	commit,
	cancel,
	...more
}) =>
	input({
		class: more.class ?? "input input-sm w-full",
		placeholder,
		"aria-label": label,
		value: field(value),
		focused: true,
		on: {
			input: send(type, { text: eventValue() }),
			keydown: [
				on(send(commit, { text: eventValue() }), { key: "Enter", prevent: true }),
				on(send(cancel), { key: "Escape" }),
			],
			...(more.blur ? { blur: send(commit, { text: eventValue() }) } : {}),
		},
	});
const composerButtons = (label, { commit, value, cancel }) =>
	div(
		{ class: "flex items-center gap-1" },
		button(
			{ class: "btn btn-sm btn-primary", "on:click": send(commit, { text: field(value) }) },
			label,
		),
		button(
			{ class: "btn btn-sm btn-ghost btn-square", "aria-label": "Close", "on:click": send(cancel) },
			"✕",
		),
	);

const cardView = $if(
	field("editing"),
	div(
		{ class: "flex flex-col gap-2 rounded-lg bg-base-100 p-2 shadow" },
		composer({
			placeholder: "Card title",
			...COMPOSERS.editCard,
		}),
		div(
			{ class: "flex flex-wrap gap-1", role: "group", "aria-label": "Labels" },
			LABELS.map((label) =>
				button({
					class: $if(call("hasLabel", label.name), LABEL_ON, LABEL_OFF),
					style: `background:${label.color}`,
					title: label.name,
					"aria-label": `${label.name} label`,
					"on:click": send("toggleLabel", { label: label.name }),
				}),
			),
		),
		div(
			{ class: "flex items-center gap-1" },
			button(
				{
					class: "btn btn-sm btn-primary",
					"on:click": send("commitEdit", { text: field("draft") }),
				},
				"Save",
			),
			button({ class: "btn btn-sm btn-ghost", "on:click": send("cancelEdit") }, "Cancel"),
			button(
				{ class: "btn btn-sm btn-ghost text-error ml-auto", "on:click": send("remove") },
				"Delete",
			),
		),
	),
	div(
		{
			class:
				"group relative flex cursor-pointer flex-col gap-1 rounded-lg bg-base-100 px-3 py-2 pr-8 text-sm shadow-sm hover:ring-2 hover:ring-inset hover:ring-primary data-[dragging]:rotate-2 data-[dragging]:opacity-40",
			draggable: "true",
			"data-dragtype": "card",
			role: "listitem",
			"aria-label": field("title"),
			"on:click": send("startEdit"),
		},
		$if(
			field("hasLabels"),
			div(
				{ class: "flex flex-wrap gap-1" },
				LABELS.map((label) =>
					$if(
						call("hasLabel", label.name),
						span({
							class: "h-2 w-10 rounded-full",
							style: `background:${label.color}`,
							title: label.name,
						}),
					),
				),
			),
		),
		span({ class: "break-words" }, field("title")),
		// What Trello shows on a card under the pointer, instead of a tooltip.
		span(
			{
				class:
					"absolute top-1 right-1 hidden size-6 place-items-center rounded-full bg-base-200 text-xs group-hover:grid",
				"aria-hidden": "true",
			},
			"✎",
		),
	),
);

const listView = section(
	{
		class:
			"flex max-h-full w-72 shrink-0 flex-col gap-2 rounded-xl bg-base-200 p-2 shadow-sm outline-2 outline-dashed outline-offset-2 outline-transparent data-[dragging]:opacity-40 data-[draggingover=card]:outline-primary data-[draggingover=list]:outline-primary",
		role: "region",
		"aria-label": field("title"),
		on: {
			drop: dropOnList(dropIndex('[data-dragtype="card"]')),
		},
	},
	header(
		{
			class: "flex cursor-grab items-center gap-1 px-1",
			draggable: "true",
			"data-dragtype": "list",
		},
		$if(
			field("renaming"),
			composer({
				...COMPOSERS.renameList,
				label: "List title",
				class: "input input-sm flex-1 font-semibold",
				blur: true,
			}),
			h2(
				{
					class: "flex-1 truncate font-semibold",
					title: "Click to rename",
					"on:click": send("startRename"),
				},
				field("title"),
			),
		),
		span({ class: "badge badge-sm badge-ghost" }, field("count")),
		button(
			{
				class: "btn btn-ghost btn-xs btn-square",
				title: "Delete this list",
				"aria-label": "Delete this list",
				"on:click": send("remove"),
			},
			"✕",
		),
	),
	div(
		{ class: "flex min-h-2 flex-col gap-2 overflow-y-auto px-1", role: "list" },
		renderEach("cards"),
	),
	$if(
		field("adding"),
		div(
			{ class: "flex flex-col gap-2 px-1" },
			composer({
				placeholder: "Enter a title for this card…",
				...COMPOSERS.addCard,
			}),
			composerButtons("Add card", COMPOSERS.addCard),
		),
		button(
			{ class: "btn btn-ghost btn-sm justify-start", "on:click": send("startAdd") },
			"+ Add a card",
		),
	),
);

const boardView = div(
	{ class: "flex h-full flex-col bg-base-200" },
	header(
		{ class: "flex items-center gap-2 border-b border-base-300 bg-base-100 px-4 py-3" },
		h1({ class: "text-lg font-semibold tracking-tight" }, field("title")),
	),
	div(
		{ class: "flex flex-1 items-start gap-3 overflow-x-auto p-3" },
		renderEach("lists"),
		$if(
			field("addingList"),
			div(
				{ class: "flex w-72 shrink-0 flex-col gap-2 rounded-xl bg-base-200 p-2" },
				composer({
					placeholder: "Enter list title…",
					...COMPOSERS.addList,
				}),
				composerButtons("Add list", COMPOSERS.addList),
			),
			div(
				{ class: "w-72 shrink-0" },
				button(
					{
						class: "btn btn-ghost w-full justify-start border-dashed border-base-300",
						"on:click": send("startAddList"),
					},
					"+ Add another list",
				),
			),
		),
	),
);

export const defineKanbanViews = (target) => {
	target.define(cardSpec, { main: cardView });
	target.define(listSpec, { main: listView });
	target.define(boardSpec, { main: boardView });
	return target;
};
