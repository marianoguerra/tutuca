// Types of another module: a type import runs nothing.
import type { Handles, Run } from "./handler.js";

// biome-ignore lint/suspicious/noExplicitAny: said by whoever writes the ask, not here
type Given = any;
export type AnswerOutcome = "ok" | "error" | "timeout" | "unhandled";
// What says whether a value is one of a type, to this module (a `schema` type).
export interface Checks<T = unknown> {
	is(value: unknown): value is T;
}
// What an ask may say of itself: the type of its args, of what an answer that came out ok
// gives, and of what one that came out in error gives. A type left null isn't said.
export interface AskTypes<A = Given, R = Given, E = Given> {
	args?: Checks<A> | null;
	success?: Checks<R> | null;
	error?: Checks<E> | null;
}
// An ask is a name. `A` is what it is asked with, `R` what an answer that came out ok gives,
// and `E` what one that came out in error gives.
export declare class Ask<A = void, R = unknown, E = unknown> {
	name: string;
	args: Checks<A> | null;
	success: Checks<R> | null;
	error: Checks<E> | null;
	// Nothing at run time: what keeps A, R and E part of the type.
	readonly types?: {
		args: A;
		answer: R;
		error: E;
	};
	constructor(name: string, types?: AskTypes<A, R, E>);
	toString(): string;
}
export type AnyAsk = Ask<Given, Given, Given>;
// What came of an ask, for the component that asked: how it came out, and the value with it.
export declare class Answer {
	askName: string;
	outcome: AnswerOutcome;
	value: unknown;
	constructor(askName: string, outcome: AnswerOutcome, value: unknown);
}
export interface HandlersByOutcome<I, R> {
	ok?: Run<I, R> | Handles;
	error?: Run<I, unknown> | Handles;
	timeout?: Run<I, number> | Handles;
	unhandled?: Run<I, string> | Handles;
}
export declare class AnswerHandler<I = Given, R = Given> {
	ask: Ask<Given, R>;
	handlers: HandlersByOutcome<I, R>;
	constructor(ask: Ask<Given, R>, handlers?: HandlersByOutcome<I, R>);
}
