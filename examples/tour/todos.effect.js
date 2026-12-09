// The todos of todos.js, written with Effect's schemas: only the imports differ, and a field
// holding components is a `Component` of tutuca.effect.js, as Effect's `Schema` has no such
// thing. What the view is made of (tags, what is read of the event) is Tutuca's.
import { Schema } from "effect";
import { Component, component, messages } from "../../dist/tutuca.effect.js";
import { abstractPath, index } from "../../dist/tutuca.full.js";

const TodoMsg = messages({ toggle: {}, finish: {} });

export const todoSpec = component({
	name: "Todo",
	model: Schema.Struct({ text: Schema.String, done: Schema.Boolean }),
	messages: TodoMsg,
}).make({
	on: {
		toggle: (draft) => {
			draft.done = !draft.done;
		},
		finish: (draft) => {
			draft.done = true;
		},
	},
	view: (h, m) =>
		h.li(
			{ class: h.if(m.done, "todo done", "todo") },
			h.label(
				h.input({ type: "checkbox", checked: m.done, "on:change": TodoMsg.toggle() }),
				h.span(m.text),
			),
		),
});

const Msg = messages({ type: { text: Schema.String }, add: {}, finishAll: {} });

export const todosSpec = component({
	name: "Todos",
	model: Schema.Struct({
		// What is being typed is the component's to keep, so the box shows what it holds.
		typed: Schema.String,
		todos: Schema.Array(Component(todoSpec)),
	}),
	messages: Msg,
	queries: { left: Schema.String },
}).make({
	queries: {
		get left() {
			const left = this.todos.filter((todo) => !todo.done).length;
			return `${left} left of ${this.todos.length}`;
		},
	},
	on: {
		type: (draft, { text }) => {
			draft.typed = text;
		},
		add: (draft) => {
			const text = draft.typed.trim();
			if (text !== "") draft.todos.push(todoSpec.make({ text }));
			draft.typed = "";
		},
		// Each todo is told to finish: what it does about it is its own.
		finishAll: (draft, _args, context) => {
			for (const at of draft.todos.keys())
				context.sendAt(abstractPath(index("todos", at)), TodoMsg.finish());
		},
	},
	view: (h, m) =>
		h.section(
			h.input({
				placeholder: "What needs to be done?",
				value: m.typed,
				// What is read as the event happens is said with `with`.
				"on:input": Msg.type.with({ text: h.event.value }),
				"on:keydown+enter": Msg.add(),
			}),
			h.button({ "on:click": Msg.finishAll() }, "Finish all"),
			h.ul(m.todos.renderEach()),
			h.p({ class: "left" }, m.left),
		),
});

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
	book: todosBook,
	styles: `
		ul { list-style: none; padding: 0; }
		.todo { margin: 0.3rem 0; }
		.done span { text-decoration: line-through; opacity: 0.6; }
		.left { opacity: 0.6; }
	`,
};
