// task.js as a pure-tutuca module: a task with its subtasks, due date, priority and labels,
// shown as a row or edited in place.
import { range } from "tutuca/data";
import {
	button,
	div,
	each,
	field,
	form,
	input,
	lookupBind,
	option,
	p,
	provided,
	renderEach,
	select,
	send,
	span,
	targetValue,
	textarea,
	when,
} from "tutuca/view";
import {
	allTasks,
	applyOp,
	checkClass,
	DUES,
	hasTaskId,
	ICON_BTN,
	labelsOf,
	takesCall,
} from "./common.tutuca.ts";
import { dueLabel, dueTone, isIso, isoOfTime } from "./dates.tutuca.ts";

/** The named checks the dates' constraints name (common.js's dateChecks). */
export const checks = {
	/** An ISO date like 2026-01-31, or empty. */
	isoOrEmpty(value: string): boolean {
		return value === "" || isIso(value);
	},
	/** An ISO date like 2026-01-31. */
	iso(value: string): boolean {
		return isIso(value);
	},
};
const DUE = "flex items-center gap-1";
const TITLE = "break-words";
const TITLE_DONE = `${TITLE} line-through opacity-50`;
const TASK_CLASSES = `${DUE} text-error text-success text-warning text-secondary text-base-content/60  checkbox checkbox-sm checkbox-error rounded-full checkbox checkbox-sm checkbox-warning rounded-full checkbox checkbox-sm checkbox-info rounded-full checkbox checkbox-sm rounded-full ${TITLE_DONE}`;

export type TodoTask = {
	id: string;
	title: string;
	description: string;
	projectId: string;
	due: string;
	priority: 4 | 1 | 2 | 3;
	labels: string[];
	isCompleted: boolean;
	isEditing: boolean;
	isExpanded: boolean;
	subtasks: TodoTask[];
	newSubtask: string;
	today: string;
	readonly hasDue: boolean;
	readonly dueText: string;
	readonly dueClass: string;
	readonly checkClass: string;
	readonly titleClass: string;
	readonly hasDescription: boolean;
	readonly hasSubtasks: boolean;
	readonly showSubtasks: boolean;
	readonly subtaskProgress: string;
	readonly labelsText: string;
};
export interface TodoTaskNotifies {
	removeTask(): void;
	moveTask(delta: number): void;
	labelsChanged(labels: string[]): void;
}

// A priority select's value as the priority, null for a value it doesn't offer.
function priorityOf(value: string): 1 | 2 | 3 | 4 | null {
	if (value === "1") return 1;
	if (value === "2") return 2;
	if (value === "3") return 3;
	if (value === "4") return 4;
	return null;
}
// The pure message name(...args) applied to task; task as it was when it takes no such call.
export const TodoTask = {
	meta: { "https://tutuca.dev/meta/classes": { classes: TASK_CLASSES } },
	defaults: {
		id: "",
		title: "",
		description: "",
		projectId: "inbox",
		due: "",
		priority: 4,
		labels: [],
		isCompleted: false,
		isEditing: false,
		isExpanded: true,
		subtasks: [],
		newSubtask: "",
		today: "",
	},
	constraints: {
		due: { check: "isoOrEmpty" },
		today: { check: "isoOrEmpty" },
	},
	// Today, when it isn't given: the day it's made (the original: the day the module loads). Its
	// field's check lets "" through for that, which init then replaces.
	init(next, ctx) {
		if (this.today === "") next.today = isoOfTime(ctx.now());
	},
	queries: {
		get hasDue(): boolean {
			return this.due !== "";
		},
		get dueText(): string {
			return dueLabel(this.due, this.today);
		},
		get dueClass(): string {
			return `${DUE} ${DUES[String(dueTone(this.due, this.today))] ?? ""}`;
		},
		get checkClass(): string {
			return checkClass(this.priority);
		},
		get titleClass(): string {
			return this.isCompleted ? TITLE_DONE : TITLE;
		},
		get hasDescription(): boolean {
			return this.description !== "";
		},
		get hasSubtasks(): boolean {
			return this.subtasks.length > 0;
		},
		get showSubtasks(): boolean {
			return this.isExpanded && this.subtasks.length > 0;
		},
		get subtaskProgress(): string {
			const done = this.subtasks.filter((s) => s.isCompleted).length;
			return `${this.isExpanded ? "▾" : "▸"} ${done}/${this.subtasks.length}`;
		},
		get labelsText(): string {
			return this.labels.map((l) => `@${l}`).join(" ");
		},
	},
	view: div(
		{ class: "flex flex-col border-b border-base-200 last:border-0" },
		when(
			field("isEditing"),
			div(
				{ class: "my-2 flex flex-col gap-2 rounded-box border border-base-300 p-3" },
				input({
					class: "input input-sm input-ghost w-full text-base font-medium",
					"aria-label": "Task name",
					value: field("title"),
					"on:input": send("setTitle", targetValue()),
				}),
				textarea({
					class: "textarea textarea-ghost textarea-sm w-full",
					"aria-label": "Description",
					placeholder: "Description",
					value: field("description"),
					"on:input": send("setDescription", targetValue()),
				}),
				div(
					{ class: "flex flex-wrap items-center gap-2" },
					input({
						type: "date",
						class: "input input-xs w-auto",
						"aria-label": "Due date",
						value: field("due"),
						"on:change": send("setDue", targetValue()),
					}),
					select(
						{
							class: "select select-xs w-auto",
							"aria-label": "Priority",
							value: field("priority"),
							"on:change": send("setPriority", targetValue()),
						},
						option({ value: "1" }, "Priority 1"),
						option({ value: "2" }, "Priority 2"),
						option({ value: "3" }, "Priority 3"),
						option({ value: "4" }, "Priority 4"),
					),
					input({
						class: "input input-xs w-40",
						"aria-label": "Labels",
						placeholder: "@label",
						value: field("labelsText"),
						"on:change": send("setLabelsText", targetValue()),
					}),
					// Only inside an app, which provides its projects.
					when(
						provided("projects"),
						select(
							{
								class: "select select-xs w-auto",
								"aria-label": "Project",
								value: field("projectId"),
								"on:change": send("setProject", targetValue()),
							},
							each(provided("projects"), option({ value: field("id") }, field("name"))),
						),
						"",
					),
				),
				form(
					{ class: "flex gap-2", "on:submit+prevent": send("addSubtask") },
					input({
						class: "input input-xs flex-1",
						"aria-label": "New subtask",
						placeholder: "Add a subtask",
						value: field("newSubtask"),
						"on:input": send("setNewSubtask", targetValue()),
					}),
					button({ type: "submit", class: "btn btn-xs" }, "Add subtask"),
				),
				div(
					{ class: "flex justify-end" },
					button({ class: "btn btn-sm btn-primary", "on:click": send("endEdit") }, "Done"),
				),
			),
			div(
				{ class: "group flex items-start gap-3 py-2" },
				input({
					type: "checkbox",
					class: field("checkClass"),
					"aria-label": "Complete task",
					checked: field("isCompleted"),
					"on:change": send("toggle"),
				}),
				div(
					{ class: "flex min-w-0 flex-1 flex-col gap-0.5" },
					span({ class: field("titleClass"), "on:dblclick": send("beginEdit") }, field("title")),
					when(
						field("hasDescription"),
						p({ class: "truncate text-xs text-base-content/60" }, field("description")),
						"",
					),
					div(
						{ class: "flex flex-wrap items-center gap-2 text-xs" },
						when(field("hasDue"), span({ class: field("dueClass") }, "📅 ", field("dueText")), ""),
						each(
							field("labels"),
							span({ class: "badge badge-ghost badge-xs" }, "@", lookupBind("value")),
						),
						when(
							field("hasSubtasks"),
							button(
								{ class: "link link-hover opacity-60", "on:click": send("toggleExpand") },
								field("subtaskProgress"),
							),
							"",
						),
					),
				),
				div(
					{ class: "flex shrink-0 gap-0.5" },
					button({ class: ICON_BTN, title: "Move up", "on:click": send("moveUp") }, "↑"),
					button({ class: ICON_BTN, title: "Move down", "on:click": send("moveDown") }, "↓"),
					button({ class: ICON_BTN, title: "Edit", "on:click": send("beginEdit") }, "✎"),
					button(
						{ class: `${ICON_BTN} text-error`, title: "Delete", "on:click": send("remove") },
						"🗑",
					),
				),
			),
		),
		when(field("showSubtasks"), div({ class: "ml-8" }, renderEach(field("subtasks"))), ""),
	),
	on: {
		toggle: {
			post(prev, next, []: []) {
				return next.isCompleted !== prev.isCompleted;
			},
			run(next, []: []) {
				// Completing a task completes its subtasks; reopening it leaves them.
				if (this.isCompleted) next.isCompleted = false;
				else {
					next.isCompleted = true;
					next.subtasks = this.subtasks.map((s) => tutuca.apply(s, "complete"));
				}
			},
		},
		// It and its subtasks are done.
		complete: {
			pure: true,
			run(next, []: []) {
				next.isCompleted = true;
				next.subtasks = this.subtasks.map((s) => tutuca.apply(s, "complete"));
			},
		},
		// Its owner's today, which its subtasks share.
		setToday: {
			pure: true,
			constraints: { today: { check: "iso" } },
			run(next, [today]: [string]) {
				next.today = today;
				next.subtasks = this.subtasks.map((s) => tutuca.apply(s, "setToday", today));
			},
		},
		setTitle: {
			pure: true,
			run(next, [title]: [string]) {
				next.title = title;
			},
		},
		setDescription: {
			pure: true,
			run(next, [description]: [string]) {
				next.description = description;
			},
		},
		setDue: {
			pure: true,
			constraints: { due: { check: "isoOrEmpty" } },
			run(next, [due]: [string]) {
				next.due = due;
			},
		},
		// From a select: values it doesn't offer are ignored.
		setPriority: {
			run(next, [priority]: [string]) {
				const level = priorityOf(priority);
				if (level !== null) next.priority = level;
			},
		},
		setLabelsText: {
			run(next, [text]: [string], ctx) {
				const labels = labelsOf(text);
				next.labels = labels;
				ctx.notify("labelsChanged", [[...labels]]);
			},
		},
		// What an agent sets: a priority as a number, the labels as a list, and reopening.
		setPriorityLevel: {
			pure: true,
			run(next, [priority]: [1 | 2 | 3 | 4]) {
				next.priority = priority;
			},
		},
		setLabels: {
			pure: true,
			run(next, [labels]: [string[]]) {
				next.labels = labels;
			},
		},
		reopen: {
			pure: true,
			run(next, []: []) {
				next.isCompleted = false;
			},
		},
		// The pure message name(...args) to its subtask id, at any depth (a no-op without one).
		applyDeep: {
			pure: true,
			// The subtask id, when there's one, takes the call.
			pre(prev, [id, name, args]: [string, string, unknown[]], info) {
				const sub = allTasks(prev.subtasks).find((task) => task.id === id);
				return sub === undefined || takesCall(sub, name, args);
			},
			why(prev, [id, name, args]: [string, string, unknown[]]): string {
				return `subtask ${id} takes no pure message ${name} with these args`;
			},
			run(next, [id, name, args]: [string, string, unknown[]]) {
				for (const i of range(0, this.subtasks.length)) {
					const sub = this.subtasks[i];
					const draft = next.subtasks[i];
					if (sub === undefined || draft === undefined) continue;
					if (sub.id === id) next.subtasks[i] = applyOp(draft, name, args);
					else if (hasTaskId(sub, id))
						next.subtasks[i] = tutuca.apply(draft, "applyDeep", id, name, args);
				}
			},
		},
		// Its subtask id gone, at any depth.
		removeDeep: {
			pure: true,
			run(next, [id]: [string]) {
				const at = this.subtasks.findIndex((sub) => sub.id === id);
				if (at !== -1) {
					next.subtasks.splice(at, 1);
					return;
				}
				for (const i of range(0, this.subtasks.length)) {
					const sub = this.subtasks[i];
					const draft = next.subtasks[i];
					if (sub !== undefined && draft !== undefined && hasTaskId(sub, id))
						next.subtasks[i] = tutuca.apply(draft, "removeDeep", id);
				}
			},
		},
		// Its subtasks move with it.
		setProject: {
			pure: true,
			run(next, [projectId]: [string]) {
				next.projectId = projectId;
				next.subtasks = this.subtasks.map((s) => tutuca.apply(s, "setProject", projectId));
			},
		},
		beginEdit: {
			run(next, []: []) {
				next.isEditing = true;
			},
		},
		endEdit: {
			run(next, []: []) {
				next.isEditing = false;
				const title = this.title.trim();
				next.title = title === "" ? "Untitled" : title;
			},
		},
		toggleExpand: {
			run(next, []: []) {
				next.isExpanded = !this.isExpanded;
			},
		},
		setNewSubtask: {
			run(next, [text]: [string]) {
				next.newSubtask = text;
			},
		},
		addSubtask: {
			post(prev, next, []: []) {
				return prev.newSubtask.trim() === "" || next.subtasks.length === prev.subtasks.length + 1;
			},
			run(next, [], ctx) {
				const title = this.newSubtask.trim();
				if (title === "") return;
				const sub = ctx.make("TodoTask", {
					id: ctx.uuid(),
					title,
					projectId: this.projectId,
					today: this.today,
				});
				next.subtasks.push(sub);
				next.newSubtask = "";
				next.isExpanded = true;
			},
		},
		remove: {
			run(next, [], ctx) {
				ctx.notify("removeTask", []);
			},
		},
		moveUp: {
			run(next, [], ctx) {
				ctx.notify("moveTask", [-1]);
			},
		},
		moveDown: {
			run(next, [], ctx) {
				ctx.notify("moveTask", [1]);
			},
		},
		// From a subtask, which ctx.sourceKey points at.
		removeTask: {
			sourceKey: { keyOf: "subtasks" },
			post(prev, next, []: []) {
				return next.subtasks.length === prev.subtasks.length - 1;
			},
			run(next, [], ctx) {
				if (ctx.sourceKey !== undefined) next.subtasks.splice(ctx.sourceKey, 1);
				ctx.stopNext();
			},
		},
		moveTask: {
			sourceKey: { keyOf: "subtasks" },
			run(next, [delta]: [-1 | 1], ctx) {
				ctx.stopNext();
				const i = ctx.sourceKey;
				if (i === undefined) return;
				const j = i + delta;
				const a = this.subtasks[i];
				const b = this.subtasks[j];
				if (a !== undefined && b !== undefined) {
					next.subtasks[i] = b;
					next.subtasks[j] = a;
				}
			},
		},
		// The app keeps the list of labels; a subtask's pass through its parents to it.
		labelsChanged: {
			run(next, [labels]: [string[]]) {},
		},
	},
};

export const register = { TodoTask: "TodoTask" };
