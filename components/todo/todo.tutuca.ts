// The core of todoist.com as a pure-tutuca module (components/todo/: index.js, task.js,
// project.js, with the helpers of quickadd.js, dates.js and common.js): projects with tasks
// that have due dates, priorities, labels and subtasks; inbox, today, upcoming, project, label
// and search views; quick add that parses "Buy milk tomorrow p1 #Errands @shop".
//
// One module, not one per JS file: TodoApp holds TodoTask and TodoProject, and a module can
// hold another module's components only through an interface it declares and the other
// implements (which here would be a cycle of imports), and can't import its helpers (the date
// arithmetic is shared by all three).
//
// What differs from the original, by what pure-tutuca can't say:
// - Dates are ISO strings checked by a pattern (the format) and an invariant (a real date),
//   not by a named check (the original's checks option); `today` defaults to a fixed date,
//   not the day the module loads.
// - A priority is a whole number from 1 to 4, not an enum of numbers.
// - Pure messages are applied by name through a switch over the ones the agent's tools use
//   (applyOp), not by any name with spread args; whether a call fits is checked the same way.
// - The tasks under a task are walked through its rows query (each task gives its own and its
//   subtasks'), not by a recursive helper: pure-js has no recursion.
// - The dates are computed from the civil calendar, as Date.UTC does; words split on spaces,
//   tabs and line breaks (the original on any \s).
import { itemsOf, kindOf, range } from "tutuca/data";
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
	option,
	p,
	provided,
	render,
	renderEach,
	renderIt,
	select,
	send,
	seqItem,
	sourceKey,
	span,
	targetValue,
	textarea,
	when,
	withBinds,
} from "tutuca/view";

// ---- Dates (dates.js): calendar dates as ISO strings, YYYY-MM-DD, in UTC.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DIGITS = "0123456789";
const NO_PROJECTS: string[] = [];
const NO_ARGS: unknown[] = [];
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWER = "abcdefghijklmnopqrstuvwxyz";
// A real date, as isIso says (Date.UTC reads the years 0 to 99 as 1900 to 1999): what the
// original's named checks iso and isoOrEmpty test, as a pattern.
const DATE =
	"((0[1-9]\\d\\d|[1-9]\\d{3})-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|02-(0[1-9]|1\\d|2[0-8]))|((0[1-9]|[1-9]\\d)(0[48]|[2468][048]|[13579][26])|(0[48]|[2468][048]|[13579][26])00)-02-29)";
const ISO = `^${DATE}$`;
const ISO_OR_EMPTY = `^(${DATE})?$`;
// The app's date until the today ask says what it is (the original: the day it loads).
const DEFAULT_TODAY = "2026-01-01";

function isDigits(s: string): boolean {
	return s.length > 0 && s.split("").every((c) => DIGITS.includes(c));
}
function pad2(n: number): string {
	return n < 10 ? `0${n}` : `${n}`;
}
// The days from 1970-01-01 to y-m-d (Hinnant's days_from_civil), as Date.UTC counts them: a day
// or month past the end runs into the next.
function daysFromCivil(year: number, m: number, d: number): number {
	const y = m <= 2 ? year - 1 : year;
	const era = Math.floor(y / 400);
	const yoe = y - era * 400;
	const mp = m > 2 ? m - 3 : m + 9;
	const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
	const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
	return era * 146097 + doe - 719468;
}
// The ISO date days after 1970-01-01.
function isoOfDays(days: number): string {
	const z = days + 719468;
	const era = Math.floor(z / 146097);
	const doe = z - era * 146097;
	const yoe = Math.floor(
		(doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
	);
	const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
	const mp = Math.floor((5 * doy + 2) / 153);
	const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
	const m = mp < 10 ? mp + 3 : mp - 9;
	const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
	return `${`000${y}`.slice(-4)}-${pad2(m)}-${pad2(d)}`;
}
function yearOf(iso: string): number {
	return Number(iso.slice(0, 4));
}
function monthOf(iso: string): number {
	return Number(iso.slice(5, 7));
}
function dayOf(iso: string): number {
	return Number(iso.slice(8, 10));
}
function daysOf(iso: string): number {
	return daysFromCivil(yearOf(iso), monthOf(iso), dayOf(iso));
}
function isIso(s: string): boolean {
	if (s.length !== 10 || s.slice(4, 5) !== "-" || s.slice(7, 8) !== "-") return false;
	if (!isDigits(s.slice(0, 4)) || !isDigits(s.slice(5, 7)) || !isDigits(s.slice(8, 10)))
		return false;
	// Date.UTC reads the years 0 to 99 as 1900 to 1999.
	if (yearOf(s) < 100) return false;
	return isoOfDays(daysOf(s)) === s;
}
function addDays(iso: string, n: number): string {
	return isoOfDays(daysOf(iso) + n);
}
function daysBetween(from: string, to: string): number {
	return daysOf(to) - daysOf(from);
}
function weekdayOf(iso: string): number {
	return (((daysOf(iso) + 4) % 7) + 7) % 7;
}
function capitalize(s: string): string {
	return s.slice(0, 1).toUpperCase() + s.slice(1);
}
function weekdayName(iso: string): string {
	return WEEKDAYS[weekdayOf(iso)] ?? "";
}
function monthName(iso: string): string {
	return MONTHS[monthOf(iso) - 1] ?? "";
}

// "Today", "Tomorrow", "Yesterday", a weekday within the week, else "Oct 17" (with the year
// when it isn't today's).
function dueLabel(due: string, today: string): string {
	if (!isIso(due) || !isIso(today)) return due;
	const n = daysBetween(today, due);
	if (n === 0) return "Today";
	if (n === 1) return "Tomorrow";
	if (n === -1) return "Yesterday";
	if (n > 1 && n < 7) return capitalize(weekdayName(due));
	const short = `${monthName(due)} ${dayOf(due)}`;
	return due.slice(0, 4) === today.slice(0, 4) ? short : `${short} ${due.slice(0, 4)}`;
}
// How urgent a due date is, for its color.
function dueTone(due: string, today: string): DueTone {
	if (!isIso(due) || !isIso(today)) return "none";
	const n = daysBetween(today, due);
	if (n < 0) return "overdue";
	if (n === 0) return "today";
	if (n === 1) return "tomorrow";
	return n < 7 ? "week" : "later";
}
// Whether a label reads like "Oct 17": a capital, two small letters, a space and a digit.
function isMonthDay(s: string): boolean {
	return (
		UPPER.includes(s.slice(0, 1)) &&
		s.slice(0, 1) !== "" &&
		s.slice(1, 3).length === 2 &&
		s
			.slice(1, 3)
			.split("")
			.every((c) => LOWER.includes(c)) &&
		s.slice(3, 4) === " " &&
		s.slice(4, 5) !== "" &&
		DIGITS.includes(s.slice(4, 5))
	);
}
// A day header for the upcoming view: "Fri 17 Oct · Today".
function dayHeader(due: string, today: string): string {
	const head = `${capitalize(weekdayName(due)).slice(0, 3)} ${dayOf(due)} ${monthName(due)}`;
	const relative = dueLabel(due, today);
	return isMonthDay(relative) ? head : `${head} · ${relative}`;
}

export type DueWords = { due: string; used: number };
// The date a run of words starting at words[i] names, with the number of words it took, or
// null. Understands today/tod, tomorrow/tom, yesterday, weekday names and their first three
// letters (the next one, today included), "next week" (next Monday), "in N days", "in N weeks"
// and ISO dates.
function parseDueWords(words: Readonly<string[]>, i: number, today: string): DueWords | null {
	const word = words[i];
	if (word === undefined) return null;
	const w = word.toLowerCase();
	if (w === "today" || w === "tod") return { due: today, used: 1 };
	if (w === "tomorrow" || w === "tom") return { due: addDays(today, 1), used: 1 };
	if (w === "yesterday") return { due: addDays(today, -1), used: 1 };
	if (isIso(w)) return { due: w, used: 1 };
	const day = WEEKDAYS.findIndex((name) => name === w || name.slice(0, 3) === w);
	if (day >= 0) return { due: addDays(today, (day - weekdayOf(today) + 7) % 7), used: 1 };
	const nextWord = words[i + 1];
	const next = nextWord === undefined ? "" : nextWord.toLowerCase();
	if (w === "next" && next === "week") {
		const ahead = (1 - weekdayOf(today) + 7) % 7;
		return { due: addDays(today, ahead === 0 ? 7 : ahead), used: 2 };
	}
	const unitWord = words[i + 2];
	const unit = unitWord === undefined ? "" : unitWord.toLowerCase();
	const isUnit = unit === "day" || unit === "days" || unit === "week" || unit === "weeks";
	if (w === "in" && isDigits(next) && isUnit) {
		const n = Number(next) * (unit.startsWith("week") ? 7 : 1);
		return { due: addDays(today, n), used: 3 };
	}
	return null;
}

// ---- Quick add (quickadd.js).

export type QuickAddParse = {
	title: string;
	due: string;
	dueText: string;
	priority: number;
	project: string | null;
	labels: string[];
};
// The words of text, split at spaces, tabs and line breaks.
function wordsOf(text: string): string[] {
	return text
		.replaceAll("\t", " ")
		.replaceAll("\n", " ")
		.replaceAll("\r", " ")
		.split(" ")
		.filter((w) => w !== "");
}
// Parses a quick add line as Todoist does: "Buy milk tomorrow p1 #Errands @shop" is the
// task "Buy milk", due tomorrow, priority 1, in the Errands project, labelled shop.
// projects are the known project names; a #name that isn't one stays in the title.
// Without a today, due words are kept as dueText but not resolved.
function parseQuickAdd(
	text: string,
	today: string | null,
	projects: Readonly<string[]>,
): QuickAddParse {
	const words = wordsOf(text.trim());
	const title: string[] = [];
	const labels: string[] = [];
	let due = "";
	let dueText = "";
	let priority = 4;
	let project: string | null = null;
	let skip = 0;
	for (const i of range(0, words.length)) {
		if (skip > 0) {
			skip -= 1;
			continue;
		}
		const word = words[i];
		if (word === undefined) continue;
		const first = word.slice(0, 1);
		if (word.length === 2 && (first === "p" || first === "P") && "1234".includes(word.slice(1))) {
			priority = Number(word.slice(1));
			continue;
		}
		if (word.length > 1 && word.startsWith("@")) {
			const name = word.slice(1).toLowerCase();
			if (!labels.includes(name)) labels.push(name);
			continue;
		}
		if (word.length > 1 && word.startsWith("#")) {
			const name = word.slice(1).toLowerCase();
			const match = projects.find((known) => known.toLowerCase() === name);
			if (match !== undefined || today === null) {
				project = match === undefined ? word.slice(1) : match;
				continue;
			}
		}
		const date = parseDueWords(words, i, today === null ? "2000-01-03" : today);
		if (date !== null && dueText === "") {
			dueText = words.slice(i, i + date.used).join(" ");
			if (today !== null) due = date.due;
			skip = date.used - 1;
			continue;
		}
		title.push(word);
	}
	return { title: title.join(" "), due, dueText, priority, project, labels };
}

// ---- What the components share (common.js).

export type DueTone = "overdue" | "today" | "tomorrow" | "week" | "later" | "none";
export type ProjectColor = "grey" | "red" | "orange" | "green" | "blue" | "violet";
const DUES: { [tone: string]: string } = {
	overdue: "text-error",
	today: "text-success",
	tomorrow: "text-warning",
	week: "text-secondary",
	later: "text-base-content/60",
	none: "",
};
const COLORS: { [color: string]: string } = {
	grey: "bg-neutral",
	red: "bg-error",
	orange: "bg-warning",
	green: "bg-success",
	blue: "bg-info",
	violet: "bg-secondary",
};
const COLOR_NAMES: ProjectColor[] = ["grey", "red", "orange", "green", "blue", "violet"];
const NAV = "btn btn-sm btn-ghost w-full justify-start font-normal";
const NAV_ACTIVE = `${NAV} btn-active`;
const ICON_BTN =
	"btn btn-xs btn-ghost btn-square opacity-0 group-hover:opacity-70 hover:opacity-100 focus:opacity-100";

function checkClass(priority: number): string {
	if (priority === 1) return "checkbox checkbox-sm checkbox-error rounded-full";
	if (priority === 2) return "checkbox checkbox-sm checkbox-warning rounded-full";
	if (priority === 3) return "checkbox checkbox-sm checkbox-info rounded-full";
	return "checkbox checkbox-sm rounded-full";
}
function colorNamed(name: string): ProjectColor | null {
	const found = COLOR_NAMES.find((c) => c === name);
	return found === undefined ? null : found;
}
// The labels a text names: words split at spaces and commas, without a leading @, lowercase,
// each once.
function labelsOf(text: string): string[] {
	const all = wordsOf(text.replaceAll(",", " "))
		.map((w) => (w.startsWith("@") ? w.slice(1) : w).toLowerCase())
		.filter((w) => w !== "");
	return all.filter((l, i) => all.indexOf(l) === i);
}
function allUnique(ids: Readonly<string[]>): boolean {
	return ids.every((id, i) => ids.indexOf(id) === i);
}

// ---- TodoProject (project.js): a named, colored list of tasks.

const DOT = "size-3 shrink-0 rounded-full";
// Every class a project's dot can have, one per color.
const DOT_CLASSES = `${DOT} bg-neutral bg-error bg-warning bg-success bg-info bg-secondary`;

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

// ---- TodoTask (task.js): a task with its subtasks, due date, priority and labels, shown as a
// row or edited in place.

const DUE = "flex items-center gap-1";
const TITLE = "break-words";
const TITLE_DONE = `${TITLE} line-through opacity-50`;
const TASK_CLASSES = `${DUE} text-error text-success text-warning text-secondary text-base-content/60  checkbox checkbox-sm checkbox-error rounded-full checkbox checkbox-sm checkbox-warning rounded-full checkbox checkbox-sm checkbox-info rounded-full checkbox checkbox-sm rounded-full ${TITLE_DONE}`;

/** A task or one under it, depth levels down, with what an outline and the app's checks read. */
export type TaskRow = {
	depth: number;
	id: string;
	title: string;
	isCompleted: boolean;
	due: string;
	priority: number;
	projectId: string;
	labels: string[];
	today: string;
};

export type TodoTask = {
	id: string;
	title: string;
	description: string;
	projectId: string;
	due: string;
	priority: number;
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
	/** It, then each task under it, depth first. */
	readonly rows: TaskRow[];
};
export interface TodoTaskNotifies {
	removeTask(): void;
	moveTask(delta: number): void;
	labelsChanged(labels: string[]): void;
}

// Whether a task under task, at any depth, has the id.
function holds(task: Readonly<TodoTask>, id: string): boolean {
	return task.rows.some((row) => row.depth > 0 && row.id === id);
}
function stringsOf(value: unknown): string[] | null {
	if (kindOf(value) !== "list") return null;
	const out: string[] = [];
	for (const item of itemsOf(value)) {
		if (typeof item !== "string") return null;
		out.push(item);
	}
	return out;
}
// Whether the pure message name of a task takes args (the original asks the task's spec).
function fits(name: string, args: Readonly<unknown[]>): boolean {
	const a = args[0];
	if (name === "complete" || name === "reopen") return args.length === 0;
	if (args.length !== 1) return false;
	if (name === "setTitle" || name === "setDescription" || name === "setProject")
		return typeof a === "string";
	if (name === "setDue") return typeof a === "string" && (a === "" || isIso(a));
	if (name === "setToday") return typeof a === "string" && isIso(a);
	if (name === "setPriorityLevel") return a === 1 || a === 2 || a === 3 || a === 4;
	if (name === "setLabels") return stringsOf(a) !== null;
	return false;
}
// The pure message name(...args) applied to task; task as it was when it takes no such call.
function applyOp(task: TodoTask, name: string, args: Readonly<unknown[]>): TodoTask {
	const a = args[0];
	if (name === "complete") return tutuca.apply(task, "complete");
	if (name === "reopen") return tutuca.apply(task, "reopen");
	if (typeof a === "string") {
		if (name === "setTitle") return tutuca.apply(task, "setTitle", a);
		if (name === "setDescription") return tutuca.apply(task, "setDescription", a);
		if (name === "setProject") return tutuca.apply(task, "setProject", a);
		if (name === "setDue") return tutuca.apply(task, "setDue", a);
		if (name === "setToday") return tutuca.apply(task, "setToday", a);
	}
	if (name === "setPriorityLevel" && typeof a === "number")
		return tutuca.apply(task, "setPriorityLevel", a);
	const labels = stringsOf(a);
	if (name === "setLabels" && labels !== null) return tutuca.apply(task, "setLabels", labels);
	return task;
}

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
		today: DEFAULT_TODAY,
	},
	constraints: {
		due: { pattern: ISO_OR_EMPTY },
		priority: { int: true, min: 1, max: 4 },
		today: { pattern: ISO },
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
		get rows(): TaskRow[] {
			const own: TaskRow = {
				depth: 0,
				id: this.id,
				title: this.title,
				isCompleted: this.isCompleted,
				due: this.due,
				priority: this.priority,
				projectId: this.projectId,
				labels: [...this.labels],
				today: this.today,
			};
			const below = this.subtasks.flatMap((sub) =>
				sub.rows.map((row) => ({ ...row, labels: [...row.labels], depth: row.depth + 1 })),
			);
			return [own, ...below];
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
			constraints: { today: { pattern: ISO } },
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
			constraints: { due: { pattern: ISO_OR_EMPTY } },
			run(next, [due]: [string]) {
				next.due = due;
			},
		},
		// From a select: values it doesn't offer are ignored.
		setPriority: {
			run(next, [priority]: [string]) {
				if (["1", "2", "3", "4"].includes(priority)) next.priority = Number(priority);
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
			constraints: { priority: { int: true, min: 1, max: 4 } },
			run(next, [priority]: [number]) {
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
				return !holds(prev, id) || fits(name, args);
			},
			why: "the subtask takes no pure message of that name with these args",
			run(next, [id, name, args]: [string, string, unknown[]]) {
				for (const i of range(0, this.subtasks.length)) {
					const sub = this.subtasks[i];
					const draft = next.subtasks[i];
					if (sub === undefined || draft === undefined) continue;
					if (sub.id === id) next.subtasks[i] = applyOp(draft, name, args);
					else if (holds(sub, id))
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
					if (sub !== undefined && draft !== undefined && holds(sub, id))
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
		// -1 or 1 (the original's enum of numbers: here a whole number, 0 doing nothing).
		moveTask: {
			sourceKey: { keyOf: "subtasks" },
			constraints: { delta: { int: true, min: -1, max: 1 } },
			run(next, [delta]: [number], ctx) {
				ctx.stopNext();
				const i = ctx.sourceKey;
				if (i === undefined || delta === 0) return;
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

// ---- QuickAdd and TodoApp (index.js).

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
	return tasks.some((task) => task.rows.some((row) => row.id === id));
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
		else if (holds(task, id)) next[i] = tutuca.apply(draft, "applyDeep", id, name, [...args]);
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
function rowLine(row: Readonly<TaskRow>, projects: Readonly<TodoProject[]>): string {
	const found = projects.find((pr) => pr.id === row.projectId);
	const project = found === undefined ? row.projectId : found.name;
	const parts = [
		`${indent(row.depth)}- [${row.isCompleted ? "x" : " "}] ${row.id} "${row.title}"`,
		row.due === "" ? "" : `due ${row.due}`,
		row.priority < 4 ? `p${row.priority}` : "",
		`#${project}`,
		...row.labels.map((l) => `@${l}`),
	];
	return parts.filter((part) => part !== "").join(" ");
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
		today: DEFAULT_TODAY,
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
		today: { pattern: ISO },
		projects: { minLength: 1 },
		projectIndex: { keyOf: "projects" },
		// The original's: an index of labels, or null.
		labelIndex: { int: true, min: 0 },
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
			return this.tasks.every((task) => task.rows.every((row) => ids.includes(row.projectId)));
		},
		tasksKnowToday() {
			return this.tasks.every((task) => task.rows.every((row) => row.today === this.today));
		},
		labelViewHasLabel() {
			return this.view !== "label" || this.labelIndex !== null;
		},
	},
	provides: { projects: "projects" },
	queries: {
		// Today, the projects and labels, and every task with its id, for an agent.
		get outline(): string {
			const tasks = this.tasks
				.flatMap((task) => task.rows)
				.map((row) => rowLine(row, this.projects))
				.join("\n");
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
			why: "there's no task with that id",
			run(next, [id]: [string]) {
				onTask(this.tasks, next.tasks, id, "complete", NO_ARGS);
			},
		},
		reopen_task: {
			pure: true,
			pre(prev, [id]: [string], info) {
				return hasTask(prev.tasks, id);
			},
			why: "there's no task with that id",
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
			why: "there's no task with that id",
			run(next, [id, title]: [string, string]) {
				onTask(this.tasks, next.tasks, id, "setTitle", [title]);
			},
		},
		set_description: {
			pure: true,
			pre(prev, [id, description]: [string, string], info) {
				return hasTask(prev.tasks, id);
			},
			why: "there's no task with that id",
			run(next, [id, description]: [string, string]) {
				onTask(this.tasks, next.tasks, id, "setDescription", [description]);
			},
		},
		set_due: {
			pure: true,
			constraints: { due: { pattern: ISO_OR_EMPTY } },
			pre(prev, [id, due]: [string, string], info) {
				return hasTask(prev.tasks, id);
			},
			why: "there's no task with that id",
			run(next, [id, due]: [string, string]) {
				onTask(this.tasks, next.tasks, id, "setDue", [due]);
			},
		},
		set_priority: {
			pure: true,
			constraints: { priority: { int: true, min: 1, max: 4 } },
			pre(prev, [id, priority]: [string, number], info) {
				return hasTask(prev.tasks, id);
			},
			why: "there's no task with that id",
			run(next, [id, priority]: [string, number]) {
				onTask(this.tasks, next.tasks, id, "setPriorityLevel", [priority]);
			},
		},
		set_labels: {
			pure: true,
			pre(prev, [id, labels]: [string, string[]], info) {
				return hasTask(prev.tasks, id);
			},
			why: "there's no task with that id",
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
			why: "there's no task with that id, or no project of that name",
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
			why: "there's no task with that id",
			run(next, [id]: [string]) {
				const at = this.tasks.findIndex((task) => task.id === id);
				if (at !== -1) {
					next.tasks.splice(at, 1);
					return;
				}
				next.tasks = this.tasks.map((task) =>
					holds(task, id) ? tutuca.apply(task, "removeDeep", id) : task,
				);
			},
		},
		add_project: {
			constraints: { name: { minLength: 1 } },
			pre(prev, [name]: [string], info) {
				return projectNamed(prev.projects, name) === undefined;
			},
			why: "there's a project of that name already",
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
		// Moves past the next task in the same project; -1 or 1 (0 does nothing).
		moveTask: {
			sourceKey: { keyOf: "tasks" },
			constraints: { delta: { int: true, min: -1, max: 1 } },
			run(next, [delta]: [number], ctx) {
				ctx.stopNext();
				const i = ctx.sourceKey;
				if (i === undefined || delta === 0) return;
				const task = this.tasks[i];
				if (task === undefined) return;
				const same = task.projectId;
				const j =
					delta > 0
						? this.tasks.findIndex((t, k) => k > i && t.projectId === same)
						: this.tasks.findLastIndex((t, k) => k < i && t.projectId === same);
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
			constraints: { today: { pattern: ISO } },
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
