// What the text of a function says of what it does.
type AnyFunction = (...args: never[]) => unknown;
// The calls in a function whose results differ between runs, each with what to call instead.
export declare const worldReadsIn: (run: AnyFunction) => { call: string; instead: string }[];
// Whether a function assigns to a field of `this`.
export declare const assignsToThis: (run: AnyFunction) => boolean;
// What a function calls its context, when it does more with it than make components.
export declare const contextUsedBy: (run: AnyFunction) => string | null;
