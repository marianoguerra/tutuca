// Types of modules this one doesn't use: a type import runs nothing.
import type { TaskGroup } from "./task-group.js";
export declare class Task {
	// The group of tasks it is in; null when it is in none.
	group: TaskGroup | null;
	constructor();
	get shouldRun(): boolean;
	run(): void;
}
export declare class TaskQueue {
	tasks: Task[];
	constructor();
	get isEmpty(): boolean;
	get size(): number;
	clear(): Task[];
	enter(task: Task): boolean;
	push(task: Task): boolean;
	runNow(task: Task): void;
	step(): boolean;
	run(task: Task): void;
}
