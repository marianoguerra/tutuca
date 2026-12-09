import type { Answerer, App } from "../porcelain/app.js";
import type { AppPlace } from "./app-element.js";
import type { Example } from "./example.js";
import type { Subject, SubjectSaid } from "./subject.js";

// How often the time that passed is told to what is on the bench, in milliseconds.
export declare const TICK: number;
export interface StageOptions {
	// Sends a message to the bench's component.
	tell: (name: string, args: Record<string, unknown>) => void;
	live?: boolean;
}
// What joins a subject to the bench that shows it, in a window.
export declare class Stage {
	window: Window;
	tell: StageOptions["tell"];
	live: boolean;
	subject: Subject | null;
	count: number;
	// The wait for the next look at the time, while something waits for it, and when it began.
	ticking: unknown;
	ticked: number;
	constructor(window: Window, options: StageOptions);
	// Who answers what a bench asks: given to the app the bench is in.
	get asks(): Answerer[];
	perform(op: string, args: Record<string, unknown>): SubjectSaid;
	// An example is put on the bench, in place of the one before.
	put(example: Example, options?: { carry?: boolean }): Subject;
	// The subject, shown in the place the bench left for it.
	show(place: AppPlace): void;
	tick(): void;
	leave(): void;
}
export interface BenchHolder extends HTMLElement {
	ui: App | null;
	stage: Stage | null;
	// What is being imported and put on: for whoever waits for it.
	ready: Promise<void>;
	load(src: string): Promise<void>;
	leave(): void;
}
export interface BenchElementOptions {
	importModule?: (url: string) => Promise<unknown>;
}
// Defines `<tutuca-bench>` and `<tutuca-storybook>` in a window, once, and gives their classes.
export declare const defineBenchElements: (
	window: Window,
	options?: BenchElementOptions,
) => { BenchElement: new () => BenchHolder; StorybookElement: new () => BenchHolder };
