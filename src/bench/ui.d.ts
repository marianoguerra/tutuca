import type { Ask } from "../ask.js";
import type { ComponentScope } from "../component.js";
import type { ComponentSpec } from "../extra/component.js";
// The panels of a bench, by name.
export declare const BENCH_TABS: readonly string[];
// What is asked of whoever has the subject: `{ op, args }`, answered with what the subject
// says of itself after (`bench/subject`'s `SubjectSaid`).
export declare const BenchAsk: Ask;
// A story as it ran: `title`, `ok`, `acts`. It tells `storyWanted { title }`.
export declare const storyRunSpec: ComponentSpec;
// A bench: what a subject says of itself, shown, and what is done to it, asked. It takes
// `subject { stage }`, `look {}` and `failed { why }` from whoever has the subject.
export declare const benchSpec: ComponentSpec;
// Many books and a bench for the one open. It takes `listed { books }` and tells
// `bookWanted { src }`.
export declare const storybookSpec: ComponentSpec;
// The components of a bench: what its app is given the views of.
export declare const benchSpecs: ComponentSpec[];
// How it looks, as the text of a stylesheet.
export declare const benchStyles: string;
// The colours and the faces of the page it is in, as what a bench and a playground are drawn with.
export declare const paletteStyles: string;
// What each app it shows starts from, before its example's own styles: its controls.
export declare const placeStyles: string;
// A scope with the bench's components, or with those given: what a root that asks is made in.
export declare const benchScope: (specs?: readonly ComponentSpec[]) => ComponentScope;
