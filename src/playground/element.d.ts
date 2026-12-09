import type { PlaceElement, ShownApp } from "../bench/app-element.js";
import type { Stage } from "../bench/element.js";
import type { Example } from "../bench/example.js";
import type { FetchText, Linked, Sources } from "./sources.js";
// What a playground edits its files with.
export interface Editor {
	// What is put in the page.
	element: HTMLElement;
	// The text of a file, by name: as it was fetched, and as it is now.
	setText(name: string, text: string): void;
	textOf(name: string): string | undefined;
	// Which file is being edited.
	show(name: string): void;
	// Drops every file: what is set next is another example's.
	clear(): void;
	// Takes it out of the page, and lets go of what it holds.
	destroy(): void;
	// Called when whoever edits asks for a run from the keyboard: set by the playground.
	onRun: () => void;
}
// An editor that is a `<textarea>`: what is used when no other is given.
export declare class TextareaEditor implements Editor {
	constructor(document: Document);
	element: HTMLTextAreaElement;
	// The text of each file that isn't the one shown.
	texts: Map<string, string>;
	shown: string | null;
	onRun: () => void;
	onKey(event: KeyboardEvent): void;
	setText(name: string, text: string): void;
	textOf(name: string): string | undefined;
	show(name: string): void;
	clear(): void;
	destroy(): void;
}
// What a page has, given to the playground: each has what the window gives unless said.
export interface PlaygroundGiven {
	editor?: (document: Document) => Editor;
	fetch?: FetchText;
	importModule?: (url: string) => Promise<{ default?: unknown }>;
	makeUrl?: (text: string) => string;
	dropUrl?: (url: string) => void;
}
// `<tutuca-playground>`, as a window has it defined.
export interface PlaygroundElement extends PlaceElement {
	// The playground's own app: null while it is out of a page.
	ui: ShownApp | null;
	editor: Editor | null;
	sources: Sources | null;
	linked: Linked | null;
	// What has the example on it and shows it, and the example on it now.
	stage: Stage | null;
	readonly example: Example | null;
	// Whether the next run goes on from where this one was left.
	carries: boolean;
	// What is being fetched and run.
	ready: Promise<void>;
	// Shows its own app and loads what `src` says: what joining a page does.
	start(): void;
	load(src: string): Promise<void>;
	reset(): Promise<void>;
	run(): Promise<void>;
}
// Defines `<tutuca-playground>` in a window, once, and gives its class; and `<tutuca-app>`.
export declare const definePlaygroundElement: (
	window: Window & typeof globalThis,
	given?: PlaygroundGiven,
) => { new (): PlaygroundElement };
