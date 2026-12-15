// A kanban board as Trello has one: lists side by side that scroll sideways, cards with colored
// labels, a composer at the foot of each list ("+ Add a card") and one after the last list
// ("+ Add another list"). A card is dragged within its list or to another, a list by its
// header to another place among the lists; a list's title is renamed where it is, and a
// card is edited, labelled and deleted by clicking it.
//
// This file is what every way of showing the board shares: the components, their state, their
// messages and what each does. Nothing here is a page's, a terminal's or GTK's: their views are
// ./web-views.js, ./tui-views.js and ./gtk-views.js, and how each starts is ./main.js, ./tui.js
// and ./gtk.js.
//
// A drop lands on a list, wherever in it: the list reads where among its cards it landed
// (dropAmong, which each target answers from where it showed them) and which half of itself
// (dropHalf), and says so upwards. What moves is the
// board's to decide, by what was dragged: a card, from its list to this one, or a list.
import {
	apply,
	ComponentScope,
	component,
	dropAmong,
	dropHalf,
	eventDrag,
	message,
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
	},
}).make({
	queries: {
		hasLabel(name) {
			return this.labels.includes(name);
		},
		get hasLabels() {
			return this.labels.length > 0;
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

export const specs = [boardSpec, listSpec, cardSpec];

// What every view says to the components, however it shows them. Each composer (an input
// for a title): the field it types into, the message it types with, and the ones that commit
// and cancel it.
export const COMPOSERS = {
	editCard: { value: "draft", type: "typeEdit", commit: "commitEdit", cancel: "cancelEdit" },
	addCard: { value: "newTitle", type: "typeNew", commit: "addCard", cancel: "cancelAdd" },
	renameList: {
		value: "nameDraft",
		type: "typeName",
		commit: "commitRename",
		cancel: "cancelRename",
	},
	addList: { value: "newListTitle", type: "typeList", commit: "addList", cancel: "cancelAddList" },
};
// A drop on a list: what was dragged, on which half of the list (lists are side by side), and
// `at`, where among its cards: as the target says where they are, unless a view says otherwise.
export const dropOnList = (at = dropAmong("card")) =>
	send("dropped", { drag: eventDrag(), at, half: dropHalf("x") });
// What a board is kept under, wherever it runs: a page, a terminal and a window on the same
// document (examples/sync) are the same board.
export const KANBAN_KEY = "tutuca-kanban";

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
