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
	// What came from outside, waiting.
	tasks: Task[];
	// What the tasks that ran caused, still to run: it runs before `tasks`.
	caused: Task[];
	// How many tasks are running now.
	depth: number;
	constructor();
	get isEmpty(): boolean;
	get size(): number;
	get hasCaused(): boolean;
	clear(): Task[];
	enter(task: Task): boolean;
	push(task: Task): boolean;
	runNow(task: Task): void;
	step(): boolean;
	runCaused(): number;
	run(task: Task): void;
}
