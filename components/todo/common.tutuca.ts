// common.js as pure-tutuca helpers: what the todo components share: project colors, priority
// and nav classes, label parsing, and the walks over tasks and their subtasks (allTasks,
// hasTaskId: structural recursion over subtasks), and calling a task's pure message by name.

import { wordsOf } from "./quickadd.tutuca.ts";
import type { TodoTask } from "./task.tutuca.ts";

export type ProjectColor = "grey" | "red" | "orange" | "green" | "blue" | "violet";
export const DUES: { [tone: string]: string } = {
	overdue: "text-error",
	today: "text-success",
	tomorrow: "text-warning",
	week: "text-secondary",
	later: "text-base-content/60",
	none: "",
};
export const COLORS: { [color: string]: string } = {
	grey: "bg-neutral",
	red: "bg-error",
	orange: "bg-warning",
	green: "bg-success",
	blue: "bg-info",
	violet: "bg-secondary",
};
export const COLOR_NAMES: ProjectColor[] = ["grey", "red", "orange", "green", "blue", "violet"];
export const NAV = "btn btn-sm btn-ghost w-full justify-start font-normal";
export const NAV_ACTIVE = `${NAV} btn-active`;
export const ICON_BTN =
	"btn btn-xs btn-ghost btn-square opacity-0 group-hover:opacity-70 hover:opacity-100 focus:opacity-100";

export function checkClass(priority: number): string {
	if (priority === 1) return "checkbox checkbox-sm checkbox-error rounded-full";
	if (priority === 2) return "checkbox checkbox-sm checkbox-warning rounded-full";
	if (priority === 3) return "checkbox checkbox-sm checkbox-info rounded-full";
	return "checkbox checkbox-sm rounded-full";
}
export function colorNamed(name: string): ProjectColor | null {
	const found = COLOR_NAMES.find((c) => c === name);
	return found === undefined ? null : found;
}
// The labels a text names: words split at spaces and commas, without a leading @, lowercase,
// each once.
export function labelsOf(text: string): string[] {
	const all = wordsOf(text.replaceAll(",", " "))
		.map((w) => (w.startsWith("@") ? w.slice(1) : w).toLowerCase())
		.filter((w) => w !== "");
	return all.filter((l, i) => all.indexOf(l) === i);
}
export function allUnique(ids: Readonly<string[]>): boolean {
	return ids.every((id, i) => ids.indexOf(id) === i);
}

// The tasks and every task under them, depth first.
export function allTasks(tasks: Readonly<TodoTask[]>): Readonly<TodoTask>[] {
	return tasks.flatMap((task) => [task, ...allTasks(task.subtasks)]);
}
// Whether task's subtasks hold the task id, at any depth.
export function hasTaskId(task: Readonly<TodoTask>, id: string): boolean {
	return allTasks(task.subtasks).some((sub) => sub.id === id);
}
// A priority select's value as the priority, null for a value it doesn't offer.
export function priorityOf(value: string): 1 | 2 | 3 | 4 | null {
	if (value === "1") return 1;
	if (value === "2") return 2;
	if (value === "3") return 3;
	if (value === "4") return 4;
	return null;
}
// The pure message name(...args) applied to task; task as it was when it takes no such call.
export function applyOp(
	task: Readonly<TodoTask>,
	name: string,
	args: Readonly<unknown[]>,
): TodoTask {
	const r = tutuca.applyNamed(task, name, [...args]);
	return r.ok === undefined ? task : r.ok;
}
// Whether task takes the pure message name(...args) (the original's takesCall).
export function takesCall(
	task: Readonly<TodoTask>,
	name: string,
	args: Readonly<unknown[]>,
): boolean {
	return tutuca.applyNamed(task, name, [...args]).ok !== undefined;
}
