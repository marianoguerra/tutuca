// TodoMVC: the components and their views for a DOM target. No DOM is touched here.
import {
	$if,
	apply,
	component,
	dropHalf,
	eventDrag,
	eventValue,
	field,
	html,
	Loop,
	loopOf,
	message,
	on,
	renderEach,
	Schema,
	send,
} from "../../dist/tutuca.full.js";

// Ends an edit with the text the input holds: an empty one removes the todo.
const finishEditing = (draft, text, context) => {
	const title = text.trim();
	draft.editing = false;
	if (title === "") context.notify(message("removeTodo"));
	else draft.title = title;
};

const Text = { text: Schema.String };
// What was dragged (null when it is no one's of the page), and the half of the todo it was
// dropped on.
const Drop = { drag: Schema.Any, half: Schema.Literals(["before", "after"]) };

export const todoSpec = component({
	name: "Todo",
	model: Schema.Struct({
		title: Schema.String,
		completed: Schema.Boolean,
		editing: Schema.Boolean.annotate({ "tutuca/sync": "none" }),
		// What the edit input holds while editing.
		draft: Schema.String.annotate({ "tutuca/sync": "none" }),
	}),
	messages: {
		toggle: {},
		setCompleted: { completed: Schema.Boolean },
		startEdit: {},
		typeEdit: Text,
		commitEdit: Text,
		cancelEdit: {},
		finishEdit: Text,
		dropOn: Drop,
		remove: {},
	},
	notifies: { removeTodo: {}, moveTodo: Drop },
	queries: { itemClass: Schema.String },
}).make({
	queries: {
		get itemClass() {
			return [this.completed ? "completed" : "", this.editing ? "editing" : ""].join(" ").trim();
		},
	},
	on: {
		toggle: (draft) => {
			draft.completed = !draft.completed;
		},
		// What the list marks it done or not done with: pure, so the list applies it.
		setCompleted: {
			pure: true,
			run: (draft, args) => {
				draft.completed = args.completed;
			},
		},
		startEdit: (draft) => {
			draft.editing = true;
			draft.draft = draft.title;
		},
		typeEdit: (draft, args) => {
			draft.draft = args.text;
		},
		// Enter and Escape in the edit input: the view says which key is which message.
		commitEdit: (draft, args, context) => {
			finishEditing(draft, args.text, context);
		},
		cancelEdit: (draft) => {
			draft.editing = false;
		},
		// The input lost the focus.
		finishEdit: (draft, args, context) => {
			if (draft.editing) finishEditing(draft, args.text, context);
		},
		// Something was dropped on this todo. Moving a todo is the list's to do: it says so
		// upwards, with what was dragged and the half of itself it was dropped on.
		dropOn: (_draft, args, context) => {
			context.notify(message("moveTodo", { drag: args.drag, half: args.half }));
		},
		// A todo can't remove itself: it says so upwards.
		remove: (_draft, _args, context) => {
			context.notify(message("removeTodo"));
		},
	},
});

export const todoAppSpec = component({
	name: "TodoApp",
	model: Schema.Struct({
		todos: Schema.Array(Schema.Component(todoSpec)),
		// "active", "completed", or anything else for all.
		filter: Schema.String.annotate({ "tutuca/sync": "local" }),
		// What the new-todo input holds.
		newTitle: Schema.String.annotate({ "tutuca/sync": "none" }),
	}),
	messages: {
		typeNew: Text,
		addTodo: Text,
		toggleAll: {},
		clearCompleted: {},
		setFilter: { filter: Schema.String },
		removeTodo: {},
		moveTodo: Drop,
	},
	queries: {
		remaining: Schema.Int,
		itemsLeftText: Schema.String,
		hasTodos: Schema.Boolean,
		hasCompleted: Schema.Boolean,
		allCompleted: Schema.Boolean,
		someCompleted: Schema.Boolean,
		allClass: Schema.String,
		activeClass: Schema.String,
		completedClass: Schema.String,
	},
}).make({
	queries: {
		get remaining() {
			return this.todos.filter((todo) => !todo.completed).length;
		},
		get itemsLeftText() {
			return `${this.remaining} ${this.remaining === 1 ? "item" : "items"} left`;
		},
		get hasTodos() {
			return this.todos.length > 0;
		},
		get hasCompleted() {
			return this.remaining < this.todos.length;
		},
		get allCompleted() {
			return this.hasTodos && this.remaining === 0;
		},
		// Some are, and not all: what the "all" checkbox shows as neither on nor off.
		get someCompleted() {
			return this.hasCompleted && !this.allCompleted;
		},
		get allClass() {
			return this.filter !== "active" && this.filter !== "completed" ? "selected" : "";
		},
		get activeClass() {
			return this.filter === "active" ? "selected" : "";
		},
		get completedClass() {
			return this.filter === "completed" ? "selected" : "";
		},
	},
	on: {
		typeNew: (draft, args) => {
			draft.newTitle = args.text;
		},
		addTodo: (draft, args, context) => {
			const title = args.text.trim();
			if (title === "") return;
			draft.todos.push(context.make(todoSpec, { title }));
			draft.newTitle = "";
		},
		toggleAll: (draft) => {
			const completed = !draft.allCompleted;
			for (const todo of draft.todos) apply(todo, "setCompleted", { completed });
		},
		clearCompleted: (draft) => {
			draft.todos = draft.todos.filter((todo) => !todo.completed);
		},
		setFilter: (draft, args) => {
			draft.filter = args.filter;
		},
		removeTodo: (draft, _args, context) => {
			draft.todos.splice(context.sourceStep.index, 1);
			context.stopNotification();
		},
		// A todo was dropped on another. Which was dropped on: the child the notification came
		// from. Which was dragged: the child the drag's path leads to (none, when it is something
		// else that was dragged here, from another list or from outside the page).
		moveTodo: (draft, args, context) => {
			context.stopNotification();
			const dragged = args.drag === null ? null : context.stepTo(args.drag.path);
			if (dragged === null) return;
			const from = dragged.index;
			const onto = context.sourceStep.index;
			if (from === onto) return;
			const [todo] = draft.todos.splice(from, 1);
			// Where the one dropped on is now that the dragged one is out, and the side of it.
			const at = (from < onto ? onto - 1 : onto) + (args.half === "after" ? 1 : 0);
			draft.todos.splice(at, 0, todo);
		},
	},
	loops: {
		visible: new Loop({
			of: "todos",
			filter: (app, todo) =>
				app.filter === "active"
					? !todo.completed
					: app.filter === "completed"
						? todo.completed
						: true,
		}),
	},
});

const { section, header, footer, h1, input, label, button, ul, li, div, span, a } = html.tags;

const ROW =
	"border-b border-base-300 data-[dragging]:opacity-40 data-[draggingover=todo]:bg-primary/10 data-[draggingover=todo]:outline-dashed data-[draggingover=todo]:outline-primary";
// A filter's link: its query says "selected" or "", and the view how each looks.
const filterClass = (query) =>
	$if(field(query), "selected btn btn-xs btn-outline", "btn btn-xs btn-ghost");

export const defineTodoViews = (target) => {
	target.define(todoSpec, {
		main: li(
			{
				// TodoMVC's own state classes, and how a row looks: written as the choice it is.
				class: $if(
					field("editing"),
					$if(field("completed"), `completed editing ${ROW}`, `editing ${ROW}`),
					$if(field("completed"), `completed ${ROW}`, ROW),
				),
				// What can be dragged, and of what kind; and what a drop on it becomes.
				draggable: "true",
				"data-dragtype": "todo",
				on: { drop: send("dropOn", { drag: eventDrag(), half: dropHalf() }) },
			},
			div(
				{ class: $if(field("editing"), "view hidden", "view group flex items-center gap-3 py-2") },
				input({
					class: "toggle checkbox checkbox-sm",
					type: "checkbox",
					checked: field("completed"),
					on: { change: send("toggle") },
				}),
				label(
					{
						class: $if(
							field("completed"),
							"flex-1 break-words line-through opacity-50",
							"flex-1 break-words",
						),
						on: { dblclick: send("startEdit") },
					},
					field("title"),
				),
				button(
					{
						class:
							"destroy btn btn-ghost btn-xs btn-square text-error invisible group-hover:visible",
						title: "Remove",
						on: { click: send("remove") },
					},
					"×",
				),
			),
			$if(
				field("editing"),
				input({
					class: "edit input input-sm my-1 w-full",
					value: field("draft"),
					focused: true,
					on: {
						input: send("typeEdit", { text: eventValue() }),
						// One input, two keys, two messages. Any other key is nobody's.
						keydown: [
							on(send("commitEdit", { text: eventValue() }), { key: "Enter" }),
							on(send("cancelEdit"), { key: "Escape" }),
						],
						blur: send("finishEdit", { text: eventValue() }),
					},
				}),
			),
		),
	});
	target.define(todoAppSpec, {
		main: section(
			{ class: "todoapp flex flex-col gap-2" },
			header(
				{ class: "header flex flex-col gap-2" },
				h1({ class: "text-center text-5xl font-extralight text-base-content/30" }, "todos"),
				input({
					class: "new-todo input w-full",
					placeholder: "What needs to be done?",
					value: field("newTitle"),
					on: {
						input: send("typeNew", { text: eventValue() }),
						keydown: on(send("addTodo", { text: eventValue() }), {
							key: "Enter",
							prevent: true,
						}),
					},
				}),
			),
			$if(
				field("hasTodos"),
				section(
					{ class: "main" },
					// indeterminate has no attribute: it is a property of the element, and is set as
					// one. The label is next to its input, not around it, and says whose it is by the
					// property names of `class` and `for`.
					input({
						id: "toggle-all",
						class: "toggle-all checkbox checkbox-sm",
						type: "checkbox",
						checked: field("allCompleted"),
						indeterminate: field("someCompleted"),
						on: { change: send("toggleAll") },
					}),
					label(
						{ className: "toggle-all-label ml-2 text-sm opacity-70", htmlFor: "toggle-all" },
						" Mark all as complete",
					),
					ul({ class: "todo-list mt-2" }, renderEach(loopOf("visible"), "main")),
				),
			),
			$if(
				field("hasTodos"),
				footer(
					{ class: "footer flex items-center gap-4 py-2 text-sm" },
					span({ class: "todo-count opacity-70" }, field("itemsLeftText")),
					ul(
						{ class: "filters mx-auto flex gap-1" },
						li({}, a({ href: "#/", class: filterClass("allClass") }, "All")),
						li({}, a({ href: "#/active", class: filterClass("activeClass") }, "Active")),
						li({}, a({ href: "#/completed", class: filterClass("completedClass") }, "Completed")),
					),
					$if(
						field("hasCompleted"),
						button(
							{
								class: "clear-completed btn btn-ghost btn-xs",
								on: { click: send("clearCompleted") },
							},
							"Clear completed",
						),
					),
				),
			),
		),
	});
};

// The filter a location hash names: "#/active" is "active", "#/" and anything else "all".
export const filterOfHash = (hash) =>
	hash === "#/active" ? "active" : hash === "#/completed" ? "completed" : "all";
