import type { AnyAsk } from "../ask.js";
import {
	type Answered,
	type AnyComponent,
	type AnyComponentSpec,
	type ComponentInstance,
	type ComponentScope,
	type ComponentSections,
	ComponentSpec as CoreComponentSpec,
	type Handlers,
	type MessageFor,
	type NoQueries,
	type Reads,
	type ValuesOf,
} from "../component.js";
import { type Handles, MessageHandler } from "../handler.js";
import type { Path } from "../path.js";
import {
	type AnyInstance,
	type Draft,
	type Instance,
	type InstanceOf,
	type NoMethods,
	type ValuesFor,
} from "../record.js";
import type { Type as CoreType, Fields } from "../schema.js";
import type { HandlerContext } from "../tasks.js";
import { Type, type TypeOptions } from "./schema.js";
import type { Use } from "./uses.js";

// biome-ignore lint/suspicious/noExplicitAny: said by the handler, not here
type Given = any;
// The kinds of handler: each is `component`'s `MessageHandler` with what it may do said. A function
// that keeps to a kind's rule does the same under it as under a `MessageHandler`.
export type ChangeFn<I, A = Given> = (draft: Draft<I>, args: A, context: HandlerContext<I>) => void;
export declare class Change<I = Given, A = Given> extends MessageHandler<I, A, ChangeFn<I, A>> {
	handle<R>(root: R, path: Path, args: A, context: HandlerContext): R;
}
export type ReplaceFn<I, A = Given> = (
	instance: I,
	args: A,
	context: HandlerContext<I>,
	// biome-ignore lint/suspicious/noConfusingVoidType: a function that returns nothing is one
) => AnyInstance | undefined | void;
export declare class Replace<I = Given, A = Given> extends MessageHandler<I, A, ReplaceFn<I, A>> {
	get isReplace(): true;
	handle(root: unknown, path: Path, args: A, context: HandlerContext): unknown;
}
export declare class MakeContext {
	scope: ComponentScope | null;
	constructor(scope: ComponentScope | null);
	make<S extends AnyComponentSpec>(spec: S, values?: ValuesOf<S>): InstanceOf<S>;
	make(name: string, values?: Record<string, unknown>): AnyComponent;
}
export type PureChangeFn<I, A = Given> = (draft: Draft<I>, args: A, context: MakeContext) => void;
export declare class PureChange<I = Given, A = Given> extends MessageHandler<
	I,
	A,
	PureChangeFn<I, A>
> {
	applyTo<C>(component: C, args: A): C;
	handle<R>(root: R, path: Path, args: A, context: HandlerContext | null): R;
}
export declare class ComponentType<S extends AnyComponentSpec> extends Type<InstanceOf<S>> {
	spec: S;
	constructor(spec: S, options?: TypeOptions<InstanceOf<S>>);
	get kind(): "Component";
	kindSaid(): string;
	accepts(value: unknown): boolean;
	ownDefault(scope?: ComponentScope | null): InstanceOf<S>;
}
export declare class AnyComponentType extends Type<AnyComponent> {
	get kind(): "AnyComponent";
	accepts(value: unknown): boolean;
	ownDefault(): AnyComponent;
}
export declare class NamedComponentType extends Type<AnyComponent> {
	name: string;
	constructor(name: string, options?: TypeOptions<AnyComponent>);
	get kind(): "NamedComponent";
	kindSaid(): string;
	accepts(value: unknown): boolean;
	ownDefault(scope?: ComponentScope | null): AnyComponent;
}
export declare class ContractError extends Error {
	component: string | null;
	operation: string | null;
	issues: string[];
	code: string;
	detail: string;
	constructor(
		component: string | null,
		operation: string | null,
		issues: string[],
		detail?: string,
	);
}
// What whoever watches a host is told, each when it has a function for it: what a handler did
// (where the component was, the root before and after, and the ids of the components a pure
// message was applied to while it ran), a delivered message that broke its contract, and one
// that was made expecting another shape than the one its receiver takes (where, its name,
// and the signatures of the two).
export interface HandlerWatcher {
	handled?(path: Path, before: unknown, after: unknown, applied: readonly number[]): void;
	applied?(specName: string, messageName: string): void;
	broken?(error: ContractError, path: Path): void;
	mismatch?(path: Path, messageName: string | null, expected: string, taken: string): void;
}
// Has a watcher told of a host, and gives back what stops it. With no watcher that has a
// `broken`, a delivered message that broke its contract is thrown.
export declare const watch: (host: object, watcher: HandlerWatcher) => () => void;
// Says what a handler did, and gives the root after: what a kind of handler does once it ran.
export declare const tellHandled: <R>(
	host: object | null | undefined,
	path: Path,
	before: unknown,
	after: R,
	applied?: readonly number[],
) => R;
// Names to types, where a type left null isn't said: what a spec's `messages` and `notifies` are.
export type Types = Readonly<Record<string, CoreType | null>>;
export interface ContractOptions<A = Given, I = Given> {
	pre?: ((instance: I, args: A) => boolean) | null;
	post?: ((before: I, after: I, args: A) => boolean) | null;
	why?: string | ((instance: I, args: A) => string) | null;
	emits?: Emits | null;
}
// What a handler may send, by the way it is sent: the names of the messages, and for `ask`
// the asks or their names. A way left out is one it may not send by.
export interface Emits {
	notify?: readonly string[];
	ask?: readonly (string | { name: string })[];
	sendAt?: readonly string[];
	reply?: readonly string[];
}
type Applicable<A> = Handles<A> & {
	applyTo?<C>(component: C, args: A): C;
};
// A handler with its contract: what holds of the component and the args before it runs
// (`pre`, and `why` in words when it doesn't) and of the component before and after (`post`),
// and what it may send (`emits`). It is what it is around: pure around a `PureChange`. The
// type of the args it takes and of what it may notify with are said by the spec it is in
// (`messages`, `notifies`), and it checks them.
export declare class Contract<A = Given, I = Given> implements Handles<A> {
	handler: Applicable<A>;
	args: CoreType<A> | null;
	notifies: Types | null;
	// The asks its spec knows, by name: what it is asked with is checked.
	asks: Readonly<Record<string, AnyAsk>>;
	pre: ((instance: I, args: A) => boolean) | null;
	post: ((before: I, after: I, args: A) => boolean) | null;
	why: ((instance: I, args: A) => string) | null;
	emits: Emits | null;
	messageName: string | null;
	applyTo?: <C>(component: C, args: A) => C;
	constructor(handler: Handles<A>, { pre, post, why, emits }?: ContractOptions<A, I>);
	get isReplace(): boolean;
	saidBy(said: {
		messageName: string;
		args: CoreType<A> | null;
		notifies: Types | null;
		asks: Readonly<Record<string, AnyAsk>>;
	}): Contract<A, I>;
	brokenBefore(instance: I, args: A): string[];
	brokenAfter(before: I, after: I, args: A): string[];
	mayEmit(way: keyof Emits): string[];
	brokenEmits(context: HandlerContext | null, from: number): string[];
	errorFor(instance: I, issues: string[], args: A): ContractError;
	// A message made expecting a shape other than the one this takes: whoever checks the host
	// is told that the two sides don't agree.
	tellMismatch(path: Path, context: HandlerContext | null): void;
	applyChecked<C>(component: C, args: A): C;
	// Delivered, a message that can't be run isn't, and one that broke its `post` changes
	// nothing: whoever watches the host is told (`watch`'s `broken`), and with no one it is thrown.
	handle(root: unknown, path: Path, args: A, context: HandlerContext): unknown;
}
export declare class Query<
	Fn extends (...args: Given[]) => unknown = (...args: Given[]) => unknown,
> {
	read: Fn;
	args: readonly CoreType[];
	returns: CoreType | null;
	constructor(
		read: Fn,
		{
			args,
			returns,
		}?: {
			args?: readonly CoreType[];
			returns?: CoreType | null;
		},
	);
}
// What a spec may say it implements: something that says what a spec lacks to (`extra/interface`'s
// `Interface`).
export interface Implementable {
	problems(spec: AnyComponentSpec): string[];
}
// The queries as they are on an instance, whether each was written as a function or a `Query`.
export type Plain<Q> = {
	[K in keyof Q]: Q[K] extends Query<infer Fn> ? Fn : Q[K];
};
export interface CompleteSections<
	F extends Fields,
	M extends object,
	On = Handlers,
	Q extends object = NoQueries,
> extends Omit<ComponentSections<F, M, On, Plain<Q>>, "queries"> {
	queries?: Q & ThisType<ComponentInstance<F, M & Reads<Plain<Q>>>>;
	invariants?: Record<
		string,
		(
			this: ComponentInstance<F, M & Reads<Plain<Q>>>,
			instance: ComponentInstance<F, M & Reads<Plain<Q>>>,
		) => boolean
	>;
	implements?: readonly Implementable[];
	// The type of the args of each message it takes: exactly those `on` handles, when given.
	messages?: Types | null;
	// The type of the args of each message it may notify its ancestors with.
	notifies?: Types | null;
	// What is said about it for whoever shows it: `title`, `description`, `examples`.
	annotations?: Readonly<Record<string, unknown>>;
	// What it needs from others, by a key (`extra/uses`): a handler reads each as
	// `context.uses.<key>`.
	uses?: Readonly<Record<string, Use>>;
}
// The complete component: `component`'s, which also says what always holds of it
// (`invariants`), what it implements, the types of its queries, and the messages it takes and
// those it notifies with, each with the type of its args.
export declare class ComponentSpec<
	F extends Fields = Fields,
	M extends object = NoMethods,
	On = Handlers,
	Q extends object = NoQueries,
> extends CoreComponentSpec<F, M, On, Plain<Q>> {
	queryTypes: Record<string, Query>;
	invariants: Record<string, (instance: Given) => boolean>;
	implements: readonly Implementable[];
	messages: Types;
	notifies: Types | null;
	annotations: Readonly<Record<string, unknown>>;
	uses: Readonly<Record<string, Use>>;
	asks: Record<string, AnyAsk>;
	constructor(name: string, sections?: CompleteSections<F, M, On, Q>);
	usesIn(context: HandlerContext): Readonly<Record<string, unknown>>;
	// A new instance holds what always holds of it, or isn't made: a `ContractError` says which
	// invariants (`invariant:<name>`). `remake` checks nothing.
	make(
		values?: ValuesFor<F>,
		scope?: ComponentScope | null,
	): Instance<F, M & Reads<Plain<Q>>, this>;
}
export declare const brokenInvariants: (instance: unknown) => string[];
export declare const canSend: (
	component: unknown,
	message: { name: string; args: Record<string, unknown> },
) => boolean;
export declare const canApply: (component: unknown, messageName: string) => boolean;
export declare const apply: <C, N extends MessageFor<C>["name"]>(
	component: C,
	messageName: N,
	args?: Extract<
		MessageFor<C>,
		{
			name: N;
		}
	>["args"],
) => C;
export declare const query: <C, K extends string>(
	component: C,
	queryName: K,
	...args: unknown[]
) => Answered<C, K>;
export declare const applyAt: <R>(
	host: object,
	root: R,
	path: Path,
	messageName: string,
	args?: Record<string, unknown>,
) => R;
