import type { Choices } from "./choice.js";
import { type Asked, Driver } from "./driver.js";
import type { Environment, Level } from "./environment.js";
import { Act, Action, Claim, Names, Start, type Step, type Used } from "./story-acts.js";
import { type Monitor, Rule, type Stage } from "./story-rules.js";
import type { Values } from "./values.js";
import type { Kind } from "./vocabulary.js";

// What can be done next, from where a driver is.
export declare class Move {
	next(_driver: Driver, _choices: Choices, _values: Values, _names: Names): Action | null;
	uses(): Used[];
}
export type ActOutcome = "ok" | "failed" | "error" | "skipped";
export type ActAt = "start" | "act" | "end";
// What became of an act of a story.
export declare class ActResult {
	act: Act | null;
	number: number;
	outcome: ActOutcome;
	why: string;
	at: ActAt;
	rule: string | null;
	constructor(
		act: Act | null,
		number: number,
		outcome: ActOutcome,
		why?: string,
		{ at, rule }?: { at?: ActAt; rule?: string | null },
	);
	toString(): string;
}
export interface SessionSaid {
	start: Start;
	names: Names;
	environment: Environment;
	hold?: readonly string[];
	rules?: readonly Rule[];
	values?: Record<string, unknown>;
}
// One run under way.
export declare class Session {
	start: Start;
	names: Names;
	environment: Environment;
	hold: readonly string[];
	rules: readonly Rule[];
	values: Record<string, unknown>;
	results: ActResult[];
	actions: Act[];
	failed: boolean;
	// The level something to do needed and the run has not, once it did: what follows is left out.
	lacks: Level | null;
	driver: Driver;
	stage: Stage;
	monitors: { rule: Rule; monitor: Monitor }[];
	constructor(said: SessionSaid);
	open(start: Start): Driver;
	problemsFrom(count: number): string;
	record(result: ActResult): ActResult;
	follow(step: Step | null, number: number, at: ActAt): ActResult | null;
	// What the driver's state is told by, with what each monitor remembers.
	get key(): string;
	take(act: Act): ActResult;
	finish(): this;
	stop(): void;
}
export type Verdict = "ok" | "broken" | "error";
// A story, run.
export declare class Run {
	story: Story;
	driver: Driver;
	results: ActResult[];
	actions: Act[];
	level: Level;
	choices: number[] | null;
	constructor(story: Story, session: Session, { choices }?: { choices?: number[] | null });
	get failure(): ActResult | null;
	get ok(): boolean;
	get verdict(): Verdict;
	get skipped(): ActResult[];
	asStory(title?: string): Story;
	toString(): string;
}
export interface StorySaid {
	start: Start;
	acts?: readonly Act[];
	rules?: readonly Rule[];
	// A rule the story is there to break.
	expect?: Rule | null;
	names?: Names | null;
}
// What a run may say: other names, where it is shown, other values for its start.
export interface RunOptions {
	names?: Names | null;
	environment?: Environment | null;
	values?: Record<string, unknown>;
}
// Where something starts, what is done to it and what holds of it, as data.
export declare class Story {
	title: string;
	start: Start;
	acts: readonly Act[];
	rules: readonly Rule[];
	expect: Rule | null;
	names: Names | null;
	book: Book | null;
	constructor(title: string, { start, acts, rules, expect, names }: StorySaid);
	get fullTitle(): string;
	uses(): Used[];
	session(options?: RunOptions): Session;
	run(options?: RunOptions): Run;
	check(options?: RunOptions): Run;
}
export type Cover = "none" | "messages" | "fields";
export declare const COVERS: Cover[];
export interface BookSaid {
	stories?: readonly Story[];
	rules?: readonly Rule[];
	moves?: readonly Move[];
	bounds?: Claim | null;
	cover?: Cover;
	hold?: readonly Asked[];
}
// Stories about the same thing, and what they share.
export declare class Book {
	title: string;
	stories: readonly Story[];
	rules: readonly Rule[];
	moves: readonly Move[];
	bounds: Claim | null;
	cover: Cover;
	hold: string[];
	names: Names | null;
	constructor(title: string, said?: BookSaid, names?: Names | null);
	uses(): Used[];
	// The same book with names: what one read from data is given to be run.
	named(names: Names): Book;
	check(options?: RunOptions): Run[];
}
// The kinds of what a story is made of.
export declare const STORY_KINDS: Kind[];
