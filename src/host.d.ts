import type { MessageFor } from "./component.js";
// Types of modules this one doesn't use: a type import runs nothing.
import type { Message } from "./message.js";
import type { Follow, Path, PathStep } from "./path.js";
import { type Task, TaskQueue } from "./queue.js";
import { State } from "./state.js";
import {
	type ProgressReport,
	type SettledReport,
	type TaskGroup,
	TaskGroups,
	Watcher,
} from "./task-group.js";
import { type PendingAsk, type TaskHost, type Wait } from "./tasks.js";
// biome-ignore lint/suspicious/noExplicitAny: each handler says the args it takes
export type HostHandlers = Record<string, (args: any) => void>;
// How whoever owns the host watches what a message it sends causes.
export interface HostWatchOptions {
	settled?: ((report: SettledReport) => void) | null;
	progress?: ((report: ProgressReport) => void) | null;
	timeout?: number | null;
}
export declare class HostWatcher extends Watcher {
	onSettled: ((report: SettledReport) => void) | null;
	onProgress: ((report: ProgressReport) => void) | null;
	constructor(
		settled?: ((report: SettledReport) => void) | null,
		progress?: ((report: ProgressReport) => void) | null,
	);
	settled(group: TaskGroup): void;
	progressed(group: TaskGroup): boolean;
}
export interface HostOptions {
	on?: HostHandlers;
	requestTurn?: ((run: () => void) => void) | null;
	clock?: () => number;
	budget?: number;
	wait?: Wait | null;
	session?: string;
	// What a handler reads of the world through its context.
	now?: () => number;
	uuid?: () => string;
	random?: () => number;
}
export declare class Host<R = unknown> implements TaskHost {
	state: State<R>;
	queue: TaskQueue;
	on: HostHandlers;
	requestTurn: ((run: () => void) => void) | null;
	clock: () => number;
	budget: number;
	wait: Wait | null;
	now: () => number;
	uuid: () => string;
	random: () => number;
	isStopped: boolean;
	// The asks waiting for their answer: PendingAsks.
	asks: Set<PendingAsk>;
	// The groups of tasks someone watches, by id. An id of another session names none.
	groups: TaskGroups;
	isTurnRequested: boolean;
	isInTurn: boolean;
	afterTurnCallbacks: Set<(root: R) => void>;
	constructor(
		root: R,
		{ on, requestTurn, clock, budget, wait, session, now, uuid, random }?: HostOptions,
	);
	get root(): R;
	push(task: Task): boolean;
	step(): boolean;
	turn(): void;
	endTurn(): void;
	requestTurnIfNeeded(): void;
	afterTurn(callback: (root: R) => void): () => void;
	callAfterTurn(): void;
	send<const Ss extends readonly PathStep[]>(
		path: Path<Ss>,
		message: MessageFor<Follow<R, Ss>>,
		{ settled, progress, timeout }?: HostWatchOptions,
	): string | null;
	arrive(path: Path, message: Message): void;
	change(change: (root: R) => R): void;
	receive(message: Message): boolean;
	cancelGroup(id: string): boolean;
	stop(): void;
}
