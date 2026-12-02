// Types of modules that come later: a type import runs nothing.
import type { Path } from "./path.js";
import type { AnyInstance, Draft } from "./record.js";
import type { HandlerContext } from "./tasks.js";

// biome-ignore lint/suspicious/noExplicitAny: said by the handler, not here
type Given = any;
// What a function given as a handler is: it may change the draft, and what it returns, when it
// returns something, takes the component's place.
export type Run<I, A = Given> = (draft: Draft<I>, args: A, context: HandlerContext<I>) => unknown;
// What handles a message for a component: anything with `handle`, which gives the root after.
export interface Handles<A = Given> {
	handle(root: unknown, path: Path, args: A, context: HandlerContext): unknown;
}
// The function of any kind of handler: the kinds say what theirs takes.
type AnyRun<A> = (component: Given, args: A, context: Given) => unknown;
export declare class MessageHandler<I = Given, A = Given, Fn extends AnyRun<A> = Run<I, A>>
	implements Handles<A>
{
	run: Fn;
	constructor(run: Fn);
	replacement(result: unknown): AnyInstance | undefined;
	handle(root: unknown, path: Path, args: A, context: HandlerContext): unknown;
}
