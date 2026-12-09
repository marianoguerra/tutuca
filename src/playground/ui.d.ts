import type { ComponentSpec } from "../extra/component.js";
import type { LintIssue } from "../extra/lint.js";
import type { StoryRun } from "../extra/story.js";
// A story as it ran, as values: what became of each act, and why.
export interface StorySaid {
	title: string;
	ok: boolean;
	acts: { text: string; outcome: string; why: string }[];
}
export declare const storySaid: (run: StoryRun) => StorySaid;
// Something lint found, as values.
export interface IssueSaid {
	level: string;
	place: string;
	message: string;
}
export declare const issueSaid: (issue: LintIssue) => IssueSaid;
// A story as it ran: `title`, `ok`, `acts`.
export declare const storyRunSpec: ComponentSpec;
// What a playground shows around its editor. It takes `sourced { files }`, `ran { stories,
// issues, titles }`, `carried { changes }` and `failed { why }` from whoever has the page, and
// tells it `runWanted`, `resetWanted` and `fileOpened { name }`. `shown` is the story shown.
export declare const playgroundSpec: ComponentSpec;
// The components of the playground: what its app is given the views of.
export declare const playgroundSpecs: ComponentSpec[];
// How it looks, as the text of a stylesheet.
export declare const playgroundStyles: string;
// What each app it shows starts from, before its example's own styles: its controls.
export declare const placeStyles: string;
