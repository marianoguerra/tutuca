import type { ComponentSpec } from "../extra/component.js";
// What a playground is: the files of an example beside a bench (`bench`, a `Bench`). It takes
// `sourced { files }`, `ran {}` and `failed { why }` from whoever has the page, and tells it
// `runWanted`, `resetWanted` and `fileOpened { name }`.
export declare const playgroundSpec: ComponentSpec;
// The components of the playground, the bench's with them: what its app is given the views of.
export declare const playgroundSpecs: ComponentSpec[];
// How it looks, as the text of a stylesheet: the bench's goes beside it.
export declare const playgroundStyles: string;
