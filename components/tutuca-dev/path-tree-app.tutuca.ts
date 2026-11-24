// An app that takes every kind of path step (path-tree-app.js as a pure-tutuca module): the
// leaves, a sidebar that renders what's provided, pages in a map picked by a seq item, todos
// in a filtered loop and in a pushed view inside an each.
import {
	each,
	field,
	h,
	provided,
	pushView,
	render,
	renderEach,
	renderIt,
	seqItem,
} from "tutuca/view";

export type Theme = { label: string };
export const Theme = {
	defaults: { label: "" },
	view: h("span", {}, field("label")),
};

export type Title = { label: string };
export const Title = {
	defaults: { label: "" },
	view: h("span", {}, field("label")),
};

export type Search = { label: string };
export const Search = {
	defaults: { label: "" },
	view: h("span", {}, field("label")),
};

export type Tag = { label: string };
export const Tag = {
	defaults: { label: "" },
	view: h("span", {}, field("label")),
};

export type Sidebar = { search: Search };
export const Sidebar = {
	view: h("nav", {}, render(field("search")), render(provided("theme"))),
};

export type Page = { title: Title; sidebar: Sidebar };
export const Page = {
	view: h("article", {}, render(field("title")), render(field("sidebar"))),
};

export type Todo = { label: string; done: boolean; tags: Tag[] };
export const Todo = {
	defaults: { label: "", done: false, tags: [] },
	views: {
		main: h("li", {}, field("label"), renderEach(field("tags"))),
		row: h("tr", {}, field("label")),
	},
};

export type App = {
	theme: Theme;
	header: Title;
	pages: { [key: string]: Page };
	current: string;
	todos: Todo[];
};
export const App = {
	defaults: { pages: {}, current: "", todos: [] },
	provides: { theme: "theme" },
	loops: {
		open: {
			filter(key: number, todo: Todo): boolean {
				return !todo.done;
			},
		},
	},
	view: h(
		"main",
		{},
		render(field("header"), "compact"),
		render(seqItem("pages", "current")),
		renderEach(field("todos"), "open"),
		h("table", {}, pushView("row", each(field("todos"), h("tbody", {}, renderIt())))),
	),
};
