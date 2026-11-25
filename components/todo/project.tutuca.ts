// project.js as a pure-tutuca module: a project, a named, colored list of tasks.
import {
	button,
	div,
	field,
	h2,
	input,
	option,
	select,
	send,
	span,
	targetValue,
	when,
} from "tutuca/view";
import { COLORS, colorNamed } from "./common.tutuca.ts";

const DOT = "size-3 shrink-0 rounded-full";
// Every class a project's dot can have, one per color.
export const DOT_CLASSES = `${DOT} bg-neutral bg-error bg-warning bg-success bg-info bg-secondary`;

export type TodoProject = {
	id: string;
	name: string;
	color: ProjectColor;
	isEditing: boolean;
	readonly dotClass: string;
	readonly canEdit: boolean;
};
export interface TodoProjectNotifies {
	removeProject(): void;
}

export const TodoProject = {
	meta: { "https://tutuca.dev/meta/classes": { classes: DOT_CLASSES } },
	defaults: { id: "inbox", name: "Inbox", color: "grey", isEditing: false },
	queries: {
		get dotClass(): string {
			return `${DOT} ${COLORS[String(this.color)] ?? ""}`;
		},
		get canEdit(): boolean {
			return this.id !== "inbox";
		},
	},
	view: div(
		{ class: "flex flex-wrap items-center gap-2" },
		span({ class: field("dotClass") }),
		when(
			field("isEditing"),
			div(
				{ class: "flex flex-wrap items-center gap-2" },
				input({
					class: "input input-sm text-xl font-bold",
					"aria-label": "Project name",
					value: field("name"),
					"on:input": send("setName", targetValue()),
				}),
				select(
					{
						class: "select select-sm w-auto",
						"aria-label": "Color",
						value: field("color"),
						"on:change": send("setColor", targetValue()),
					},
					option({ value: "grey" }, "grey"),
					option({ value: "red" }, "red"),
					option({ value: "orange" }, "orange"),
					option({ value: "green" }, "green"),
					option({ value: "blue" }, "blue"),
					option({ value: "violet" }, "violet"),
				),
				button({ class: "btn btn-sm btn-primary", "on:click": send("endRename") }, "Done"),
			),
			h2(
				{
					class: "text-xl font-bold",
					title: "Double-click to rename",
					"on:dblclick": send("beginRename"),
				},
				field("name"),
			),
		),
		when(
			field("canEdit"),
			div(
				{ class: "ml-auto flex gap-1" },
				button({ class: "btn btn-xs btn-ghost", "on:click": send("beginRename") }, "Rename"),
				button({ class: "btn btn-xs btn-ghost text-error", "on:click": send("remove") }, "Delete"),
			),
			"",
		),
	),
	on: {
		beginRename: {
			run(next, []: []) {
				if (this.id !== "inbox") next.isEditing = true;
			},
		},
		setName: {
			run(next, [name]: [string]) {
				next.name = name;
			},
		},
		setColor: {
			run(next, [color]: [string]) {
				const known = colorNamed(color);
				if (known !== null) next.color = known;
			},
		},
		endRename: {
			run(next, []: []) {
				next.isEditing = false;
				const name = this.name.trim();
				next.name = name === "" ? "Untitled" : name;
			},
		},
		remove: {
			run(next, [], ctx) {
				ctx.notify("removeProject", []);
			},
		},
	},
};

export const register = { TodoProject: "TodoProject" };
