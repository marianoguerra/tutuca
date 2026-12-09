// Thrown to give a run up: what was chosen made nothing valid.
export declare class Discard extends Error {
	constructor(why?: string);
}
// Where choices are taken from, and those taken.
export declare class Choices {
	next: (n: number) => number;
	taken: number[];
	sizes: number[];
	constructor(next: (n: number) => number);
	// Choices that follow from a seed.
	static random(seed?: number): Choices;
	// The choices of a list, in order: past its end every choice is the first.
	static replay(list: readonly number[]): Choices;
	// One of n, from 0: the lower, the simpler.
	pick(n: number): number;
	int(min: number, max: number): number;
	of<T>(items: readonly T[]): T;
	bool(): boolean;
}
export declare const isSimpler: (a: readonly number[], b: readonly number[]) => boolean;
// The simplest list found that still fails. `fails` gives the choices a list really took when
// it failed, and null when it didn't.
export declare const shrink: (
	list: number[],
	fails: (list: number[]) => number[] | null,
	options?: { tries?: number },
) => number[];
// What a trial found: the choices of the simplest run that failed, and what it threw.
export declare class Failure {
	choices: number[];
	error: unknown;
	seed: number | null;
	constructor(choices: number[], error: unknown, options?: { seed?: number | null });
	toString(): string;
}
export interface Tried<T> {
	choices: number[];
	value: T | undefined;
	error: unknown;
	discarded: boolean;
}
export declare const runWith: <T>(
	body: (choices: Choices) => T,
	list: readonly number[],
) => Tried<T>;
export interface TrialOptions {
	seed?: number;
	runs?: number;
	tries?: number;
}
// A body tried on many runs: the simplest that failed, or null.
export declare const trial: (
	body: (choices: Choices) => void,
	options?: TrialOptions,
) => Failure | null;
// A trial that throws what it found.
export declare const mustHold: (body: (choices: Choices) => void, options?: TrialOptions) => void;
// Every way a body can choose, each run once.
export declare function every<T>(
	body: (choices: Choices) => T,
	options?: { most?: number },
): Generator<{ choices: number[]; value: T }, void, void>;
