// Types of modules this one doesn't use: a type import runs nothing.
import type { Answer, AnswerOutcome, AnyAsk, Ask } from "./ask.js";
import type {
	AnyComponent,
	AnyComponentSpec,
	AskHandler,
	ComponentScope,
	MessageFor,
	ValuesOf,
} from "./component.js";
import { Address, type Delivery } from "./deliver.js";
import { Message } from "./message.js";
import {
	type AbstractPath,
	type AbstractPathFor,
	type AbstractStep,
	type Follow,
	Path,
	type PathStep,
} from "./path.js";
import { Task } from "./queue.js";
import type { InstanceOf } from "./record.js";
import type { State } from "./state.js";
import {
	type ProgressReport,
	type SettledReport,
	TaskGroup,
	type TaskGroups,
	Watcher,
} from "./task-group.js";
export type Wait = (milliseconds: number, callback: () => void) => () => void;
export interface TaskHost {
	// The State holding the root: what a task reads and changes of it.
	state: Pick<State<unknown>, "get" | "update">;
	// Whether the task was queued: one of a cancelled group isn't.
	push(task: Task): boolean;
	receive(message: Message): boolean;
	asks: Set<PendingAsk>;
	wait: Wait | null;
	groups: TaskGroups;
	now(): number;
	uuid(): string;
	random(): number;
}
export type Sender = Address | TaskHost;
export type AskOutcome = AnswerOutcome | "cancelled";
// How a component watches what a message it sends causes: the messages it is told with, and
// how long it waits before giving it up.
export interface WatchOptions {
	settled?: Message | null;
	progress?: Message | null;
	timeout?: number | null;
	// In no group of what caused it.
	detached?: boolean;
}
export declare class DeliveryTask extends Task {
	host: TaskHost;
	from: Sender;
	path: Path | null;
	message: Message | null;
	// The one component it is for, wherever that is by now; null for whoever is at its path.
	get addressee(): Address | null;
	get shouldRun(): boolean;
	handled: boolean | null;
	constructor(host: TaskHost, from: Sender);
	get groupOfEffects(): TaskGroup | null;
	get notification(): Notification | null;
	pathIn(_root: unknown): Path | null;
	messageNow(): Message | null;
	deliverIn(root: unknown, path: Path, context: HandlerContext): Delivery;
	run(): void;
}
export declare class SendTask extends DeliveryTask {
	path: Path;
	message: Message;
	constructor(host: TaskHost, path: Path, message: Message, from: Sender);
}
export declare class SendAtTask extends DeliveryTask {
	basePath: Path;
	abstractPath: AbstractPath;
	message: Message;
	constructor(
		host: TaskHost,
		basePath: Path,
		abstractPath: AbstractPath,
		message: Message,
		from: Sender,
	);
	pathIn(root: unknown): Path | null;
}
export declare class Notification extends TaskGroup {}
export declare class NotifyTask extends SendTask {
	get groupOfEffects(): TaskGroup | null;
	get notification(): Notification | null;
}
export declare class HostReceiveTask extends Task {
	host: TaskHost;
	message: Message;
	handled: boolean | null;
	constructor(host: TaskHost, message: Message);
	run(): void;
}
export declare class HostNotifyTask extends HostReceiveTask {}
export declare class ReplyTask extends SendTask {
	to: Address;
	constructor(host: TaskHost, to: Address, message: Message, from: Sender);
	get addressee(): Address;
}
export declare class HostReplyTask extends HostReceiveTask {}
export declare class AnswerTask extends DeliveryTask {
	asker: Address;
	path: Path;
	answer: Answer;
	constructor(host: TaskHost, asker: Address, answer: Answer);
	get addressee(): Address;
	deliverIn(root: unknown, path: Path, context: HandlerContext): Delivery;
}
export declare class PendingAsk {
	host: TaskHost;
	asker: Address;
	name: string;
	// The group it keeps open until its answer is pushed.
	group: TaskGroup | null;
	// For whoever answers: aborted when the answer is no longer wanted.
	controller: AbortController;
	outcome: AskOutcome | null;
	stopWaiting: (() => void) | null;
	constructor(host: TaskHost, asker: Address, name: string, group?: TaskGroup | null);
	get signal(): AbortSignal;
	waitAtMost(timeout: number): void;
	answerWith(handler: AskHandler, args: unknown): void;
	settle(outcome: AskOutcome, value?: unknown): boolean;
}
export declare class AskTask extends Task {
	host: TaskHost;
	asker: Address;
	name: string;
	args: unknown;
	timeout: number | null;
	// The PendingAsk, once the task has run and found someone to answer.
	pending: PendingAsk | null;
	wait(pending: PendingAsk): PendingAsk;
	constructor(host: TaskHost, asker: Address, name: string, args: unknown, timeout?: number | null);
	get shouldRun(): boolean;
	run(): void;
}
export declare class CancelAskTask extends Task {
	host: TaskHost;
	asker: Address;
	name: string;
	// How many it gave up; null until it has run.
	cancelled: number | null;
	constructor(host: TaskHost, asker: Address, name: string);
	run(): void;
}
export declare class SettledTask extends DeliveryTask {
	to: Address;
	path: Path;
	message: Message;
	// The group it tells of. The task itself is in the one outside it.
	of: TaskGroup;
	constructor(host: TaskHost, to: Address, message: Message, of: TaskGroup);
	get addressee(): Address;
	report(): SettledReport | ProgressReport;
	messageNow(): Message;
}
export declare class ProgressTask extends SettledTask {
	report(): ProgressReport;
}
export declare class ComponentWatcher extends Watcher {
	host: TaskHost;
	address: Address;
	// The messages it is told with; null for what it isn't told.
	settledMessage: Message | null;
	progressMessage: Message | null;
	constructor(
		host: TaskHost,
		address: Address,
		settled?: Message | null,
		progress?: Message | null,
	);
	settled(group: TaskGroup): void;
	progressed(group: TaskGroup): boolean;
}
// biome-ignore lint/suspicious/noExplicitAny: any component, when not said
export declare class HandlerContext<I = any> {
	// Nothing at run time: what keeps I part of the type.
	readonly of?: I;
	host: TaskHost;
	path: Path;
	from: Sender;
	group: TaskGroup | null;
	notification: Notification | null;
	scope: ComponentScope | null;
	message: Message | null;
	tasks: Task[];
	cancels: string[];
	constructor(
		host: TaskHost,
		path: Path,
		from: Sender,
		group?: TaskGroup | null,
		notification?: Notification | null,
		scope?: ComponentScope | null,
		message?: Message | null,
	);
	add(task: Task, group?: TaskGroup | null): void;
	// What the component says it uses, as its spec gives it to a handler.
	// biome-ignore lint/suspicious/noExplicitAny: said by the spec's uses, not here
	get uses(): Readonly<Record<string, any>>;
	get address(): Address;
	sendAt<const Ss extends readonly AbstractStep[]>(
		abstractPath: AbstractPathFor<I, Ss>,
		message: MessageFor<Follow<I, Ss>>,
		watch?: WatchOptions,
	): string | null;
	forwardAt<const Ss extends readonly AbstractStep[]>(
		abstractPath: AbstractPathFor<I, Ss>,
		message: MessageFor<Follow<I, Ss>>,
		watch?: WatchOptions,
	): string | null;
	notify(message: Message): void;
	stopNotification(): void;
	reply(message: Message): void;
	get sourceStep(): PathStep | null;
	stepTo(path: Path): PathStep | null;
	ask<A>(
		ask: Ask<A, unknown>,
		...rest: undefined extends A
			? [
					args?: A,
					options?: {
						timeout?: number | null;
						detached?: boolean;
					},
				]
			: [
					args: A,
					options?: {
						timeout?: number | null;
						detached?: boolean;
					},
				]
	): void;
	cancelAsk(ask: AnyAsk): void;
	addWatched(task: Task, { settled, progress, timeout, detached }?: WatchOptions): string | null;
	cancelGroup(id: string): void;
	now(): number;
	uuid(): string;
	random(): number;
	provided(name: string): unknown;
	make<S extends AnyComponentSpec>(spec: S, values?: ValuesOf<S>): InstanceOf<S>;
	make(name: string, values?: Record<string, unknown>): AnyComponent;
}
