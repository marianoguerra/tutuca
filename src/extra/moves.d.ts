import { Path } from "../path.js";
import type { Choices } from "./choice.js";
import type { Driver } from "./driver.js";
import type { Level } from "./environment.js";
import { Move } from "./story.js";
import { type Action, type Claim, type Names, type Used } from "./story-acts.js";
import type { Values } from "./values.js";
import type { Kind } from "./vocabulary.js";

// Every component in root, with the path to it.
export declare const componentPaths: (root: unknown) => [Path, unknown][];
// A message to a component of the root, with args of the type its spec says.
export declare class Messages extends Move {
	specs: readonly string[] | null;
	constructor(specs?: readonly string[] | null);
	next(driver: Driver, choices: Choices, values: Values): Action | null;
	toString(): string;
}
// An event on something shown that reacts to it.
export declare class Events extends Move {
	types: readonly string[] | null;
	constructor(types?: readonly string[] | null);
	next(driver: Driver, choices: Choices, values: Values): Action | null;
	toString(): string;
}
// The answer to an ask that waits.
export declare class Answering extends Move {
	next(driver: Driver, choices: Choices, values: Values): Action | null;
	toString(): string;
}
// Time passes, until the first thing that waits for it is due.
export declare class Time extends Move {
	next(driver: Driver): Action | null;
	toString(): string;
}
// One of several moves, each as likely as its weight says.
export declare class Weighted extends Move {
	moves: readonly Move[];
	weights: readonly number[];
	constructor(moves: readonly Move[], weights?: readonly number[]);
	next(driver: Driver, choices: Choices, values: Values, names: Names): Action | null;
	uses(): Used[];
	toString(): string;
}
// A move, only where a claim holds.
export declare class When extends Move {
	claim: Claim;
	move: Move;
	constructor(claim: Claim, move: Move);
	next(driver: Driver, choices: Choices, values: Values, names: Names): Action | null;
	uses(): Used[];
	toString(): string;
}
// A move the names have, under `moves`.
export declare class NamedMove extends Move {
	name: string;
	constructor(name: string);
	next(driver: Driver, choices: Choices, values: Values, names: Names): Action | null;
	uses(): Used[];
	toString(): string;
}
// What can be done to something nobody said the moves of.
export declare const movesAt: (level: Level) => Weighted;
export declare const MOVE_KINDS: Kind[];
