import type { Ask } from "../ask.js";
import type { HostHandlers, HostOptions } from "../host.js";
import { Message } from "../message.js";
import type { TreeNode } from "../node.js";
import { Path } from "../path.js";
import type { Target } from "../target.js";
import { AskTask, type PendingAsk } from "../tasks.js";
import type { Found, Locator } from "../util/find.js";
import { Checks, type Issue } from "./checks.js";
import type { Environment, Level } from "./environment.js";
import { Host, type HostEvent, type HostRecord, type Transition } from "./host.js";
import type { LintIssue } from "./lint.js";
import { Seeded } from "./seeded.js";
export declare class HeldAskTask extends AskTask {
	run(): void;
}
// An ask held: its name, its args, where it was asked, and what waits for its answer.
export interface HeldAsk {
	ask: string;
	args: unknown;
	path: Path;
	pending: PendingAsk;
}
export declare class DrivenHost<R = unknown> extends Host<R> {
	holds: string[];
	held: HeldAsk[];
	constructor(root: R, options?: HostOptions & { holds?: string[] });
	push(task: Parameters<Host<R>["push"]>[0]): boolean;
}
// An ask, or its name.
export type Asked = Ask | string;
// What an ask is called.
export declare const nameOfAsk: (ask: Asked) => string;
export interface DriverOptions {
	// What the root is shown on: in memory when none is said, where nothing is shown and no
	// event can be fired.
	environment?: Environment;
	seeded?: Seeded;
	// The host's own handlers.
	on?: HostHandlers;
	// The asks the driver holds until the test answers them.
	hold?: readonly Asked[];
}
// What a driver calls a problem: a task that failed, a host event with an error, something the
// checks found, an error of lint's.
export type Problem = Transition | HostEvent | Issue | LintIssue;
// What an event carries, as a view's event args read it.
export type Fired = Record<string, unknown>;
// A host and what it is given, joined for a test. Nothing runs later and nothing is read
// from the world.
export declare class Driver<R = unknown> {
	seeded: Seeded;
	environment: Environment;
	level: Level;
	target: Target | null;
	timers: { due: number; callback: () => void }[];
	timeWatchers: Set<() => void>;
	records: HostRecord[];
	// The pure messages handlers applied to what they hold.
	applied: { spec: string; name: string }[];
	unwatch: () => void;
	// Stops the host, and lets go of the target when there is one.
	leave: () => void;
	problems: Problem[];
	host: DrivenHost<R>;
	checks: Checks;
	lint: LintIssue[];
	constructor(root: R, { environment, seeded, on, hold }?: DriverOptions);
	get root(): R;
	get tree(): TreeNode;
	// The state, as text that is the same for two drivers in the same state.
	signature(): string;
	// The messages that reached the host.
	get received(): Message[];
	// The asks waiting for the test to answer them.
	get asked(): { ask: string; args: unknown; path: Path }[];
	wait(milliseconds: number, callback: () => void): () => void;
	settle(): void;
	send(message: Message, path?: Path): void;
	apply(path: Path, messageName: string, args?: Record<string, unknown>): void;
	query(path: Path, queryName: string, ...args: unknown[]): unknown;
	// Time passes: the clock moves, and what was waiting for it runs.
	elapse(milliseconds: number): void;
	// Calls back as time passes, after each thing that waited for it. Gives how it stops.
	onTime(callback: () => void): () => void;
	// The answer to an ask the driver holds.
	answer(ask: Asked, outcome?: string, value?: unknown): void;
	find(locator: Locator | Found): Found;
	// An event on something shown: the message the tree says for it, delivered where it is.
	fire(locator: Locator | Found, type: string, event?: Fired): Message;
	stop(): void;
}
