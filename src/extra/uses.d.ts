// What a component needs from others, said by name and by the shape it expects: a message it
// sends, an ask it asks, a component it makes, a value it is provided. The other side may be
// one it doesn't know.
import type { AnyAsk, Ask } from "../ask.js";
import type { AnyComponent, AnyComponentSpec, ComponentScope } from "../component.js";
import { type Args, Message } from "../message.js";
import type { Type as CoreType, Fields, FieldValues } from "../schema.js";
import type { HandlerContext } from "../tasks.js";
import type { Send } from "../view.js";
import type { Implementable } from "./component.js";

// biome-ignore lint/suspicious/noExplicitAny: the args of a shape that isn't said
type Given = any;
// The args a shape says: any, of one that isn't said.
export type ArgsOfShape<S> =
	S extends CoreType<infer T> ? T : S extends Fields ? FieldValues<S> : Given;
// The args as a message holds them.
export type AsArgs<A> = A extends Args ? A : Args;
// The args of a send: each as the shape says it, or read when the view is evaluated or the
// event happens.
export type SentArgs<A> = { readonly [K in keyof A]: A[K] | object };
// What makes the messages of a name and a shape: called, it gives the message; `with` gives
// the send for a view, where some args are read as the event happens.
export interface MessageMaker<
	N extends string = string,
	S extends CoreType | null = CoreType | null,
> {
	(
		...args: Record<never, never> extends ArgsOfShape<S>
			? [args?: ArgsOfShape<S>]
			: [args: ArgsOfShape<S>]
	): Message<N, AsArgs<ArgsOfShape<S>>>;
	readonly name: N;
	readonly shape: S;
	with(args?: SentArgs<ArgsOfShape<S>>): Send<N>;
}
export declare const messageMaker: <N extends string, S extends CoreType | null>(
	name: N,
	shape: S,
) => MessageMaker<N, S>;
export interface UseOptions<O extends boolean = boolean> {
	optional?: O;
}
// A use, as data: its key, what kind of thing it needs, by which name, and what it expects.
export type UseSaid = { key: string; optional: boolean } & (
	| { kind: "message"; name: string; shape: CoreType | null }
	| {
			kind: "ask";
			name: string;
			args: CoreType | null;
			success: CoreType | null;
			error: CoreType | null;
	  }
	| { kind: "component"; name: string; implements: (Implementable & { name: string }) | null }
	| { kind: "provided"; name: string; type: CoreType | null }
);
export declare class Use<O extends boolean = boolean> {
	optional: O;
	constructor(options?: UseOptions<O>);
	problemIn(_scope: ComponentScope): string | null;
	bind(_context: HandlerContext): unknown;
	// What it is, as data, under the key a spec has it by (`extra/describe`).
	said(key: string): { key: string; optional: boolean; kind: string; name: string | null };
}
export declare class MessageUse<
	N extends string = string,
	S extends CoreType | null = CoreType | null,
> extends Use {
	name: N;
	shape: S;
	constructor(name: N, shape?: S, options?: UseOptions);
	bind(): MessageMaker<N, S>;
	said(key: string): Extract<UseSaid, { kind: "message" }>;
}
// What an ask is asked with.
export type ArgsOfAsk<K> = K extends Ask<infer A, Given, Given> ? A : Given;
// What a handler asks with: called with the args, it asks; `cancel` gives up what it asked.
export interface Asking<A = Given> {
	(args?: A, options?: { timeout?: number | null; detached?: boolean }): void;
	cancel(): void;
}
export declare class AskUse<K extends AnyAsk = AnyAsk> extends Use {
	ask: K;
	constructor(ask: K, options?: UseOptions);
	problemIn(scope: ComponentScope): string | null;
	bind(context: HandlerContext): Asking<ArgsOfAsk<K>>;
	said(key: string): Extract<UseSaid, { kind: "ask" }>;
}
// What a handler gets of a component it uses: the spec the scope has under the name, and
// `make`, which makes one there.
export interface UsedComponent {
	spec: AnyComponentSpec;
	make(values?: Record<string, unknown>): AnyComponent;
}
// A component it makes or holds, by the name its scope has it under, and what it expects it
// to implement (null: nothing).
export declare class ComponentUse<O extends boolean = boolean> extends Use<O> {
	name: string;
	implements: (Implementable & { name: string }) | null;
	constructor(
		name: string,
		options?: UseOptions<O> & { implements?: (Implementable & { name: string }) | null },
	);
	lookIn(scope: ComponentScope): { spec: AnyComponentSpec | null; problem: string | null };
	problemIn(scope: ComponentScope): string | null;
	// Null only for an optional one: one that must be met and isn't is thrown.
	bind(context: HandlerContext): O extends true ? UsedComponent | null : UsedComponent;
	said(key: string): Extract<UseSaid, { kind: "component" }>;
}
// A value provided from above, by name, of the type it expects (null: any).
export declare class ProvidedUse<T = unknown, O extends boolean = boolean> extends Use<O> {
	name: string;
	type: CoreType<T> | null;
	constructor(name: string, type?: CoreType<T> | null, options?: UseOptions<O>);
	// Null only for an optional one: one that must be there and isn't is thrown.
	bind(context: HandlerContext): O extends true ? T | null : T;
	said(key: string): Extract<UseSaid, { kind: "provided" }>;
}
// What a spec uses that isn't met in a scope. One that is optional is left out.
export interface Unmet {
	key: string;
	use: Use;
	problem: string;
}
export declare const unmetUses: (
	spec: { uses?: Readonly<Record<string, Use>> },
	scope: ComponentScope,
) => Unmet[];
