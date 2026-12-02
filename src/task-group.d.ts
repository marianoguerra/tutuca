// Types of modules this one doesn't use: a type import runs nothing.
import type { Wait } from "./tasks.js";
export type TaskGroupOutcome = "ok" | "cancelled" | "timeout";
export interface SettledReport {
	id: string | null;
	outcome: TaskGroupOutcome;
	tasks: number;
}
export interface ProgressReport {
	id: string | null;
	tasks: number;
	open: number;
}
// What a group needs of a task that is in it, and of an ask that keeps it open.
export interface InTaskGroup {
	group: TaskGroup | null;
}
export interface HeldAsk {
	settle(outcome: "cancelled"): boolean;
}
export declare class Watcher {
	settled(_group: TaskGroup): void;
	// Whether a telling of it now waits to be read: no more are asked for until it has been.
	progressed(_group: TaskGroup): boolean;
}
export declare class TaskGroup {
	outer: TaskGroup | null;
	watcher: Watcher | null;
	// Given by the TaskGroups it was opened in; null for one nobody refers to.
	id: string | null;
	registry: TaskGroups | null;
	timeout: number | null;
	stopWaiting: (() => void) | null;
	children: Set<TaskGroup>;
	asks: Set<HeldAsk>;
	// What is left of it: tasks waiting or running, asks waiting, groups inside it.
	open: number;
	// The tasks there were in it and in the groups inside it.
	tasks: number;
	// Why it was given up, "cancelled" or "timeout"; null when it wasn't.
	cancelled: "cancelled" | "timeout" | null;
	isRegistered: boolean;
	isDone: boolean;
	isProgressQueued: boolean;
	constructor(outer?: TaskGroup | null, watcher?: Watcher | null);
	get isCancelled(): boolean;
	get outcome(): TaskGroupOutcome;
	settledReport(): SettledReport;
	progressReport(): ProgressReport;
	enter(task: InTaskGroup): boolean;
	register(): void;
	leave(): void;
	ran(): void;
	hold(ask: HeldAsk): void;
	letGo(ask: HeldAsk): void;
	settle(): void;
	cancel(outcome?: "cancelled" | "timeout"): boolean;
}
export declare class TaskGroups {
	session: string;
	wait: Wait | null;
	serial: number;
	byId: Map<string, TaskGroup>;
	constructor(session: string, wait?: Wait | null);
	open(outer: TaskGroup | null, watcher: Watcher | null, timeout?: number | null): TaskGroup;
	started(group: TaskGroup): void;
	ended(group: TaskGroup): void;
	cancel(id: string, outcome?: "cancelled" | "timeout"): boolean;
}
