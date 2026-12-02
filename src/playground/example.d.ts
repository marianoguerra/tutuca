import type { ComponentScope } from "../component.js";
import type { LintIssue } from "../extra/lint.js";
import type { Book, Story, StoryRun } from "../extra/story.js";
import type { TextTarget } from "../extra/to-html.js";
import type { HostOptions } from "../host.js";
import type { AnyInstance } from "../record.js";
import type { Target } from "../target.js";
import type { AppPlace, ShownApp } from "./app-element.js";
// What an example says: what `app()` takes, except where, and the stories about it.
export interface ExampleSaid extends HostOptions {
	// What it starts with: what an example with stories may leave out.
	root?: AnyInstance | null;
	specs?: readonly object[];
	// Gives a target the views of specs written without them: `target.define(spec, views)`.
	views?: ((target: Target) => void) | null;
	book?: Book | null;
	// The text of a stylesheet for where it is shown.
	styles?: string;
}
// What is shown of an example that has no stories is called this.
export declare const APP_TITLE: string;
// Where a story was left: its root, and the example whose components it is of.
export interface Left {
	root: AnyInstance;
	example: Example;
}
// What a story is shown from, and what making it again did to what didn't fit, a line each.
export interface Started {
	root: AnyInstance;
	changes: string[];
}
export declare class Example {
	constructor(said: ExampleSaid);
	root: AnyInstance | null;
	specs: readonly object[];
	views: ((target: Target) => void) | null;
	book: Book | null;
	styles: string;
	// What is left is the host's: `on`, `wait`, `budget`.
	hostOptions: HostOptions;
	// Each spec by its name: where a component made in no scope is found.
	scope: ComponentScope;
	// Each story that was run, to its run.
	runs: Map<Story, StoryRun>;
	readonly stories: readonly Story[];
	// What can be shown of it, by name: each story, or the root alone when it has none.
	readonly titles: string[];
	storyOf(title: string): Story | null;
	// What a title starts with: where its story's acts leave what it makes, or the root.
	make(title?: string): AnyInstance;
	// What a title is shown from: as it makes it, or from where it was left.
	start(title?: string, from?: Left | null): Started;
	// A title's app, shown in a place: from `root` when one is given.
	show(place: AppPlace, shown?: { title?: string; root?: AnyInstance }): ShownApp;
	// A target with the views the specs were written with for a page, which shows nothing a
	// page does.
	target(): TextTarget;
	// What is wrong in its components and views, found without running them.
	lint(): LintIssue[];
	// A story of its book, run once.
	runOf(story: Story): StoryRun;
	// Each story of its book, run.
	runStories(): StoryRun[];
}
// The example a module says. One that says none throws, and says how one is said.
export declare const exampleOf: (module: { default?: unknown }) => Example;
