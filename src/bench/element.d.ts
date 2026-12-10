import type { Answerer, App } from "../porcelain/app.js";
import type { DomTarget } from "../target/dom.js";
import type { MargauiStyles } from "../util/margaui.js";
import type { AppPlace } from "./app-element.js";
import type { Example } from "./example.js";
import type { Subject, SubjectSaid } from "./subject.js";

// How often the time that passed is told to what is on the bench, in milliseconds.
export declare const TICK: number;
// The css of the class names the views of every example on a page use: one stylesheet, which
// every place adopts.
export declare class ClassSheet {
	constructor(window: Window, compile: CompileClasses);
	sheet: CSSStyleSheet;
	// What compiles the names into the sheet.
	styles: MargauiStyles;
	// Resolves once the sheet has the css of every name read.
	get ready(): Promise<void>;
	// The names of the views of each example, read from a target that shows nothing.
	read(...examples: Example[]): void;
	// The names of a target's views, and of each it is given later.
	watch(target: DomTarget): () => void;
	// The place has the sheet, after its own styles.
	adoptBy(place: AppPlace): void;
}
// The custom properties the css gives a place that the page says too, inherited from the page:
// its theme over margaui's default one. "" when the page says none.
export declare const pageTheme: (window: Window, css: string) => string;
// What gives the css of class names: margaui's `compile`.
export type CompileClasses = (classNames: string[]) => string | Promise<string>;
export interface StageOptions {
	// Sends a message to the bench's component.
	tell: (name: string, args: Record<string, unknown>) => void;
	live?: boolean;
	// The page's stylesheet of the views' class names, when it makes one.
	classes?: ClassSheet | null;
}
// What joins a subject to the bench that shows it, in a window.
export declare class Stage {
	window: Window;
	tell: StageOptions["tell"];
	live: boolean;
	classes: ClassSheet | null;
	// Stops watching the views of what is shown, while one is.
	unwatch: (() => void) | null;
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
	// The names of the views of every example it may show, read.
	collected: Promise<void>;
	load(src: string): Promise<void>;
	leave(): void;
}
export interface BenchElementOptions {
	importModule?: (url: string) => Promise<unknown>;
	// Given, the views' class names of every example on the page are one stylesheet.
	compileClasses?: CompileClasses | null;
}
// Defines `<tutuca-bench>` and `<tutuca-storybook>` in a window, once, and gives their classes.
export declare const defineBenchElements: (
	window: Window,
	options?: BenchElementOptions,
) => { BenchElement: new () => BenchHolder; StorybookElement: new () => BenchHolder };
