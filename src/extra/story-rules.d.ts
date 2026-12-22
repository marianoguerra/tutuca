import { Driver } from "./driver.js";
import { Claim, Names, Start, type Step, type Used } from "./story-acts.js";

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
