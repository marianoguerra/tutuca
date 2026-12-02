import type { Collection, CollectionKey, LoopEntry } from "./loop.js";
import {
	AbstractMessage,
	type Args,
	type Expects,
	type Reacting,
	Reaction,
	type ReactionOptions,
} from "./message.js";
import { Element, PathNode, Text, type TreeNode } from "./node.js";
import { type PathStep } from "./path.js";
export type Locals = Record<string, unknown>;
export interface Looping {
	of: EachSource | null;
	// biome-ignore lint/suspicious/noExplicitAny: a loop says the component and items it is of
	entries(it: any, collection: any): LoopEntry[];
}
export declare class ViewContext<It = unknown> {
	it: It;
	locals: Locals;
	constructor(it: It, locals?: Locals);
	withLocals(locals: Locals): ViewContext<It>;
	loopFor(loopName: string): Looping;
	localsFor(localsName: string): Locals;
	lookupProvided(name: string): {
		value: unknown;
	} | null;
}
export declare class ViewExpression<T = unknown, N = unknown, S extends string = string> {
	readonly needs?: N;
	readonly sends?: S;
	parts(): unknown[];
	eval(_context: ViewContext): T;
}
export type Has<K extends string, V = unknown> = string extends K
	? unknown
	: {
			readonly [P in K]: V;
		};
export type SourceNeeds<Src> = Src extends string ? Has<Src, Collection> : unknown;
type Needing<P> =
	P extends ViewExpression<unknown, infer N, string>
		? (it: N) => void
		: P extends Element<infer C, infer E, infer A>
			? Needing<C | E | A>
			: P extends PathNode<infer C>
				? Needing<C>
				: P extends readonly (infer U)[]
					? Needing<U>
					: never;
export type NeedsOf<P> = [Needing<P>] extends [never]
	? unknown
	: Needing<P> extends (it: infer N) => void
		? N
		: never;
export type SendsOf<P> =
	P extends ViewExpression<unknown, unknown, infer S>
		? Said<S>
		: // biome-ignore lint/suspicious/noExplicitAny: any args, any context
			P extends AbstractMessage<infer N, any, any> | Reaction<infer N, any, any>
			? Said<N>
			: P extends Element<infer C, infer E, unknown>
				? SendsOf<C | E>
				: P extends PathNode<infer C>
					? SendsOf<C>
					: P extends readonly (infer U)[]
						? SendsOf<U>
						: never;
type Said<N extends string> = string extends N ? never : N;
export type ViewProblem<V, It, Names extends string = string> = [It] extends [NeedsOf<V>]
	? [SendsOf<V>] extends [Names]
		? unknown
		: {
				noSuchMessage: Exclude<SendsOf<V>, Names>;
			}
	: [Exclude<keyof NeedsOf<V>, keyof It>] extends [never]
		? {
				viewNeeds: NeedsOf<V>;
			}
		: {
				noSuchField: Exclude<keyof NeedsOf<V>, keyof It>;
			};
export type ViewChild =
	| ViewExpression
	| ViewElement
	| PathNode<ViewChild>
	| Text
	| string
	| number
	| boolean
	| null
	| undefined
	| readonly ViewChild[];
export type ViewReacting = Reacting | ViewExpression;
export type ViewReactions = ViewReacting | readonly ViewReacting[];
export type ViewElement = Element<ViewChild, ViewReactions>;
export declare function evalPart<T>(part: ViewExpression<T>, context: ViewContext): T;
export declare function evalPart(part: unknown, context: ViewContext): unknown;
export declare const evalNodes: (view: unknown, context: ViewContext) => TreeNode[];
export declare const evalView: (view: unknown, context: ViewContext) => TreeNode;
export declare class Field<K extends string = string> extends ViewExpression<
	unknown,
	Has<K>,
	never
> {
	name: K;
	constructor(name: K);
	eval(context: ViewContext): unknown;
}
export declare class Local extends ViewExpression<unknown, unknown, never> {
	name: string;
	constructor(name: string);
	eval(context: ViewContext): unknown;
}
export declare class Property<Src = unknown> extends ViewExpression<unknown, NeedsOf<Src>, never> {
	source: Src;
	name: string;
	constructor(source: Src, name: string);
	parts(): unknown[];
	eval(context: ViewContext): unknown;
}
// A function of `it`, called with what its parts give: a query that takes something.
export declare class Call<
	K extends string = string,
	As extends readonly unknown[] = unknown[],
> extends ViewExpression<
	unknown,
	Has<K, (...args: never[]) => unknown> & NeedsOf<As[number]>,
	never
> {
	name: K;
	args: As;
	constructor(name: K, ...args: As);
	parts(): unknown[];
	eval(context: ViewContext): unknown;
}
export declare class If<Te = unknown, Tr = unknown, Ot = null> extends ViewExpression<
	unknown,
	NeedsOf<Te | Tr | Ot>,
	SendsOf<Tr | Ot>
> {
	test: Te;
	whenTrue: Tr;
	otherwise: Ot;
	constructor(test: Te, whenTrue: Tr, otherwise?: Ot);
	parts(): unknown[];
	eval(context: ViewContext): unknown;
}
export declare class Send<N extends string = string, A extends Args = Args> extends ViewExpression<
	AbstractMessage<N>,
	NeedsOf<A[keyof A]>,
	N
> {
	name: N;
	args: A;
	// What its args are expected to look like: the message keeps it.
	expects: Expects | null;
	constructor(name: N, args?: A, expects?: Expects | null);
	parts(): unknown[];
	eval(context: ViewContext): AbstractMessage<N>;
}
export type Sendable = ViewExpression<AbstractMessage, unknown, string> | AbstractMessage;
export declare class On<Sd extends Sendable = Sendable> extends ViewExpression<
	Reaction,
	NeedsOf<Sd>,
	SendsOf<Sd>
> {
	send: Sd;
	options: ReactionOptions;
	constructor(send: Sd, options?: ReactionOptions);
	parts(): unknown[];
	eval(context: ViewContext): Reaction;
}
export interface CollectionSource {
	collectionIn(context: ViewContext): Collection;
	stepFor(collection: Collection, key: CollectionKey, context: ViewContext): PathStep;
	entriesIn?(context: ViewContext, collection: Collection): LoopEntry[];
}
export type EachSource = string | CollectionSource;
export declare const collectionOf: (context: ViewContext, source: EachSource) => Collection;
export declare const stepIn: (
	context: ViewContext,
	source: EachSource,
	collection: Collection,
	key: CollectionKey,
) => PathStep;
export declare const loopEntries: (
	context: ViewContext,
	source: EachSource,
	collection: Collection,
) => LoopEntry[];
export declare const sourceEntries: (
	context: ViewContext,
	source: EachSource,
) => (LoopEntry & {
	step: PathStep;
})[];
export declare class Each<Src extends EachSource = EachSource, B = unknown> extends ViewExpression<
	PathNode[],
	SourceNeeds<Src> & NeedsOf<B>,
	never
> {
	source: Src;
	body: B;
	constructor(source: Src, body: B);
	parts(): unknown[];
	eval(context: ViewContext): PathNode[];
}
export declare class LoopOf implements CollectionSource {
	loopName: string;
	constructor(loopName: string);
	loopIn(context: ViewContext): Looping & {
		of: EachSource;
	};
	collectionIn(context: ViewContext): Collection;
	stepFor(collection: Collection, key: CollectionKey, context: ViewContext): PathStep;
	entriesIn(context: ViewContext, collection: Collection): LoopEntry[];
}
export declare class WithLocals<B = unknown> extends ViewExpression<
	TreeNode[],
	NeedsOf<B>,
	SendsOf<B>
> {
	name: string;
	child: B;
	constructor(name: string, child: B);
	parts(): unknown[];
	eval(context: ViewContext): TreeNode[];
}
