// index.js as a pure-tutuca module, the core of todoist.com: projects with tasks that have due
// dates, priorities, labels and subtasks; inbox, today, upcoming, project, label and search
// views; quick add that parses "Buy milk tomorrow p1 #Errands @shop". QuickAdd and TodoApp are
// here; TodoTask (task.tutuca.ts) and TodoProject (project.tutuca.ts) are imported by type, the
// helpers of dates.js, quickadd.js and common.js by value, one module each, as in JS.
//
// What differs from the original, by what pure-tutuca says:
// - `today` defaults to "" and init makes it the day the component is made (ctx.now()); the
//   original's default is the day the module loads. So the field's check is isoOrEmpty, which
//   lets "" through for init to fill (given "" explicitly, the original refuses it).
// - A pure message is applied by name with tutuca.applyNamed; whether a call fits, by whether
//   it gives ok (the original checks the call against the task's spec, so a run that throws
//   counts as fitting there).
// - The dates are computed from the civil calendar, as Date.UTC does; words split on spaces,
//   tabs and line breaks (the original on any \s).
import { range } from "tutuca/data";
import {
	aside,
	button,
	div,
	each,
	field,
	form,
	h2,
	h3,
	input,
	label,
	lookupBind,
	main,
	p,
	render,
	renderIt,
	send,
	seqItem,
	sourceKey,
	span,
	targetValue,
	when,
	withBinds,
} from "tutuca/view";
import {
	allTasks,
	allUnique,
	applyOp,
	COLOR_NAMES,
	hasTaskId,
	NAV,
	NAV_ACTIVE,
} from "./common.tutuca.ts";
import { dayHeader, isIso, isoOfTime } from "./dates.tutuca.ts";
import type { TodoProject } from "./project.tutuca.ts";
import { DOT_CLASSES } from "./project.tutuca.ts";
import { parseQuickAdd } from "./quickadd.tutuca.ts";
import type { TodoTask } from "./task.tutuca.ts";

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
const NO_ARGS: unknown[] = [];
const NO_PROJECTS: string[] = [];
export type QuickAdd = {
	text: string;
	readonly parsed: QuickAddParse;
	readonly hasPreview: boolean;
	readonly previewTitle: string;
	readonly previewDue: string;
	readonly previewPriority: string;
	readonly previewProject: string;
	readonly previewLabels: string[];
};
export interface QuickAddNotifies {
	addTask(text: string): void;
}

export const QuickAdd = {
	defaults: { text: "" },
	queries: {
		get parsed(): QuickAddParse {
			return parseQuickAdd(this.text, null, NO_PROJECTS);
		},
		get hasPreview(): boolean {
			return this.text.trim() !== "";
		},
		get previewTitle(): string {
			const title = this.parsed.title;
			return title === "" ? "(no title)" : title;
		},
		get previewDue(): string {
			return this.parsed.dueText;
		},
		get previewPriority(): string {
			const priority = this.parsed.priority;
			return priority < 4 ? `p${priority}` : "";
		},
		get previewProject(): string {
			const project = this.parsed.project;
			return project === null ? "" : `#${project}`;
		},
		get previewLabels(): string[] {
			return this.parsed.labels.map((l) => `@${l}`);
		},
	},
	view: form(
		{
			class: "flex flex-col gap-1",
			"aria-label": "Quick add task",
			"on:submit+prevent": send("submit"),
		},
		div(
			{ class: "join w-full" },
			input({
				class: "input input-sm join-item flex-1",
				"aria-label": "Quick add",
				placeholder: "e.g. Buy milk tomorrow p1 #Errands @shop",
				value: field("text"),
				"on:input": send("setText", targetValue()),
			}),
			button({ type: "submit", class: "btn btn-sm btn-primary join-item" }, "Add task"),
		),
		when(
			field("hasPreview"),
			div(
				{ class: "flex flex-wrap items-center gap-1 text-xs" },
				span({ class: "font-medium" }, field("previewTitle")),
				when(
					field("previewDue"),
					span({ class: "badge badge-success badge-xs" }, "📅 ", field("previewDue")),
					"",
				),
				when(
					field("previewPriority"),
					span({ class: "badge badge-error badge-xs" }, field("previewPriority")),
					"",
				),
				when(
					field("previewProject"),
					span({ class: "badge badge-info badge-xs" }, field("previewProject")),
					"",
				),
				each(
					field("previewLabels"),
					span({ class: "badge badge-ghost badge-xs" }, lookupBind("value")),
				),
			),
			"",
		),
	),
	on: {
		setText: {
			run(next, [text]: [string]) {
				next.text = text;
			},
		},
		submit: {
			post(prev, next, []: []) {
				return prev.text.trim() === "" || next.text === "";
			},
			run(next, [], ctx) {
				if (this.text.trim() === "") return;
				ctx.notify("addTask", [this.text]);
				next.text = "";
			},
		},
	},
};

export type TodoView = "inbox" | "today" | "upcoming" | "project" | "label" | "search";
export type PageBinds = {
	title: string;
	isProject: boolean;
	isEmpty: boolean;
	emptyText: string;
	inboxCount: number | string;
	todayCount: number | string;
	inboxClass: string;
	todayClass: string;
	upcomingClass: string;
	hasCompleted: boolean;
};
export type TaskHead = { showHeader: boolean; header: string };
export type VisibleTasks = { entries: [number, TodoTask][]; heads: { [id: string]: TaskHead } };

export type TodoApp = {
	today: string;
	projects: TodoProject[];
	labels: string[];
	tasks: TodoTask[];
	view: TodoView;
	projectIndex: number;
	labelIndex: number | null;
	search: string;
	showCompleted: boolean;
	quickAdd: QuickAdd;
	newProject: string;
	readonly outline: string;
	readonly currentProject: TodoProject | null;
	readonly currentLabel: string | null;
	readonly isDated: boolean;
};
export interface TodoAppAsks {
	/** The real date, which the host knows. */
	today(): string;
}

const EMPTY: { [view: string]: string } = {
	inbox: "Your inbox is clear. Add a task above.",
	today: "Nothing due today. Enjoy!",
	upcoming: "Nothing scheduled.",
	project: "No tasks in this project yet.",
	label: "No tasks with this label.",
	search: "No tasks match your search.",
};

function currentProjectOf(self: Readonly<TodoApp>): TodoProject | null {
	const project = self.projects[self.projectIndex];
	return project === undefined ? null : project;
}
function currentLabelOf(self: Readonly<TodoApp>): string | null {
	if (self.labelIndex === null) return null;
	const found = self.labels[self.labelIndex];
	return found === undefined ? null : found;
}
function matches(task: Readonly<TodoTask>, query: string): boolean {
	return `${task.title} ${task.description}`.toLowerCase().includes(query.toLowerCase());
}
function inView(self: Readonly<TodoApp>, task: Readonly<TodoTask>): boolean {
	if (!self.showCompleted && task.isCompleted) return false;
	const view = self.view;
	if (view === "inbox") return task.projectId === "inbox";
	if (view === "project") {
		const project = currentProjectOf(self);
		return project !== null && task.projectId === project.id;
	}
	if (view === "today") return task.due !== "" && task.due <= self.today;
	if (view === "upcoming") return task.due !== "" && task.due >= self.today;
	if (view === "label") {
		const current = currentLabelOf(self);
		return current !== null && task.labels.includes(current);
	}
	return self.search.trim() !== "" && matches(task, self.search.trim());
}
function groupOf(self: Readonly<TodoApp>, task: Readonly<TodoTask>): string {
	if (self.view === "upcoming") return dayHeader(task.due, self.today);
	return task.due < self.today ? "Overdue" : "Today";
}
function countText(n: number): number | string {
	return n === 0 ? "" : n;
}
function navClass(active: boolean): string {
	return active ? NAV_ACTIVE : NAV;
}
function titleOf(self: Readonly<TodoApp>): string {
	const view = self.view;
	if (view === "inbox") return "Inbox";
	if (view === "today") return "Today";
	if (view === "upcoming") return "Upcoming";
	if (view === "project") {
		const project = currentProjectOf(self);
		return project === null ? "" : project.name;
	}
	if (view === "label") {
		const current = currentLabelOf(self);
		return current === null ? "@null" : `@${current}`;
	}
	return `Search: ${self.search.trim()}`;
}
function pageBinds(self: Readonly<TodoApp>): PageBinds {
	const visible = self.tasks.filter((task) => inView(self, task)).length;
	const open = self.tasks.filter((task) => !task.isCompleted);
	return {
		title: titleOf(self),
		isProject: self.view === "project",
		isEmpty: visible === 0,
		emptyText: EMPTY[String(self.view)] ?? "",
		inboxCount: countText(open.filter((task) => task.projectId === "inbox").length),
		todayCount: countText(open.filter((task) => task.due !== "" && task.due <= self.today).length),
		inboxClass: navClass(self.view === "inbox"),
		todayClass: navClass(self.view === "today"),
		upcomingClass: navClass(self.view === "upcoming"),
		hasCompleted: self.tasks.some((task) => task.isCompleted),
	};
}
// Whether a task, or one under a task, has the id.
function hasTask(tasks: Readonly<TodoTask[]>, id: string): boolean {
	return allTasks(tasks).some((task) => task.id === id);
}
function projectNamed(projects: Readonly<TodoProject[]>, name: string): TodoProject | undefined {
	return projects.find((pr) => pr.name.toLowerCase() === name.toLowerCase());
}
// What an agent does to a task by its id, at any depth: the pure message name(...args).
function onTask(
	tasks: Readonly<TodoTask[]>,
	next: TodoTask[],
	id: string,
	name: string,
	args: Readonly<unknown[]>,
): void {
	for (const i of range(0, tasks.length)) {
		const task = tasks[i];
		const draft = next[i];
		if (task === undefined || draft === undefined) continue;
		if (task.id === id) next[i] = applyOp(draft, name, args);
		else if (hasTaskId(task, id)) next[i] = tutuca.apply(draft, "applyDeep", id, name, [...args]);
	}
}
function addLabels(next: string[], labels: Readonly<string[]>): void {
	for (const l of labels) if (!next.includes(l)) next.push(l);
}
function indent(depth: number): string {
	return range(0, depth)
		.map((i) => "  ")
		.join("");
}
function taskLine(
	task: Readonly<TodoTask>,
	projects: Readonly<TodoProject[]>,
	depth: number,
): string {
	const found = projects.find((pr) => pr.id === task.projectId);
	const project = found === undefined ? task.projectId : found.name;
	const parts = [
		`${indent(depth)}- [${task.isCompleted ? "x" : " "}] ${task.id} "${task.title}"`,
		task.due === "" ? "" : `due ${task.due}`,
		task.priority < 4 ? `p${task.priority}` : "",
		`#${project}`,
		...task.labels.map((l) => `@${l}`),
	];
	return [
		parts.filter((part) => part !== "").join(" "),
		...task.subtasks.map((s) => taskLine(s, projects, depth + 1)),
	].join("\n");
}

const APP_CLASSES = `${NAV} ${NAV_ACTIVE} ${DOT_CLASSES}`;

export const TodoApp = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Todos",
			icon: "✅",
			description: "Projects, labels and due dates.",
		},
		"https://tutuca.dev/meta/agent": {
			prompt:
				"A todo list like Todoist: projects (Inbox first), labels, and tasks with subtasks, each with an id, a title, an optional due date (YYYY-MM-DD), a priority (1 highest, 4 none) and labels. add_task takes a quick-add line: 'Buy milk tomorrow p1 #Errands @shop' is the task Buy milk, due tomorrow, priority 1, in Errands, labelled shop (due words: today, tomorrow, weekday names, next week, 'in 3 days', 'jan 5'). Everything else names a task by its id from the outline.",
			summary: "outline",
			tools: [
				{
					name: "add_task",
					kind: "message",
					target: "addTask",
					description: "Add a task from a quick-add line.",
					params: ["text"],
					result: null,
				},
				{
					name: "complete_task",
					kind: "message",
					target: null,
					description: "Complete a task, and its subtasks.",
					params: ["id"],
					result: null,
				},
				{
					name: "reopen_task",
					kind: "message",
					target: null,
					description: "Open a completed task again.",
					params: ["id"],
					result: null,
				},
				{
					name: "rename_task",
					kind: "message",
					target: null,
					description: "Change a task's title.",
					params: ["id", "title"],
					result: null,
				},
				{
					name: "set_description",
					kind: "message",
					target: null,
					description: "Change a task's description.",
					params: ["id", "description"],
					result: null,
				},
				{
					name: "set_due",
					kind: "message",
					target: null,
					description: 'Set a task\'s due date, YYYY-MM-DD, or "" for none.',
					params: ["id", "due"],
					result: null,
				},
				{
					name: "set_priority",
					kind: "message",
					target: null,
					description: "Set a task's priority: 1 highest, 4 none.",
					params: ["id", "priority"],
					result: null,
				},
				{
					name: "set_labels",
					kind: "message",
					target: null,
					description: "Set a task's labels.",
					params: ["id", "labels"],
					result: null,
				},
				{
					name: "move_task",
					kind: "message",
					target: null,
					description: "Move a task, with its subtasks, to a project by name.",
					params: ["id", "project"],
					result: null,
				},
				{
					name: "remove_task",
					kind: "message",
					target: null,
					description: "Remove a task, with its subtasks.",
					params: ["id"],
					result: null,
				},
				{
					name: "add_project",
					kind: "message",
					target: null,
					description: "Add a project.",
					params: ["name"],
					result: null,
				},
				{
					name: "clear_completed",
					kind: "message",
					target: "clearCompleted",
					description: "Remove every completed task.",
					params: NO_PROJECTS,
					result: null,
				},
			],
			skills: {
				"planning.md":
					"Due dates are relative to today, in the outline. Overdue means due before today and not completed. Priority 1 is for what can't wait; most tasks have none (4). Put a task in a project when its name says where it belongs; else leave it in the Inbox.",
			},
		},
		"https://tutuca.dev/meta/classes": { classes: APP_CLASSES },
	},
	defaults: {
		today: "",
		projects: [],
		labels: [],
		tasks: [],
		view: "inbox",
		projectIndex: 0,
		labelIndex: null,
		search: "",
		showCompleted: false,
		newProject: "",
	},
	constraints: {
		today: { check: "isoOrEmpty" },
		projects: { minLength: 1 },
		projectIndex: { keyOf: "projects" },
		labelIndex: { keyOf: "labels" },
	},
	sync: {
		view: "local",
		projectIndex: "local",
		labelIndex: "local",
		search: "none",
		showCompleted: "local",
		newProject: "none",
	},
	invariants: {
		inboxFirst() {
			const first = this.projects[0];
			return first !== undefined && first.id === "inbox";
		},
		uniqueProjectIds() {
			return allUnique(this.projects.map((pr) => pr.id));
		},
		tasksInProjects() {
			const ids = this.projects.map((pr) => pr.id);
			return allTasks(this.tasks).every((task) => ids.includes(task.projectId));
		},
		tasksKnowToday() {
			return allTasks(this.tasks).every((task) => task.today === this.today);
		},
		labelViewHasLabel() {
			return this.view !== "label" || this.labelIndex !== null;
		},
	},
	provides: { projects: "projects" },
	// Today, when it isn't given: the day it's made (the original: the day the module loads). Its
	// field's check lets "" through for that, which init then replaces.
	init(next, ctx) {
		if (this.today === "") next.today = isoOfTime(ctx.now());
	},
	queries: {
		// Today, the projects and labels, and every task with its id, for an agent.
		get outline(): string {
			const tasks = this.tasks.map((task) => taskLine(task, this.projects, 0)).join("\n");
			const labels = this.labels.map((l) => `@${l}`).join(" ");
			const projects = this.projects.map((pr) => pr.name).join(", ");
			return `Today is ${this.today}. Projects: ${projects}. Labels: ${labels === "" ? "none" : labels}.\n${tasks === "" ? "No tasks." : tasks}`;
		},
		get currentProject(): TodoProject | null {
			return currentProjectOf(this);
		},
		get currentLabel(): string | null {
			return currentLabelOf(this);
		},
		get isDated(): boolean {
			return this.view === "today" || this.view === "upcoming";
		},
	},
	binds: {
		page() {
			return pageBinds(this);
		},
	},
	loops: {
		navProjects: {
			// The inbox has its own entry.
			filter(key: number, project: TodoProject): boolean {
				return key !== 0;
			},
			enrich(key: number, project: TodoProject) {
				const active = this.view === "project" && this.projectIndex === key;
				const n = this.tasks.filter(
					(task) => !task.isCompleted && task.projectId === project.id,
				).length;
				return { count: countText(n), navClass: navClass(active), dot: project.dotClass };
			},
		},
		navLabels: {
			enrich(key: number, name: string) {
				const active = this.view === "label" && this.labelIndex === key;
				const n = this.tasks.filter(
					(task) => !task.isCompleted && task.labels.includes(name),
				).length;
				return { count: countText(n), navClass: navClass(active) };
			},
		},
		// The tasks of the view; dated views sort by due date and head each group.
		visible: {
			prepare(items: TodoTask[]): VisibleTasks {
				const entries: [number, TodoTask][] = [];
				for (const i of range(0, items.length)) {
					const task = items[i];
					if (task !== undefined && inView(this, task)) entries.push([i, task]);
				}
				const heads: { [id: string]: TaskHead } = {};
				if (this.view !== "today" && this.view !== "upcoming") return { entries, heads };
				entries.sort((a, b) => {
					const x = a[1];
					const y = b[1];
					if (x.due < y.due) return -1;
					if (x.due > y.due) return 1;
					return x.priority - y.priority;
				});
				let last: string | null = null;
				for (const entry of entries) {
					const task = entry[1];
					const header = groupOf(this, task);
					heads[task.id] = { showHeader: header !== last, header };
					last = header;
				}
				return { entries, heads };
			},
			iter(items: TodoTask[], prepared: VisibleTasks): [number, TodoTask][] {
				return prepared.entries;
			},
			key(key: number, task: TodoTask): string {
				return task.id;
			},
			enrich(key: number, task: TodoTask, prepared: VisibleTasks): TaskHead {
				const head = prepared.heads[task.id];
				return head === undefined ? { showHeader: false, header: "" } : head;
			},
		},
	},
	view: withBinds(
		"page",
		div(
			{
				class:
					"flex min-h-[32rem] flex-col overflow-hidden rounded-box border border-base-300 bg-base-100 md:flex-row",
			},
			aside(
				{ class: "flex w-full shrink-0 flex-col gap-1 bg-base-200 p-3 md:w-64" },
				input({
					class: "input input-sm mb-2 w-full",
					type: "search",
					"aria-label": "Search",
					placeholder: "Search",
					value: field("search"),
					"on:input": send("setSearch", targetValue()),
				}),
				button(
					{ class: lookupBind("inboxClass"), "on:click": send("openView", "inbox") },
					"📥 Inbox",
					span({ class: "ml-auto text-xs opacity-60" }, lookupBind("inboxCount")),
				),
				button(
					{ class: lookupBind("todayClass"), "on:click": send("openView", "today") },
					"📅 Today",
					span({ class: "ml-auto text-xs opacity-60" }, lookupBind("todayCount")),
				),
				button(
					{ class: lookupBind("upcomingClass"), "on:click": send("openView", "upcoming") },
					"🗓 Upcoming",
				),
				h3({ class: "mt-3 px-3 text-xs font-semibold uppercase opacity-60" }, "Projects"),
				each(
					field("projects"),
					button(
						{ class: lookupBind("navClass"), "on:click": send("openProject", sourceKey()) },
						span({ class: lookupBind("dot") }),
						field("name"),
						span({ class: "ml-auto text-xs opacity-60" }, lookupBind("count")),
					),
					"navProjects",
				),
				form(
					{
						class: "flex gap-1 px-1",
						"aria-label": "Add project",
						"on:submit+prevent": send("addProject"),
					},
					input({
						class: "input input-xs flex-1",
						"aria-label": "New project",
						placeholder: "New project",
						value: field("newProject"),
						"on:input": send("setNewProject", targetValue()),
					}),
					button({ type: "submit", class: "btn btn-xs" }, "+"),
				),
				h3({ class: "mt-3 px-3 text-xs font-semibold uppercase opacity-60" }, "Labels"),
				each(
					field("labels"),
					button(
						{ class: lookupBind("navClass"), "on:click": send("openLabel", sourceKey()) },
						"@",
						lookupBind("value"),
						span({ class: "ml-auto text-xs opacity-60" }, lookupBind("count")),
					),
					"navLabels",
				),
			),
			main(
				{ class: "flex min-w-0 flex-1 flex-col gap-3 p-4" },
				when(
					lookupBind("isProject"),
					render(seqItem("projects", "projectIndex")),
					h2({ class: "text-xl font-bold" }, lookupBind("title")),
				),
				render(field("quickAdd")),
				div(
					{ class: "flex flex-col" },
					each(
						field("tasks"),
						div(
							{},
							when(
								lookupBind("showHeader"),
								h3(
									{ class: "mt-3 border-b border-base-300 pb-1 text-sm font-semibold" },
									lookupBind("header"),
								),
								"",
							),
							renderIt(),
						),
						"visible",
					),
				),
				when(
					lookupBind("isEmpty"),
					p({ class: "py-8 text-center text-sm opacity-60" }, lookupBind("emptyText")),
					"",
				),
				div(
					{
						class:
							"mt-auto flex flex-wrap items-center gap-3 border-t border-base-200 pt-3 text-xs",
					},
					label(
						{ class: "flex items-center gap-1" },
						input({
							type: "checkbox",
							class: "checkbox checkbox-xs",
							checked: field("showCompleted"),
							"on:change": send("setShowCompleted", targetValue()),
						}),
						"Show completed",
					),
					when(
						lookupBind("hasCompleted"),
						button(
							{ class: "btn btn-xs btn-ghost", "on:click": send("clearCompleted") },
							"Clear completed",
						),
						"",
					),
				),
			),
		),
	),
	on: {
		openView: {
			run(next, [view]: ["inbox" | "today" | "upcoming"]) {
				next.view = view;
			},
		},
		openProject: {
			constraints: { key: { keyOf: "projects" } },
			run(next, [key]: [number]) {
				next.projectIndex = key;
				next.view = key === 0 ? "inbox" : "project";
			},
		},
		openLabel: {
			constraints: { key: { keyOf: "labels" } },
			run(next, [key]: [number]) {
				next.labelIndex = key;
				next.view = "label";
			},
		},
		setSearch: {
			run(next, [search]: [string]) {
				next.search = search;
				if (search.trim() !== "") next.view = "search";
				else if (this.view === "search") next.view = "inbox";
			},
		},
		setShowCompleted: {
			run(next, [show]: [boolean]) {
				next.showCompleted = show;
			},
		},
		clearCompleted: {
			post(prev, next, []: []) {
				return next.tasks.every((task) => !task.isCompleted);
			},
			run(next, []: []) {
				next.tasks = this.tasks.filter((task) => !task.isCompleted);
			},
		},
		setNewProject: {
			run(next, [text]: [string]) {
				next.newProject = text;
			},
		},
		addProject: {
			run(next, [], ctx) {
				const name = this.newProject.trim();
				if (name === "") return;
				const id = ctx.uuid();
				const color = COLOR_NAMES[this.projects.length % 6];
				next.projects.push(ctx.make("TodoProject", { id, name, color }));
				next.newProject = "";
				next.projectIndex = this.projects.length;
				next.view = "project";
			},
		},
		// From the shown project's header; its tasks move to the inbox.
		removeProject: {
			sourceKey: { keyOf: "projects" },
			run(next, [], ctx) {
				ctx.stopNext();
				const key = ctx.sourceKey;
				if (key === undefined || key === 0) return;
				const project = this.projects[key];
				if (project === undefined) return;
				next.tasks = this.tasks.map((task) =>
					task.projectId === project.id ? tutuca.apply(task, "setProject", "inbox") : task,
				);
				next.projects.splice(key, 1);
				next.projectIndex = 0;
				if (this.view === "project") next.view = "inbox";
			},
		},
		// The agent's, on a task by its id.
		complete_task: {
			pure: true,
			pre(prev, [id]: [string], info) {
				return hasTask(prev.tasks, id);
			},
			why(prev, [id]: [string]): string {
				return `there's no task ${id}`;
			},
			run(next, [id]: [string]) {
				onTask(this.tasks, next.tasks, id, "complete", NO_ARGS);
			},
		},
		reopen_task: {
			pure: true,
			pre(prev, [id]: [string], info) {
				return hasTask(prev.tasks, id);
			},
			why(prev, [id]: [string]): string {
				return `there's no task ${id}`;
			},
			run(next, [id]: [string]) {
				onTask(this.tasks, next.tasks, id, "reopen", NO_ARGS);
			},
		},
		rename_task: {
			pure: true,
			constraints: { title: { minLength: 1 } },
			pre(prev, [id, title]: [string, string], info) {
				return hasTask(prev.tasks, id);
			},
			why(prev, [id, title]: [string, string]): string {
				return `there's no task ${id}`;
			},
			run(next, [id, title]: [string, string]) {
				onTask(this.tasks, next.tasks, id, "setTitle", [title]);
			},
		},
		set_description: {
			pure: true,
			pre(prev, [id, description]: [string, string], info) {
				return hasTask(prev.tasks, id);
			},
			why(prev, [id, description]: [string, string]): string {
				return `there's no task ${id}`;
			},
			run(next, [id, description]: [string, string]) {
				onTask(this.tasks, next.tasks, id, "setDescription", [description]);
			},
		},
		set_due: {
			pure: true,
			constraints: { due: { check: "isoOrEmpty" } },
			pre(prev, [id, due]: [string, string], info) {
				return hasTask(prev.tasks, id);
			},
			why(prev, [id, due]: [string, string]): string {
				return `there's no task ${id}`;
			},
			run(next, [id, due]: [string, string]) {
				onTask(this.tasks, next.tasks, id, "setDue", [due]);
			},
		},
		set_priority: {
			pure: true,
			pre(prev, [id, priority]: [string, 1 | 2 | 3 | 4], info) {
				return hasTask(prev.tasks, id);
			},
			why(prev, [id, priority]: [string, 1 | 2 | 3 | 4]): string {
				return `there's no task ${id}`;
			},
			run(next, [id, priority]: [string, 1 | 2 | 3 | 4]) {
				onTask(this.tasks, next.tasks, id, "setPriorityLevel", [priority]);
			},
		},
		set_labels: {
			pure: true,
			pre(prev, [id, labels]: [string, string[]], info) {
				return hasTask(prev.tasks, id);
			},
			why(prev, [id, labels]: [string, string[]]): string {
				return `there's no task ${id}`;
			},
			run(next, [id, labels]: [string, string[]]) {
				onTask(this.tasks, next.tasks, id, "setLabels", [labels]);
				addLabels(next.labels, labels);
			},
		},
		move_task: {
			pure: true,
			pre(prev, [id, project]: [string, string], info) {
				return hasTask(prev.tasks, id) && projectNamed(prev.projects, project) !== undefined;
			},
			why(prev, [id, project]: [string, string]): string {
				if (!hasTask(prev.tasks, id)) return `there's no task ${id}`;
				return `there's no project ${project}; there are ${prev.projects.map((pr) => pr.name).join(", ")}`;
			},
			run(next, [id, project]: [string, string]) {
				const named = projectNamed(this.projects, project);
				if (named !== undefined) onTask(this.tasks, next.tasks, id, "setProject", [named.id]);
			},
		},
		remove_task: {
			pure: true,
			pre(prev, [id]: [string], info) {
				return hasTask(prev.tasks, id);
			},
			why(prev, [id]: [string]): string {
				return `there's no task ${id}`;
			},
			run(next, [id]: [string]) {
				const at = this.tasks.findIndex((task) => task.id === id);
				if (at !== -1) {
					next.tasks.splice(at, 1);
					return;
				}
				next.tasks = this.tasks.map((task) =>
					hasTaskId(task, id) ? tutuca.apply(task, "removeDeep", id) : task,
				);
			},
		},
		add_project: {
			constraints: { name: { minLength: 1 } },
			pre(prev, [name]: [string], info) {
				return projectNamed(prev.projects, name) === undefined;
			},
			why(prev, [name]: [string]): string {
				return `there's a project ${name} already`;
			},
			run(next, [name]: [string], ctx) {
				const color = COLOR_NAMES[this.projects.length % 6];
				next.projects.push(ctx.make("TodoProject", { id: ctx.uuid(), name, color }));
			},
		},
		// From QuickAdd: parses text against today and the project names.
		addTask: {
			run(next, [text]: [string], ctx) {
				ctx.stopNext();
				const names = this.projects.map((pr) => pr.name);
				const parsed = parseQuickAdd(text, this.today, names);
				if (parsed.title === "") return;
				const named = this.projects.find((pr) => pr.name === parsed.project);
				const here = this.view === "project" ? currentProjectOf(this) : this.projects[0];
				const project = named === undefined ? here : named;
				if (project === undefined || project === null) return;
				const due = parsed.due !== "" ? parsed.due : this.view === "today" ? this.today : "";
				const task = ctx.make("TodoTask", {
					id: ctx.uuid(),
					title: parsed.title,
					projectId: project.id,
					due,
					priority: parsed.priority,
					labels: parsed.labels,
					today: this.today,
				});
				next.tasks.push(task);
				addLabels(next.labels, parsed.labels);
			},
		},
		removeTask: {
			sourceKey: { keyOf: "tasks" },
			post(prev, next, []: []) {
				return next.tasks.length === prev.tasks.length - 1;
			},
			run(next, [], ctx) {
				if (ctx.sourceKey !== undefined) next.tasks.splice(ctx.sourceKey, 1);
				ctx.stopNext();
			},
		},
		// Moves past the next task in the same project.
		moveTask: {
			sourceKey: { keyOf: "tasks" },
			run(next, [delta]: [-1 | 1], ctx) {
				ctx.stopNext();
				const i = ctx.sourceKey;
				if (i === undefined) return;
				const task = this.tasks[i];
				if (task === undefined) return;
				const same = task.projectId;
				// The first from i + delta on, stepping by delta, as the original's neighbor.
				const found = range(1, this.tasks.length + 1)
					.map((n) => i + n * delta)
					.filter((k) => k >= 0 && k < this.tasks.length)
					.find((k) => this.tasks.at(k)?.projectId === same);
				const j = found === undefined ? -1 : found;
				const other = this.tasks[j];
				if (j >= 0 && other !== undefined) {
					next.tasks[i] = other;
					next.tasks[j] = task;
				}
			},
		},
		labelsChanged: {
			run(next, [labels]: [string[]], ctx) {
				ctx.stopNext();
				addLabels(next.labels, labels);
			},
		},
		setToday: {
			constraints: { today: { check: "iso" } },
			run(next, [today]: [string]) {
				next.today = today;
				next.tasks = this.tasks.map((task) => tutuca.apply(task, "setToday", today));
			},
		},
		// Asks the host for the real date.
		syncToday: {
			run(next, [], ctx) {
				ctx.ask("today", []);
			},
		},
	},
	answers: {
		today: {
			ok(next, [today]: [string], ctx) {
				if (!isIso(today)) return;
				next.today = today;
				next.tasks = this.tasks.map((task) => tutuca.apply(task, "setToday", today));
			},
			error(next, [error]: [unknown], ctx) {},
			unhandled(next, [], ctx) {},
		},
	},
};

export const register = {
	TodoApp: "TodoApp",
	TodoProject: "TodoProject",
	TodoTask: "TodoTask",
	QuickAdd: "QuickAdd",
};

/** The asks the host answers: today, the real date. */
export const hostAsks = ["today"];
