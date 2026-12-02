// A kanban board as Trello has one: lists side by side that scroll sideways, cards with colored
// labels, a composer at the foot of each list ("+ Add a card") and one after the last list
// ("+ Add another list"). A card is dragged within its list or to another, a list by its
// header to another place among the lists; a list's title is renamed where it is, and a
// card is edited, labelled and deleted by clicking it. No DOM is touched here.
//
// A drop lands on a list, wherever in it: the list reads where among its cards it landed
// (dropIndex) and which half of itself (dropHalf), and says so upwards. What moves is the
// board's to decide, by what was dragged: a card, from its list to this one, or a list.
import {
	$if,
	among,
	apply,
	ComponentScope,
	call,
	component,
	dropHalf,
	dropIndex,
	eventDrag,
	eventValue,
	field,
	html,
	message,
	on,
	renderEach,
	Schema,
	send,
} from "../../dist/tutuca.full.js";

export const LABELS = [
	{ name: "green", color: "#4bce97" },
	{ name: "yellow", color: "#f5cd47" },
	{ name: "orange", color: "#fea362" },
	{ name: "red", color: "#f87168" },
	{ name: "purple", color: "#9f8fef" },
	{ name: "blue", color: "#579dff" },
];

// The text an edit ends with, trimmed. Empty, whoever ends the edit keeps what it had.
const commitText = (text) => text.trim();

const Text = { text: Schema.String };
const Label = Schema.Literals(LABELS.map((label) => label.name));
// What was dragged (null when it is no one's of the page), before which card of the list it
// was dropped, and on which half of the list.
const Drop = { drag: Schema.Any, at: Schema.Int, half: Schema.Literals(["before", "after"]) };

export const cardSpec = component({
	name: "Card",
	model: Schema.Struct({
		title: Schema.String,
		labels: Schema.Array(Label),
		editing: Schema.Boolean.annotate({ "tutuca/sync": "none" }),
		// What the edit input holds while editing.
		draft: Schema.String.annotate({ "tutuca/sync": "none" }),
	}),
	messages: {
		startEdit: {},
		typeEdit: Text,
		commitEdit: Text,
		cancelEdit: {},
		toggleLabel: { label: Label },
		remove: {},
	},
	notifies: { removeCard: {} },
	queries: {
		hasLabel: { args: [Schema.String], returns: Schema.Boolean },
		hasLabels: Schema.Boolean,
		labelClass: { args: [Schema.String], returns: Schema.String },
	},
}).make({
	queries: {
		hasLabel(name) {
			return this.labels.includes(name);
		},
		get hasLabels() {
			return this.labels.length > 0;
		},
		labelClass(name) {
			return this.labels.includes(name) ? LABEL_ON : LABEL_OFF;
		},
	},
	on: {
		startEdit: (draft) => {
			draft.editing = true;
			draft.draft = draft.title;
		},
		typeEdit: (draft, { text }) => {
			draft.draft = text;
		},
		commitEdit: (draft, { text }) => {
			const title = commitText(text);
			if (title !== "") draft.title = title;
			draft.editing = false;
		},
		cancelEdit: (draft) => {
			draft.editing = false;
		},
		toggleLabel: (draft, { label }) => {
			const at = draft.labels.indexOf(label);
			if (at === -1)
				draft.labels = LABELS.map((l) => l.name).filter(
					(n) => n === label || draft.labels.includes(n),
				);
			else draft.labels.splice(at, 1);
		},
		// A card can't take itself out of its list: it says so upwards.
		remove: {
			run: (_draft, _args, context) => context.notify(message("removeCard")),
			emits: { notify: ["removeCard"] },
		},
	},
});

export const listSpec = component({
	name: "List",
	model: Schema.Struct({
		title: Schema.String,
		cards: Schema.Array(Schema.Component(cardSpec)),
		// The composer at its foot: open, and what it holds.
		adding: Schema.Boolean.annotate({ "tutuca/sync": "none" }),
		newTitle: Schema.String.annotate({ "tutuca/sync": "none" }),
		// Its title being renamed, and what the input holds.
		renaming: Schema.Boolean.annotate({ "tutuca/sync": "none" }),
		nameDraft: Schema.String.annotate({ "tutuca/sync": "none" }),
	}),
	messages: {
		startAdd: {},
		typeNew: Text,
		addCard: Text,
		cancelAdd: {},
		startRename: {},
		typeName: Text,
		commitRename: Text,
		cancelRename: {},
		removeCard: {},
		remove: {},
		dropped: Drop,
		takeCard: { at: Schema.Int },
		putCard: { card: Schema.Component(cardSpec), at: Schema.Int },
	},
	notifies: { removeList: {}, drop: Drop },
	queries: { count: Schema.Int },
}).make({
	queries: {
		get count() {
			return this.cards.length;
		},
	},
	on: {
		startAdd: (draft) => {
			draft.adding = true;
		},
		typeNew: (draft, { text }) => {
			draft.newTitle = text;
		},
		// Adds the card and leaves the composer open for the next, as Trello does.
		addCard: (draft, { text }, context) => {
			const title = commitText(text);
			if (title !== "") draft.cards.push(context.make(cardSpec, { title }));
			draft.newTitle = "";
		},
		cancelAdd: (draft) => {
			draft.adding = false;
			draft.newTitle = "";
		},
		startRename: (draft) => {
			draft.renaming = true;
			draft.nameDraft = draft.title;
		},
		typeName: (draft, { text }) => {
			draft.nameDraft = text;
		},
		commitRename: (draft, { text }) => {
			if (!draft.renaming) return;
			const title = commitText(text);
			if (title !== "") draft.title = title;
			draft.renaming = false;
		},
		cancelRename: (draft) => {
			draft.renaming = false;
		},
		// From a card: which one is the step the notification came by.
		removeCard: (draft, _args, context) => {
			context.stopNotification();
			draft.cards.splice(context.sourceStep.index, 1);
		},
		remove: {
			run: (_draft, _args, context) => context.notify(message("removeList")),
			emits: { notify: ["removeList"] },
		},
		// Something was dropped on this list: where among its cards, and on which half of it.
		// Moving it is the board's, which holds every list.
		dropped: {
			run: (_draft, { drag, at, half }, context) => {
				if (drag !== null) context.notify(message("drop", { drag, at, half }));
			},
			emits: { notify: ["drop"] },
		},
		// What the board moves a card with: out of one list, into another.
		takeCard: {
			pure: true,
			run: (draft, { at }) => {
				draft.cards.splice(at, 1);
			},
		},
		putCard: {
			pure: true,
			run: (draft, { card, at }) => {
				draft.cards.splice(at, 0, card);
			},
		},
	},
});

export const boardSpec = component({
	name: "Board",
	model: Schema.Struct({
		title: Schema.String.annotate({ default: "Board" }),
		lists: Schema.Array(Schema.Component(listSpec)),
		// The composer after the last list.
		addingList: Schema.Boolean.annotate({ "tutuca/sync": "none" }),
		newListTitle: Schema.String.annotate({ "tutuca/sync": "none" }),
	}),
	messages: {
		startAddList: {},
		typeList: Text,
		addList: Text,
		cancelAddList: {},
		removeList: {},
		drop: Drop,
	},
}).make({
	on: {
		startAddList: (draft) => {
			draft.addingList = true;
		},
		typeList: (draft, { text }) => {
			draft.newListTitle = text;
		},
		addList: (draft, { text }, context) => {
			const title = commitText(text);
			if (title !== "") draft.lists.push(context.make(listSpec, { title }));
			draft.newListTitle = "";
		},
		cancelAddList: (draft) => {
			draft.addingList = false;
			draft.newListTitle = "";
		},
		removeList: (draft, _args, context) => {
			context.stopNotification();
			draft.lists.splice(context.sourceStep.index, 1);
		},
		// A drop on the list the notification came from. The drag's path says what was
		// dragged: a list, or a card of a list, each a step further down from here.
		drop: (draft, { drag, at, half }, context) => {
			context.stopNotification();
			const to = context.sourceStep.index;
			const [list, card] = drag.path.steps.slice(context.path.steps.length);
			if (list?.field !== "lists") return;
			if (drag.type === "card" && card?.field === "cards")
				moveCard(draft, list.index, card.index, to, at);
			else if (drag.type === "list" && card === undefined)
				moveList(draft, list.index, to + (half === "after" ? 1 : 0));
		},
	},
});

// The card at index of list from, to position at of list to. Its own place doesn't count once
// it is taken out. Each list changes its cards by its own messages. A drag of what is no longer
// there (another tab moved it meanwhile) moves nothing.
const moveCard = (draft, from, index, to, at) => {
	const card = draft.lists[from]?.cards[index];
	if (card === undefined || draft.lists[to] === undefined) return;
	const target = from === to && at > index ? at - 1 : at;
	if (from === to && target === index) return;
	apply(draft.lists[from], "takeCard", { at: index });
	apply(draft.lists[to], "putCard", { card, at: target });
};
// The list at from, to before the one at `before` (the length for the end).
const moveList = (draft, from, before) => {
	if (draft.lists[from] === undefined) return;
	const target = before > from ? before - 1 : before;
	if (target === from) return;
	const [list] = draft.lists.splice(from, 1);
	draft.lists.splice(target, 0, list);
};

// The views, for a page: margaui's classes.
const { header, h1, h2, section, div, span, button, input } = html.tags;

const LABEL_ON = "h-8 w-9 rounded cursor-pointer ring-2 ring-offset-1 ring-base-content";
const LABEL_OFF = "h-8 w-9 rounded cursor-pointer opacity-60 hover:opacity-100";
// A composer's input: what it holds, Enter to commit, Escape to close.
const composer = ({ placeholder, value, type, commit, cancel }) =>
	input({
		class: "input input-sm w-full",
		placeholder,
		"aria-label": placeholder,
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
			value: "draft",
			type: "typeEdit",
			commit: "commitEdit",
			cancel: "cancelEdit",
		}),
		div(
			{ class: "flex flex-wrap gap-1", role: "group", "aria-label": "Labels" },
			LABELS.map((label) =>
				button({
					class: among(call("labelClass", label.name), [LABEL_ON, LABEL_OFF]),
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
			drop: send("dropped", {
				drag: eventDrag(),
				at: dropIndex('[data-dragtype="card"]'),
				half: dropHalf("x"),
			}),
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
			input({
				class: "input input-sm flex-1 font-semibold",
				"aria-label": "List title",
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
				value: "newTitle",
				type: "typeNew",
				commit: "addCard",
				cancel: "cancelAdd",
			}),
			composerButtons("Add card", "addCard", "newTitle", "cancelAdd"),
		),
		button(
			{ class: "btn btn-ghost btn-sm justify-start", "on:click": send("startAdd") },
			"+ Add a card",
		),
	),
);

const boardView = div(
	{
		class: "flex h-full flex-col",
		style: "background:linear-gradient(135deg,#0c66e4 0%,#6e5dc6 100%)",
	},
	header(
		{ class: "flex items-center gap-2 bg-black/20 px-4 py-2 text-white" },
		h1({ class: "text-lg font-bold" }, field("title")),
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
					value: "newListTitle",
					type: "typeList",
					commit: "addList",
					cancel: "cancelAddList",
				}),
				composerButtons("Add list", "addList", "newListTitle", "cancelAddList"),
			),
			div(
				{ class: "w-72 shrink-0" },
				button(
					{
						class: "btn w-full justify-start border-0 bg-white/25 text-white hover:bg-white/40",
						"on:click": send("startAddList"),
					},
					"+ Add another list",
				),
			),
		),
	),
);

export const specs = [boardSpec, listSpec, cardSpec];
export const defineKanbanViews = (target) => {
	target.define(cardSpec, { main: cardView });
	target.define(listSpec, { main: listView });
	target.define(boardSpec, { main: boardView });
	return target;
};

export const makeScope = () => {
	const scope = new ComponentScope("kanban");
	for (const spec of specs) scope.registerComponent(spec);
	return scope;
};

// A week's board: [title, [[card, labels], ...]] for each list.
const WEEK = [
	[
		"To do",
		[
			["Write the drag and drop docs", ["blue"]],
			["Port the touch support", ["orange", "purple"]],
			["Try the kanban demo", []],
		],
	],
	["Doing", [["Review the event routing", ["red"]]]],
	["Done", [["Ship the drawing example", ["green"]]]],
];
export const makeBoard = ({ lists = WEEK } = {}, scope = makeScope()) =>
	scope.make(boardSpec, {
		title: "This week",
		lists: lists.map(([title, cards]) =>
			scope.make(listSpec, {
				title,
				cards: cards.map(([cardTitle, labels]) =>
					scope.make(cardSpec, { title: cardTitle, labels }),
				),
			}),
		),
	});
