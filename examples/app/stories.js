// The todos, as stories: the todo app alone, with no tabs around it and no page under it.

import { ComponentScope } from "../../dist/tutuca.full.js";
import {
	book,
	byAttr,
	byPlaceholder,
	byRole,
	byText,
	checks,
	clicks,
	fires,
	holds,
	nth,
	presses,
	sends,
	shows,
	showsNo,
	story,
	types,
	within,
} from "../../dist/tutuca.test.js";
import { defineTodoViews, todoAppSpec, todoSpec } from "./todos.js";

// What it starts with: `titles`, each a todo not yet done. Made in a scope, as todos added
// later are made in the one of the todo app.
const makeTodos = ({ titles = [] }) => {
	const scope = new ComponentScope("todos");
	scope.registerComponent(todoAppSpec);
	scope.registerComponent(todoSpec);
	return scope.make(todoAppSpec, {
		filter: "all",
		todos: titles.map((title) => scope.make(todoSpec, { title, completed: false })),
	});
};

const newTodo = byPlaceholder("What needs to be done?");
const todo = within(byAttr("class", /\btodo-list\b/), byRole("listitem"));
const toggle = (index) => within(nth(todo, index), byRole("checkbox"));
const titlesAre = (...titles) =>
	holds(`the todos are ${titles.join(", ") || "none"}`, (root) => {
		const have = root.todos.map((each) => each.title);
		return have.length === titles.length && have.every((title, i) => title === titles[i]);
	});

export const todosBook = book("Todos", {
	stories: [
		story("with none, only the input is shown", {
			make: makeTodos,
			acts: [shows(newTodo, { value: "" }), showsNo(todo), showsNo(byText(/left$/))],
		}),
		story("Enter adds what was typed, trimmed, and clears the input", {
			make: makeTodos,
			acts: [
				types(newTodo, "  milk "),
				shows(newTodo, { value: "  milk " }),
				presses(newTodo, "Enter"),
				titlesAre("milk"),
				shows(newTodo, { value: "" }),
				shows(byText("1 item left")),
				types(newTodo, "eggs"),
				presses(newTodo, "Enter"),
				shows(todo, { count: 2 }),
				shows(byText("2 items left")),
			],
		}),
		story("a todo is done and undone by its checkbox, and the done ones cleared", {
			make: makeTodos,
			values: { titles: ["milk", "eggs", "tea"] },
			acts: [
				showsNo(byRole("button", "Clear completed")),
				checks(toggle(1)),
				shows(toggle(1), { attrs: { checked: true } }),
				shows(byText("2 items left")),
				checks(toggle(1), false),
				shows(byText("3 items left")),
				checks(toggle(0)),
				clicks(byRole("button", "Clear completed")),
				titlesAre("eggs", "tea"),
				showsNo(byRole("button", "Clear completed")),
			],
		}),
		story("a todo is edited where it is: Enter keeps it, Escape doesn't", {
			make: makeTodos,
			values: { titles: ["milk", "eggs"] },
			acts: [
				fires(byText("milk"), "dblclick"),
				types(byAttr("class", /\bedit\b/), "oat milk"),
				presses(byAttr("class", /\bedit\b/), "Enter"),
				titlesAre("oat milk", "eggs"),
				showsNo(byAttr("class", /\bedit\b/)),
				fires(byText("eggs"), "dblclick"),
				types(byAttr("class", /\bedit\b/), "no eggs"),
				presses(byAttr("class", /\bedit\b/), "Escape"),
				titlesAre("oat milk", "eggs"),
			],
		}),
		story("a filter shows only its todos, and a todo removes itself", {
			make: makeTodos,
			values: { titles: ["milk", "eggs", "tea"] },
			acts: [
				checks(toggle(0)),
				sends("setFilter", { filter: "active" }),
				shows(todo, { count: 2 }),
				showsNo(byText("milk")),
				sends("setFilter", { filter: "completed" }),
				shows(todo, { count: 1 }),
				clicks(within(todo, byRole("button", "×"))),
				titlesAre("eggs", "tea"),
			],
		}),
	],
});

// The example a playground, and the test beside this, reads: the todos' views and their stories.
export default { views: defineTodoViews, book: todosBook };
