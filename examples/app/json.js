// A JSON value as a tree of components, viewed or edited in place. No DOM is touched here.
//
// Every value has a main view, read only. The ones that can change also have an edit view that
// looks like it. Nothing in a value says which to show: the editor puts its mode on the view
// stack (PushView(field("mode"), ...)), and every value below it, however deep, is shown
// with that view if it has one: an object and an array too, whose edit view adds the buttons
// that change them. Only null has no edit view: it keeps main. Beside the tree being edited,
// a preview pushes "main" over "edit": the newest push wins, so the same values show read only
// there.
//
// Also here, the other loop hooks: a collection's loop says which item is last (prepare) so
// each row gets its comma (enrich), and keys each row by the item's id (key), so moving an item
// up moves its row and the input in it keeps its focus.
import {
	$if,
	abstractPath,
	component,
	each,
	eventChecked,
	eventValue,
	field,
	html,
	IndexStep,
	infoOf,
	local,
	loopOf,
	message,
	pushView,
	Replace,
	render,
	renderItem,
	Schema,
	send,
} from "../../dist/tutuca.full.js";

// What every value does as an item of a collection: it says upwards that it wants to go, or to
// move up. The buttons for it are in the collection's rows, but a row is where its item is, so
// the click is the item's. The collection, which can do it, does it (sourceStep).
const itemMessages = { remove: {}, moveUp: {} };
const itemNotifies = { removeItem: {}, moveItemUp: {} };
const asItem = {
	remove: (_draft, _args, context) => {
		context.notify(message("removeItem"));
	},
	moveUp: (_draft, _args, context) => {
		context.notify(message("moveItemUp"));
	},
};

export const jsonNullSpec = component({
	name: "JsonNull",
	messages: itemMessages,
	notifies: itemNotifies,
}).make({
	methods: {
		toJson() {
			return null;
		},
	},
	on: asItem,
});

export const jsonBoolSpec = component({
	name: "JsonBool",
	model: Schema.Struct({ value: Schema.Boolean }),
	messages: { ...itemMessages, toggle: {} },
	notifies: itemNotifies,
}).make({
	methods: {
		toJson() {
			return this.value;
		},
	},
	on: {
		...asItem,
		toggle: (draft) => {
			draft.value = !draft.value;
		},
	},
});

// text is what was typed; value follows it whenever it reads as a number.
export const jsonNumberSpec = component({
	name: "JsonNumber",
	model: Schema.Struct({ value: Schema.Number, text: Schema.String }),
	messages: { ...itemMessages, setText: { text: Schema.String } },
	notifies: itemNotifies,
	queries: { is: Schema.Boolean },
}).make({
	methods: {
		toJson() {
			return this.value;
		},
	},
	queries: {
		get is() {
			return this.text.trim() !== "" && Number.isFinite(Number(this.text));
		},
	},
	on: {
		...asItem,
		setText: (draft, args) => {
			draft.text = args.text;
			if (draft.is) draft.value = Number(args.text);
		},
	},
});

export const jsonStringSpec = component({
	name: "JsonString",
	model: Schema.Struct({ value: Schema.String }),
	messages: { ...itemMessages, setValue: { text: Schema.String } },
	notifies: itemNotifies,
}).make({
	methods: {
		toJson() {
			return this.value;
		},
	},
	on: {
		...asItem,
		setValue: (draft, args) => {
			draft.value = args.text;
		},
	},
});

// A value still to be chosen: what a new item or entry starts as. Choosing puts a value of that
// type in its place.
export const CHOICES = {
	null: ["JsonNull", "null"],
	bool: ["JsonBool", "false"],
	number: ["JsonNumber", "0"],
	string: ["JsonString", '""'],
	array: ["JsonArray", "[]"],
	object: ["JsonObject", "{}"],
};
const EMPTY = { JsonNumber: { value: 0, text: "0" } };
export const jsonSelectorSpec = component({
	name: "JsonSelector",
	messages: { ...itemMessages, setTo: { type: Schema.Literals(Object.keys(CHOICES)) } },
	notifies: itemNotifies,
}).make({
	methods: {
		toJson() {
			return null;
		},
	},
	on: {
		...asItem,
		setTo: new Replace((_instance, args, context) => {
			const [name] = CHOICES[args.type];
			return context.make(name, EMPTY[name] ?? {});
		}),
	},
});

// A collection's loop over the field its items are in: each row's comma (no comma after the
// last), and each row known by its item's id.
const rows = (field) => ({
	of: field,
	prepare: (_collection, items) => ({ last: items.length - 1 }),
	identity: (_collection, item) => infoOf(item).id,
	enrich: (_collection, _item, key, { last }) => ({ comma: key === last ? "" : "," }),
});

// What a collection does with what its items ask for. field: where its items are.
const holdsItems = (field) => ({
	removeItem: (draft, _args, context) => {
		const step = context.sourceStep;
		if (step instanceof IndexStep && step.field === field) draft[field].splice(step.index, 1);
		context.stopNotification();
	},
	moveItemUp: (draft, _args, context) => {
		const step = context.sourceStep;
		if (step instanceof IndexStep && step.field === field && step.index > 0) {
			const items = draft[field];
			[items[step.index - 1], items[step.index]] = [items[step.index], items[step.index - 1]];
		}
		context.stopNotification();
	},
	toggle: (draft) => {
		draft.closed = !draft.closed;
	},
});

const holderMessages = { removeItem: {}, moveItemUp: {}, toggle: {}, add: {} };
const holderQueries = { isEmpty: Schema.Boolean, summary: Schema.String };

// How many items, as a closed collection says it.
const countOf = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;

export const jsonArraySpec = component({
	name: "JsonArray",
	model: Schema.Struct({ items: Schema.Array(Schema.Component()), closed: Schema.Boolean }),
	messages: { ...itemMessages, ...holderMessages },
	notifies: itemNotifies,
	queries: holderQueries,
}).make({
	queries: {
		get isEmpty() {
			return this.items.length === 0;
		},
		get summary() {
			return countOf(this.items.length, "item");
		},
	},
	methods: {
		toJson() {
			return this.items.map((item) => item.toJson());
		},
	},
	loops: { rows: rows("items") },
	on: {
		...asItem,
		...holdsItems("items"),
		add: (draft, _args, context) => {
			draft.items.push(context.make(jsonSelectorSpec));
		},
	},
});

export const jsonEntrySpec = component({
	name: "JsonEntry",
	model: Schema.Struct({ key: Schema.String, value: Schema.Component() }),
	messages: { ...itemMessages, setKey: { text: Schema.String } },
	notifies: itemNotifies,
	queries: { quotedKey: Schema.String },
}).make({
	queries: {
		get quotedKey() {
			return JSON.stringify(this.key);
		},
	},
	on: {
		...asItem,
		setKey: (draft, args) => {
			draft.key = args.text;
		},
	},
});

export const jsonObjectSpec = component({
	name: "JsonObject",
	model: Schema.Struct({
		entries: Schema.Array(Schema.Component(jsonEntrySpec)),
		closed: Schema.Boolean,
	}),
	messages: { ...itemMessages, ...holderMessages },
	notifies: itemNotifies,
	queries: holderQueries,
}).make({
	queries: {
		get isEmpty() {
			return this.entries.length === 0;
		},
		get summary() {
			return countOf(this.entries.length, "key");
		},
	},
	methods: {
		toJson() {
			return Object.fromEntries(this.entries.map((entry) => [entry.key, entry.value.toJson()]));
		},
	},
	loops: { rows: rows("entries") },
	on: {
		...asItem,
		...holdsItems("entries"),
		add: (draft, _args, context) => {
			const key = `key${draft.entries.length + 1}`;
			draft.entries.push(
				context.make(jsonEntrySpec, { key, value: context.make(jsonSelectorSpec) }),
			);
		},
	},
});

export const jsonEditorSpec = component({
	name: "JsonEditor",
	model: Schema.Struct({
		value: Schema.Component(),
		// "view" or "edit": the view name put on the stack.
		mode: Schema.String.annotate({ "tutuca/sync": "local" }),
		showText: Schema.Boolean.annotate({ "tutuca/sync": "local" }),
	}),
	messages: { setMode: { mode: Schema.String }, setShowText: { checked: Schema.Boolean } },
	queries: { isEdit: Schema.Boolean, text: Schema.String },
}).make({
	queries: {
		get isEdit() {
			return this.mode === "edit";
		},
		get text() {
			return JSON.stringify(this.value.toJson(), null, 2);
		},
	},
	on: {
		setMode: (draft, args) => {
			draft.mode = args.mode;
		},
		setShowText: (draft, args) => {
			draft.showText = args.checked;
		},
	},
});

export const jsonSpecs = [
	jsonNullSpec,
	jsonBoolSpec,
	jsonNumberSpec,
	jsonStringSpec,
	jsonSelectorSpec,
	jsonArraySpec,
	jsonEntrySpec,
	jsonObjectSpec,
	jsonEditorSpec,
];

// The components for a JSON value, made in scope.
export const fromJson = (scope, json) => {
	if (json === null || json === undefined) return scope.make(jsonNullSpec);
	if (typeof json === "boolean") return scope.make(jsonBoolSpec, { value: json });
	if (typeof json === "number")
		return scope.make(jsonNumberSpec, { value: json, text: String(json) });
	if (typeof json === "string") return scope.make(jsonStringSpec, { value: json });
	if (Array.isArray(json))
		return scope.make(jsonArraySpec, { items: json.map((item) => fromJson(scope, item)) });
	return scope.make(jsonObjectSpec, {
		entries: Object.entries(json).map(([key, value]) =>
			scope.make(jsonEntrySpec, { key, value: fromJson(scope, value) }),
		),
	});
};

export const makeJsonEditor = (scope, json) =>
	scope.make(jsonEditorSpec, { value: fromJson(scope, json), mode: "view", showText: true });

const { div, span, button, input, label, pre, h3 } = html.tags;

const value = abstractPath("value");
// A button that reads as part of the text, and an input as wide as what it holds.
const QUIET = "cursor-pointer border-0 bg-transparent px-0.5 opacity-60 hover:opacity-100";
const EDIT =
	"field-sizing-content min-w-[1ch] border-0 border-b border-dashed border-base-content/30 bg-transparent p-0 outline-none";
const PANE = "min-w-64 flex-1 overflow-x-auto font-mono text-sm leading-relaxed";
const MODE = "json-mode btn btn-sm";
const MODE_ON = "json-mode selected btn btn-sm btn-active";
const punct = (text) => span({ class: "json-punct opacity-40" }, text);
const action = (name, text, title) =>
	button(
		{ class: `json-action json-${name} ${QUIET} text-xs`, title, on: { click: send(name) } },
		text,
	);

// An array or an object, in a view: [] when empty; closed, [ … ] and how many; open, a row for
// each item, with what the view puts beside it.
const collectionView = (open, close, rowExtras, addLabel) =>
	$if(
		field("isEmpty"),
		span(
			{ class: "json-collection inline" },
			punct(open + close),
			addLabel === null ? null : action("add", addLabel, "Add"),
		),
		$if(
			field("closed"),
			span(
				{ class: "json-collection inline" },
				button(
					{ class: `json-toggle ${QUIET}`, title: "Open", on: { click: send("toggle") } },
					`${open}…${close}`,
				),
				span({ class: "json-summary opacity-40" }, field("summary")),
			),
			div(
				{ class: "json-collection open inline" },
				button(
					{ class: `json-toggle ${QUIET}`, title: "Close", on: { click: send("toggle") } },
					open,
				),
				div(
					{ class: "json-block ml-1 block border-l border-base-300 pl-4" },
					each(
						loopOf("rows"),
						div(
							{ class: "json-row block whitespace-nowrap" },
							renderItem(),
							...rowExtras,
							punct(local("comma")),
						),
					),
					addLabel === null ? null : action("add", addLabel, "Add"),
				),
				punct(close),
			),
		),
	);

// A row's buttons. They are inside the row's PathNode, so they are its item's: asItem.
const itemActions = [action("moveUp", "↑", "Move up"), action("remove", "×", "Remove")];

export const defineJsonViews = (target) => {
	target.define(jsonNullSpec, { main: span({ class: "json-null text-warning" }, "null") });
	target.define(jsonBoolSpec, {
		main: span({ class: "json-bool text-warning" }, $if(field("value"), "true", "false")),
		edit: button(
			{
				class: `json-bool json-edit text-warning ${QUIET}`,
				title: "Toggle",
				on: { click: send("toggle") },
			},
			$if(field("value"), "true", "false"),
		),
	});
	target.define(jsonNumberSpec, {
		main: span({ class: "json-number text-info" }, field("value")),
		edit: input({
			class: $if(
				field("is"),
				`json-number json-edit text-info ${EDIT}`,
				`json-number json-edit invalid text-error ${EDIT} border-error`,
			),
			value: field("text"),
			on: { input: send("setText", { text: eventValue() }) },
		}),
	});
	target.define(jsonStringSpec, {
		main: span({ class: "json-string whitespace-nowrap text-success" }, '"', field("value"), '"'),
		edit: span(
			{ class: "json-string whitespace-nowrap text-success" },
			'"',
			input({
				class: `json-edit ${EDIT}`,
				value: field("value"),
				on: { input: send("setValue", { text: eventValue() }) },
			}),
			'"',
		),
	});
	target.define(jsonSelectorSpec, {
		main: span({ class: "json-pending italic opacity-40" }, "…"),
		edit: span(
			{ class: "json-choices inline-flex gap-1" },
			...Object.entries(CHOICES).map(([type, [, text]]) =>
				button(
					{
						class: "json-choice btn btn-xs btn-outline btn-dashed",
						title: type,
						on: { click: send("setTo", { type }) },
					},
					text,
				),
			),
		),
	});
	target.define(jsonArraySpec, {
		main: collectionView("[", "]", [], null),
		edit: collectionView("[", "]", itemActions, "+ item"),
	});
	target.define(jsonEntrySpec, {
		main: span(
			{ class: "json-entry inline" },
			span({ class: "json-key whitespace-nowrap text-secondary" }, field("quotedKey")),
			punct(": "),
			render(value),
		),
		edit: span(
			{ class: "json-entry inline" },
			span(
				{ class: "json-key whitespace-nowrap text-secondary" },
				'"',
				input({
					class: `json-edit ${EDIT}`,
					value: field("key"),
					on: { input: send("setKey", { text: eventValue() }) },
				}),
				'"',
			),
			punct(": "),
			render(value),
			...itemActions,
		),
	});
	target.define(jsonObjectSpec, {
		main: collectionView("{", "}", [], null),
		edit: collectionView("{", "}", [], "+ key"),
	});
	target.define(jsonEditorSpec, {
		main: div(
			{ class: "json-editor flex flex-col gap-3" },
			div(
				{ class: "json-toolbar flex items-center gap-2" },
				button(
					{
						class: $if(field("isEdit"), MODE, MODE_ON),
						on: { click: send("setMode", { mode: "view" }) },
					},
					"View",
				),
				button(
					{
						class: $if(field("isEdit"), MODE_ON, MODE),
						on: { click: send("setMode", { mode: "edit" }) },
					},
					"Edit",
				),
				label(
					{ class: "json-show-text label ml-auto gap-2 text-sm" },
					input({
						class: "checkbox checkbox-sm",
						type: "checkbox",
						checked: field("showText"),
						on: { change: send("setShowText", { checked: eventChecked() }) },
					}),
					" JSON text",
				),
			),
			div(
				{ class: "json-panes flex flex-wrap gap-6" },
				// The mode, on the stack for the whole tree.
				div({ class: `json-pane json-tree ${PANE}` }, pushView(field("mode"), render(value))),
				// While editing, the same tree again, with "main" pushed over "edit".
				$if(
					field("isEdit"),
					div(
						{ class: `json-pane json-preview ${PANE} opacity-85` },
						h3({ class: "text-xs font-semibold uppercase tracking-wide opacity-60" }, "Preview"),
						pushView(field("mode"), pushView("main", render(value))),
					),
				),
			),
			$if(
				field("showText"),
				pre(
					{ class: "json-text overflow-auto rounded-box bg-base-200 p-3 text-xs" },
					field("text"),
				),
			),
		),
	});
};
