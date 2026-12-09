// The todos of todos.js, written with the core alone. What a message reads of the event is an
// `EventArg`, evaluated when the event happens. A key is said with an `On`, around the send.
// And a message goes down, to a todo the list holds, with sendAt and an `AbstractPath`.
import {
	AbstractPath,
	ArrayType,
	BooleanType,
	ComponentSpec,
	ComponentType,
	Element,
	EventArg,
	Field,
	If,
	IndexStep,
	Message,
	MessageHandler,
	On,
	RenderEach,
	Send,
	StringType,
} from "../../dist/tutuca.core.js";

export const todoSpec = new ComponentSpec("Todo", {
	fields: { text: new StringType(), done: new BooleanType() },
	on: {
		toggle: new MessageHandler((draft) => {
			draft.done = !draft.done;
		}),
		finish: new MessageHandler((draft) => {
			draft.done = true;
		}),
	},
});

export const todoView = new Element(
	"li",
	{ class: new If(new Field("done"), "todo done", "todo") },
	{},
	[
		new Element("label", {}, {}, [
			new Element(
				"input",
				{ type: "checkbox", checked: new Field("done") },
				{ change: new Send("toggle") },
			),
			new Element("span", {}, {}, [new Field("text")]),
		]),
	],
);

export const todosSpec = new ComponentSpec("Todos", {
	fields: {
		// What is being typed is the component's to keep, so the box shows what it holds.
		typed: new StringType(),
		todos: new ArrayType(new ComponentType(todoSpec)),
	},
	methods: {
		get left() {
			const left = this.todos.filter((todo) => !todo.done).length;
			return `${left} left of ${this.todos.length}`;
		},
	},
	on: {
		type: new MessageHandler((draft, { text }) => {
			draft.typed = text;
		}),
		add: new MessageHandler((draft) => {
			const text = draft.typed.trim();
			if (text !== "") draft.todos.push(todoSpec.make({ text }));
			draft.typed = "";
		}),
		// Each todo is told to finish: what it does about it is its own.
		finishAll: new MessageHandler((draft, _args, context) => {
			for (const at of draft.todos.keys())
				context.sendAt(new AbstractPath([new IndexStep("todos", at)]), new Message("finish"));
		}),
	},
});

export const todosView = new Element("section", {}, {}, [
	new Element(
		"input",
		{ placeholder: "What needs to be done?", value: new Field("typed") },
		{
			input: new Send("type", { text: new EventArg("value") }),
			keydown: new On(new Send("add"), { key: "Enter" }),
		},
	),
	new Element("button", {}, { click: new Send("finishAll") }, ["Finish all"]),
	new Element("ul", {}, {}, [new RenderEach("todos")]),
	new Element("p", { class: "left" }, {}, [new Field("left")]),
]);

const makeRoot = () =>
	todosSpec.make({
		todos: [todoSpec.make({ text: "Read the core" }), todoSpec.make({ text: "Write a component" })],
	});

import {
	always,
	book,
	byPlaceholder,
	byRole,
	byText,
	changes,
	checks,
	clicks,
	has,
	holds,
	presses,
	shows,
	story,
	types,
} from "../../dist/tutuca.test.js";

const box = byPlaceholder("What needs to be done?");

export const todosBook = book("Todos", {
	// What holds of any run, written or not: exploring types, checks and clicks at random.
	rules: [
		always(
			holds("no todo is blank", (root) => root.todos.every((todo) => todo.text.trim() !== "")),
		),
		always(
			changes("a todo is added one at a time, and none is lost", (before, after) =>
				[0, 1].includes(after.todos.length - before.todos.length),
			),
		),
	],
	// Exploring stops where there are more todos than tell anything new.
	bounds: holds("there are three todos at most", (root) => root.todos.length <= 3),
	// Every message a todo and the list take is handled by some run.
	cover: "messages",
	stories: [
		story("what is typed is added with Enter, and the box is emptied", {
			make: makeRoot,
			acts: [
				types(box, "Try the playground"),
				presses(box, "Enter"),
				shows(byText("Try the playground")),
				shows(byText("3 left of 3")),
				shows(box, { value: "" }),
			],
		}),
		story("nothing typed adds nothing", {
			make: makeRoot,
			acts: [types(box, "   "), presses(box, "Enter"), shows(byText("2 left of 2"))],
		}),
		story("a todo is done by its box, and all of them by one message each", {
			make: makeRoot,
			acts: [
				checks(byRole("checkbox", "Read the core")),
				shows(byText("1 left of 2")),
				clicks(byRole("button", "Finish all")),
				shows(byText("0 left of 2")),
				has({ todos: [{ done: true }, { done: true }] }),
			],
		}),
	],
});

export default {
	root: makeRoot(),
	specs: [todoSpec, todosSpec],
	views: (target) => {
		target.define(todoSpec, { main: todoView });
		target.define(todosSpec, { main: todosView });
	},
	book: todosBook,
	styles: `
		ul { list-style: none; padding: 0; }
		.todo { margin: 0.3rem 0; }
		.done span { text-decoration: line-through; opacity: 0.6; }
		.left { opacity: 0.6; }
	`,
};
