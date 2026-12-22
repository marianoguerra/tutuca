import type { ComponentSpec } from "../component.js";
import type { Choices } from "./choice.js";
import type { Driver } from "./driver.js";
import type { Environment, Level } from "./environment.js";
import { type Book, type Cover, type Move, Run, type Session, type Verdict } from "./story.js";
import { type Act, type Names, Start } from "./story-acts.js";
import { type Rule } from "./story-rules.js";
import { type ValueSize, Values } from "./values.js";
import { Vocabulary } from "./vocabulary.js";

// An instance of a spec of the scope, made from choices.
export declare class Drawn extends Start {
	spec: string;
	choices: readonly number[];
	size: ValueSize;
	constructor(spec: string, choices?: readonly number[], size?: ValueSize);
	make(names: Names): unknown;
	toString(): string;
}
// Which messages each component handled and which of its fields changed, by its spec's name.
export declare class Coverage {
	specs: Record<string, { messages: string[]; fields: string[] }>;
	messages: Record<string, string[]>;
	fields: Record<string, string[]>;
	constructor();
	see(root: unknown): void;
	note(driver: Driver): this;
	// What never happened, a line each.
	missing(cover?: Cover): string[];
}
export type ExplorationMode = "random" | "exhaustive" | "anywhere";
export interface ExplorationSaid {
	runs?: number;
	states?: number;
	failure?: Run | null;
	complete?: boolean;
	// Of a failure found from anywhere: in how many acts a story leads to where it started,
	// false when no way was found, null when it wasn't looked for.
	reachable?: number | false | null;
}
// What an exploration found.
export declare class Exploration {
	mode: ExplorationMode;
	runs: number;
	states: number;
	failure: Run | null;
	complete: boolean;
	reachable: number | false | null;
	constructor(mode: ExplorationMode, said?: ExplorationSaid);
	get ok(): boolean;
	get verdict(): Verdict;
	toString(): string;
}
// Where a run starts from, and what led there.
export interface From {
	start: Start;
	acts: readonly Act[];
	title: string;
}
export interface ExplorerOptions {
	environment?: Environment | null;
	names?: Names | null;
	// How big the values it makes are: "wide" at random and "small" every way, when not said.
	size?: ValueSize | null;
}
export interface RandomOptions {
	seed?: number;
	runs?: number;
	steps?: number;
}
export interface ExhaustiveOptions {
	depth?: number;
	states?: number;
}
export interface WalkOptions {
	steps: number;
	from?: From | null;
	onEnd?: ((place: From, session: Session) => void) | null;
}
// What explores a book.
export declare class Explorer {
	book: Book;
	names: Names;
	environment: Environment;
	size: ValueSize | null;
	moves: Move;
	coverage: Coverage;
	starts: From[];
	constructor(book: Book, options?: ExplorerOptions);
	valuesFor(driver: Driver, size: ValueSize): Values;
	open(from: { start: Start; acts: readonly Act[] }, rules?: readonly Rule[]): Session | null;
	isPastBounds(session: Session): boolean;
	runOf(from: From, session: Session, choices?: number[] | null): Run;
	walk(choices: Choices, options: WalkOptions): { place: From; session: Session };
	// The run choices make, whatever became of it.
	replay(list: readonly number[], options?: Partial<WalkOptions>): Run | null;
	random(options?: RandomOptions): Exploration;
	exhaustive(options?: ExhaustiveOptions): Exploration;
	judge(
		nodes: Map<string, unknown>,
		liveness: readonly Rule[],
	): { node: unknown; rule: Rule; why: string } | null;
	anywhere(spec: string | ComponentSpec, options?: RandomOptions & ExhaustiveOptions): Exploration;
	actsTo(signature: string, options?: ExhaustiveOptions): number | null;
}
export interface ReportSaid {
	level: Level;
	stories?: Run[];
	explorations?: Exploration[];
	coverage?: Coverage;
	missing?: string[];
}
// What checking a book found.
export declare class Report {
	title: string;
	level: Level;
	stories: Run[];
	explorations: Exploration[];
	coverage: Coverage;
	missing: string[];
	constructor(book: Book, said: ReportSaid);
	get skipped(): number;
	get verdict(): Verdict;
	get ok(): boolean;
	toString(): string;
}
export interface CheckOptions extends ExplorerOptions {
	// How it is explored, each when it is said.
	explore?: {
		random?: RandomOptions | boolean;
		exhaustive?: ExhaustiveOptions | boolean;
		anywhere?: { spec: string | ComponentSpec } & RandomOptions & ExhaustiveOptions;
	};
}
// A book, checked: its stories run, and explored as `explore` says.
export declare const check: (book: Book, options?: CheckOptions) => Report;
// Everything a story, a book and what is found of them is made of, as one vocabulary.
export declare const VOCABULARY: Vocabulary;
