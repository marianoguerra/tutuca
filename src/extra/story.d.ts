import type { ComponentScope } from "../component.js";
import type { HostHandlers } from "../host.js";
import type { Message } from "../message.js";
import { Path } from "../path.js";
import type { Target } from "../target.js";
import type { Asked as AskedText, Locator } from "../util/find.js";
import type { Choices } from "./choice.js";
import { type Asked, Driver, type Fired } from "./driver.js";
import type { Environment, Level } from "./environment.js";
import type { Values } from "./values.js";
import type { Kind } from "./vocabulary.js";

// biome-ignore lint/suspicious/noExplicitAny: said by whoever writes the story, not here
type Given = any;
// The section of the names something is named in.
export type Section = "starts" | "checks" | "views" | "moves";
// What something names: the section, and the name.
export type Used = [Section, string];
export interface NamesSaid {
	// What a story starts from: each gives a root from values.
	starts?: Record<string, (values: Given) => unknown>;
	// What holds: of a root and its driver, or of a step.
	checks?: Record<string, (...args: Given[]) => boolean>;
	// What of a root two runs are compared by.
	views?: Record<string, (root: Given, driver: Driver<Given>) => unknown>;
	// What can be done next that no move makes: each gives an Action, or null.
	moves?: Record<
		string,
		(driver: Driver<Given>, choices: Choices, values: Values) => Action | null
	>;
	// The host's handlers.
	on?: HostHandlers;
	// What makes the target a tree is shown on.
	target?: (() => Target) | null;
	// Where what a start names is made.
	scope?: ComponentScope | null;
}
// The functions of a book, each under a name.
export declare class Names {
	starts: Record<string, (values: Given) => unknown>;
	checks: Record<string, (...args: Given[]) => boolean>;
	views: Record<string, (root: Given, driver: Driver<Given>) => unknown>;
	moves: Record<string, (driver: Driver<Given>, choices: Choices, values: Values) => Action | null>;
	on: HostHandlers;
	target: (() => Target) | null;
	scope: ComponentScope | null;
	constructor(said?: NamesSaid);
	named(section: Section, name: string): Given;
	has(section: Section, name: string): boolean;
	merged(other: Names): Names;
}
// Where a story starts: what gives the root.
export declare class Start {
	make(_names: Names, _values?: Record<string, unknown>): unknown;
	uses(): Used[];
}
export declare class Makes extends Start {
	spec: string;
	values: Record<string, unknown>;
	constructor(spec: string, values?: Record<string, unknown>);
	make(names: Names, values?: Record<string, unknown>): unknown;
	toString(): string;
}
export declare class NamedStart extends Start {
	name: string;
	values: Record<string, unknown>;
	constructor(name: string, values?: Record<string, unknown>);
	make(names: Names, values?: Record<string, unknown>): unknown;
	uses(): Used[];
	toString(): string;
}
// A step of a story: something done, or something expected.
export declare class Act {
	// The least level it runs at.
	get needs(): Level;
	// It is done: why it failed, or null.
	perform(_driver: Driver, _names: Names): string | null;
	// The same act, with what it finds looked for inside what a locator finds.
	inside(_locator: Locator): Act;
	// Whether it only looks: what a claim does, and what holds only claims.
	get looks(): boolean;
	uses(): Used[];
}
export declare class Action extends Act {
	run(_driver: Driver, _names: Names): void;
	perform(driver: Driver, names: Names): string | null;
}
// What was before something done, what was done, and what is after: `act` is null at the start.
export interface Step {
	act: Act | null;
	before: unknown;
	after: unknown;
	changed: boolean;
}
export declare class Claim extends Act {
	// Why it doesn't hold, or null.
	check(_driver: Driver, _names: Names, _step?: Step | null): string | null;
	get looks(): boolean;
	perform(driver: Driver, names: Names): string | null;
	holds(driver: Driver, names: Names, step?: Step | null): boolean;
}
export declare class Sends extends Action {
	message: Message;
	path: Path;
	constructor(message: Message, path?: Path);
	run(driver: Driver): void;
	toString(): string;
}
export declare class Applies extends Action {
	path: Path;
	messageName: string;
	args: Record<string, unknown>;
	constructor(path: Path, messageName: string, args?: Record<string, unknown>);
	run(driver: Driver): void;
	toString(): string;
}
export declare class Fires extends Action {
	locator: Locator;
	type: string;
	event: Fired;
	constructor(locator: Locator, type: string, event?: Fired);
	get needs(): Level;
	run(driver: Driver): void;
	inside(locator: Locator): Fires;
	toString(): string;
}
export declare class Answers extends Action {
	ask: string;
	outcome: string;
	value: unknown;
	constructor(ask: Asked, outcome?: string, value?: unknown);
	run(driver: Driver): void;
	toString(): string;
}
export declare class Elapses extends Action {
	milliseconds: number;
	constructor(milliseconds: number);
	run(driver: Driver): void;
	toString(): string;
}
export declare class Inside extends Act {
	locator: Locator;
	acts: readonly Act[];
	constructor(locator: Locator, acts: readonly Act[]);
	get needs(): Level;
	get looks(): boolean;
	perform(driver: Driver, names: Names): string | null;
	inside(locator: Locator): Inside;
	uses(): Used[];
	toString(): string;
}
// What is expected of something shown.
export interface Shown {
	text?: AskedText | null;
	value?: unknown;
	attrs?: Record<string, unknown>;
	count?: number | null;
}
export declare class Shows extends Claim {
	locator: Locator;
	text: AskedText | null;
	value: unknown;
	attrs: Record<string, unknown>;
	count: number | null;
	constructor(locator: Locator, { text, value, attrs, count }?: Shown);
	get needs(): Level;
	check(driver: Driver): string | null;
	inside(locator: Locator): Shows;
	toString(): string;
}
export declare class ShowsNo extends Claim {
	locator: Locator;
	constructor(locator: Locator);
	get needs(): Level;
	check(driver: Driver): string | null;
	inside(locator: Locator): ShowsNo;
	toString(): string;
}
// Expected: what is at a path says at least this, as plain data.
export declare class Has extends Claim {
	expected: unknown;
	path: Path;
	constructor(expected: unknown, path?: Path);
	check(driver: Driver): string | null;
	toString(): string;
}
// Expected: a query of the component at a path gives this.
export declare class Queries extends Claim {
	queryName: string;
	expected: unknown;
	path: Path;
	args: readonly unknown[];
	constructor(
		queryName: string,
		expected: unknown,
		{ path, args }?: { path?: Path; args?: readonly unknown[] },
	);
	check(driver: Driver): string | null;
	toString(): string;
}
// Expected: something holds of the root: the names have the function.
export declare class Holds extends Claim {
	label: string;
	name: string;
	constructor(label: string, name?: string);
	check(driver: Driver, names: Names): string | null;
	uses(): Used[];
	toString(): string;
}
// Expected of a step: only said in a rule.
export declare class Changes extends Claim {
	label: string;
	name: string;
	constructor(label: string, name?: string);
	check(driver: Driver, names: Names, step?: Step | null): string | null;
	uses(): Used[];
	toString(): string;
}
export declare class Receives extends Claim {
	message: Message;
	constructor(message: Message);
	check(driver: Driver): string | null;
	toString(): string;
}
export declare class Asks extends Claim {
	ask: string;
	args: unknown;
	constructor(ask: Asked, args?: unknown);
	check(driver: Driver): string | null;
	toString(): string;
}
// Expected: a message of a name was handled by a component.
export declare class Arrives extends Claim {
	messageName: string;
	path: Path | null;
	constructor(messageName: string, path?: Path | null);
	check(driver: Driver): string | null;
	toString(): string;
}
// What a rule's monitor is given of the run it follows.
export interface Stage {
	driver: Driver;
	names: Names;
	start: Start;
	// A driver of what a start makes, as the run's is.
	open: (start: Start) => Driver;
}
// What follows one run for a rule. Each gives why the rule is broken, or null.
export interface Monitor {
	// What it remembers, as plain data.
	state: unknown;
	after: (step: Step) => string | null;
	end: () => string | null;
	// Whether `end` lets time pass: it is asked after the others.
	passesTime?: boolean;
	stop?: () => void;
}
// What holds over a whole run.
export declare class Rule {
	start(_stage: Stage): Monitor;
	uses(): Used[];
}
export declare class Always extends Rule {
	claim: Claim;
	constructor(claim: Claim);
	start(stage: Stage): Monitor;
	uses(): Used[];
	toString(): string;
}
export declare class Never extends Rule {
	claim: Claim;
	constructor(claim: Claim);
	start(stage: Stage): Monitor;
	uses(): Used[];
	toString(): string;
}
// How long one claim has to lead to another: in steps that changed something, or in time.
export type Within = { steps: number } | { ms: number } | null;
export declare class LeadsTo extends Rule {
	from: Claim;
	to: Claim;
	within: Within;
	constructor(from: Claim, to: Claim, within?: Within);
	start(stage: Stage): Monitor;
	uses(): Used[];
	toString(): string;
}
export declare class OnlyAfter extends Rule {
	claim: Claim;
	earlier: Claim;
	constructor(claim: Claim, earlier: Claim);
	start(stage: Stage): Monitor;
	uses(): Used[];
	toString(): string;
}
// Judged by what explores: one run says nothing of it.
export declare class CanAlways extends Rule {
	claim: Claim;
	constructor(claim: Claim);
	start(): Monitor;
	uses(): Used[];
	toString(): string;
}
export declare class Agrees extends Rule {
	other: Start | null;
	view: string | null;
	constructor(other?: Start | null, view?: string | null);
	start(stage: Stage): Monitor;
	uses(): Used[];
	toString(): string;
}
export declare class Handled extends Rule {
	start(stage: Stage): Monitor;
	toString(): string;
}
export declare class EndsClean extends Rule {
	start(stage: Stage): Monitor;
	toString(): string;
}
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
