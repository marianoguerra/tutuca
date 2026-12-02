import { Address } from "../deliver.js";
import { Host as CoreHost, type HostOptions } from "../host.js";
import type { Message } from "../message.js";
import type { Path } from "../path.js";
import { type Task, TaskQueue } from "../queue.js";
import { type TaskGroup, TaskGroups } from "../task-group.js";
import { type PendingAsk } from "../tasks.js";
export declare const OUTCOMES: readonly [
	"handled",
	"passed",
	"unhandled",
	"asked",
	"failed",
	"stale",
	"orphaned",
	"lost",
	"dropped",
];
export type Outcome = (typeof OUTCOMES)[number];
export type TaskKind =
	| "send"
	| "notify"
	| "reply"
	| "answer"
	| "ask"
	| "cancelAsk"
	| "settled"
	| "progress"
	| "hostNotify"
	| "hostReply"
	| "apply";
export interface TransitionSaid {
	seq: number;
	cause: number | null;
	kind: TaskKind;
	name: string;
	args: unknown;
	from: Address | null;
	to: Path | null;
	outcome: Outcome;
	error?: unknown;
	group?: string | null;
}
export declare class Transition {
	// Its place among what the host reported; given as it is reported.
	n: number | null;
	seq: number;
	cause: number | null;
	kind: TaskKind;
	name: string;
	args: unknown;
	from: Address | null;
	to: Path | null;
	outcome: Outcome;
	error: unknown;
	group: string | null;
	// Out of sight: not among its own keys.
	readonly task: Task | null;
	readonly before: unknown;
	readonly after: unknown;
	constructor(
		said: TransitionSaid,
		{
			task,
			before,
			after,
		}?: {
			task?: Task | null;
			before?: unknown;
			after?: unknown;
		},
	);
	get isProblem(): boolean;
	get changed(): boolean;
	toString(): string;
	toJSON(): Record<string, unknown>;
}
export declare class HostEvent {
	n: number | null;
	type: string;
	[said: string]: unknown;
	constructor(type: string, said?: Record<string, unknown>, references?: Record<string, unknown>);
	get isProblem(): boolean;
	toString(): string;
	toJSON(): Record<string, unknown>;
}
export type HostRecord = Transition | HostEvent;
export type Listener = (record: HostRecord) => void;
// What these read of a task, whatever task it is.
type AnyTask = Task & {
	message?: Message;
	name?: string;
	args?: unknown;
	from?: unknown;
	path?: Path | null;
	to?: Address;
	asker?: Address;
};
// What a queue and a registry of groups report to.
interface Reporting {
	readonly root: unknown;
	readonly isListenedTo: boolean;
	publish(record: HostRecord): void;
	report(type: string, said?: Record<string, unknown>, references?: Record<string, unknown>): void;
}
export declare class ReportingQueue extends TaskQueue {
	host: Reporting;
	// The number of each task, and of the task that made it.
	seqs: WeakMap<
		Task,
		{
			seq: number;
			cause: number | null;
		}
	>;
	lastSeq: number;
	// The task running now: what is pushed meanwhile, it made.
	running: Task | null;
	// The asks waiting for an answer, each with the number of its task.
	asked: Map<PendingAsk, number>;
	constructor(host: Reporting);
	number(task: Task): void;
	causeOf(task: Task): number | null;
	forgetCancelled(): void;
	transition(
		task: AnyTask,
		outcome: Outcome,
		{
			error,
			before,
		}?: {
			error?: unknown;
			before?: unknown;
		},
	): void;
	push(task: Task): boolean;
	runNow(task: Task): void;
	outcomeBefore(task: AnyTask, root: unknown): Outcome | null;
	outcomeAfter(task: AnyTask, before: unknown): Outcome;
	run(task: Task): void;
}
export declare class ReportingTaskGroups extends TaskGroups {
	host: Reporting;
	constructor(session: string, wait: TaskGroups["wait"], host: Reporting);
	started(group: TaskGroup): void;
	ended(group: TaskGroup): void;
}
export declare class Host<R = unknown> extends CoreHost<R> implements Reporting {
	queue: ReportingQueue;
	groups: ReportingTaskGroups;
	listeners: Set<Listener>;
	reported: number;
	settledUpTo: number;
	constructor(root: R, options?: HostOptions);
	get isListenedTo(): boolean;
	listen(listener: Listener): () => void;
	publish(record: HostRecord): void;
	report(type: string, said?: Record<string, unknown>, references?: Record<string, unknown>): void;
	reportSettled(): void;
	arrive(...args: Parameters<CoreHost<R>["arrive"]>): void;
	turn(): void;
	changeUnreported(change: Parameters<CoreHost<R>["change"]>[0]): void;
	change(change: Parameters<CoreHost<R>["change"]>[0]): void;
	// A pure message applied from outside, to the component at a path, now.
	apply(path: Path, messageName: string, args?: Record<string, unknown>): void;
	query(path: Path, queryName: string, ...args: unknown[]): unknown;
	stop(): void;
}
