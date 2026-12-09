import type { Target } from "../target.js";

export type Level = "memory" | "tree" | "dom" | "browser";
export declare const LEVELS: Level[];
// Whether a level has all that another needs.
export declare const reaches: (level: Level, needed: Level) => boolean;
// Where a root is shown while it is driven.
export declare class Environment {
	get level(): Level;
	// A target for one run: null when nothing is shown.
	target(): Target | null;
	toString(): string;
}
export declare class Memory extends Environment {
	get level(): Level;
}
export declare class Tree extends Environment {
	makeTarget: () => Target;
	constructor(makeTarget: () => Target);
	get level(): Level;
	target(): Target;
}
// A page is shown, in a window that is given.
export declare class Dom<W = unknown> extends Environment {
	window: W;
	makeTarget: (window: W) => Target;
	constructor(window: W, makeTarget: (window: W) => Target);
	get level(): Level;
	target(): Target;
}
export declare class Browser<P = unknown, W = unknown> extends Dom<W> {
	page: P;
	constructor(page: P, window: W, makeTarget: (window: W) => Target);
	get level(): Level;
}
