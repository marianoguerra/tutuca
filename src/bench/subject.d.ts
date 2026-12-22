import type { Driver } from "../extra/driver.js";
import type { Environment, Level } from "../extra/environment.js";
import type { Exploration, ExplorationMode, Report } from "../extra/explore.js";
import type { LintIssue } from "../extra/lint.js";
import { type Book, type Run, type Session, type Story } from "../extra/story.js";
import { type Act, type Names, Start } from "../extra/story-acts.js";
import type { Example } from "./example.js";

// A root that is given: where a run goes on from what was left.
export declare class Given extends Start {
	root: unknown;
	constructor(root: unknown);
	make(): unknown;
	toString(): string;
}
// What became of an act, as values.
export interface ActSaid {
	text: string;
	outcome: string;
	why: string;
}
// A run as values: what became of each act, and why.
export interface RunSaid {
	title: string;
	ok: boolean;
	acts: ActSaid[];
}
export declare const runSaid: (run: Run) => RunSaid;
// Something lint found, as values.
export interface IssueSaid {
	level: string;
	place: string;
	message: string;
}
export declare const issueSaid: (issue: LintIssue) => IssueSaid;
// What a subject says of itself, as plain data: what a bench shows.
export interface SubjectSaid {
	titles: string[];
	shown: string;
	level: Level;
	carried: boolean;
	changes: string[];
	live: boolean;
	holding: boolean;
	cursor: number;
	acts: ActSaid[];
	broken: string[];
	ok: boolean;
	source: string;
	// What is shown, as text: of a tree, and "" in memory and on a page.
	text: string;
	state: string;
	records: string[];
	asked: { ask: string; args: string; at: string }[];
	timers: number[];
	now: number;
	rules: { text: string; remembers: string; broken: boolean }[];
	stories: RunSaid[];
	covered: string[];
	missing: string[];
	explorations: { mode: string; ok: boolean; text: string; source: string }[];
	issues: IssueSaid[];
}
export interface SubjectOptions {
	// What the run under way is shown on: the tree of the example's views unless given.
	environment?: Environment | null;
	// Whether time passes by itself, and asks go to whoever answers them once the acts are done.
	live?: boolean;
	// How what comes later gets its turn when it is live: with none, it waits for `tick`.
	requestTurn?: ((run: () => void) => void) | null;
}
export interface StartOptions {
	// Where it goes on from, with no acts of its own.
	root?: unknown;
	// How many of its acts are taken: all of them unless said.
	upTo?: number | null;
	// What carrying the root did to what didn't fit.
	changes?: string[];
}
// What a bench has on it: an example, live.
export declare class Subject {
	example: Example;
	requestTurn: ((run: () => void) => void) | null;
	tree: Environment;
	environment: Environment;
	names: Names;
	book: Book;
	kept: Story[];
	live: boolean;
	holding: boolean;
	onChange: () => void;
	title: string;
	story: Story | null;
	session: Session | null;
	acts: Act[];
	cursor: number;
	carried: boolean;
	touched: boolean;
	changes: string[];
	pending: number;
	report: Report | null;
	found: Exploration[];
	issues: LintIssue[];
	constructor(example: Example, options?: SubjectOptions);
	get stories(): Story[];
	get titles(): string[];
	get driver(): Driver | null;
	get asks(): string[];
	get source(): string;
	get isTouched(): boolean;
	// Whether time passing would do anything.
	get isWaiting(): boolean;
	start(title?: string, options?: StartOptions): this;
	replay(count: number): this;
	// The example's `asks`, said in the scope of the run's root while it is on the bench.
	sayAnswerers(): void;
	forgetAnswerers: () => void;
	hold(): void;
	step(): this;
	back(): this;
	play(): this;
	restart(): this;
	// Something is done by hand: it is the next act.
	did(act: Act): this;
	answer(ask: string, outcome?: "ok" | "error" | "unhandled", text?: string): this;
	elapse(milliseconds: number): this;
	letPass(): this;
	settleTime(): void;
	// So much time passed in the world: whether anything changed.
	tick(milliseconds: number): boolean;
	setLive(live: boolean): this;
	setHolding(holding: boolean): this;
	checked(): Report;
	explore(mode?: ExplorationMode, options?: Record<string, number>): Exploration;
	keep(mode: string): this;
	// Something asked of it by name, and what it says of itself after.
	perform(op: string, args?: Record<string, unknown>): SubjectSaid;
	said(): SubjectSaid;
	leave(): void;
}
