import { AnswerHandler, type HandlersByOutcome } from "../ask.js";
import { type ComponentInstance, type Handlers, type Meta, type NoQueries } from "../component.js";
import {
	type CompleteSections,
	ComponentSpec,
	type ContractOptions,
	type Implementable,
	type PureChangeFn,
} from "../extra/component.js";
import { Interface, type QueryTypes } from "../extra/interface.js";
import type { Annotations, StructType } from "../extra/schema.js";
import type { Use } from "../extra/uses.js";
import { type Handles } from "../handler.js";
import { Loop, type LoopHooks } from "../loop.js";
import { type AbstractPath, type AbstractPathFor, type AbstractStep } from "../path.js";
import type { AnyInstance, Draft, NoMethods } from "../record.js";
import type { Type as CoreType, Fields } from "../schema.js";
import type { HandlerContext } from "../tasks.js";
import type { ShapeArgs, shapesOf } from "./message.js";
import type { Dialect } from "./tags.js";
import type { AskOf, BoundUses, ErrorOf, SaidUse, SuccessOf } from "./uses.js";
import type { HtmlTags, LoopItem, LoopKey, SaidView } from "./view.js";

// biome-ignore lint/suspicious/noExplicitAny: said by the handler, not here
type Given = any;
// What a handler gets as its context here: its component's, with what the declaration says it
// uses, each as a handler uses it.
export type Context<I, U> = Omit<HandlerContext<I>, "uses"> & { readonly uses: U };
// The functions of the kinds of handler, as they are written here.
export type UsingChangeFn<I, A, U> = (draft: Draft<I>, args: A, context: Context<I, U>) => void;
export type UsingReplaceFn<I, A, U> = (
	instance: I,
	args: A,
	context: Context<I, U>,
	// biome-ignore lint/suspicious/noConfusingVoidType: a function that returns nothing is one
) => AnyInstance | undefined | void;
// A handler written with what it may do and its contract beside its function. The type of its
// args isn't said here: the declaration says it (`messages`).
// Its function is the one of the kind it says: a `PureChange`'s when it says `pure`, a
// `Replace`'s when it says `replace`, a `Change`'s when it says neither.
export interface ChangeEntry<I = Given, A = Given, U = Given> extends ContractOptions<A, I> {
	run: UsingChangeFn<I, A, U>;
	pure?: false;
	replace?: false;
}
export interface PureEntry<I = Given, A = Given> extends ContractOptions<A, I> {
	run: PureChangeFn<I, A>;
	pure: true;
	replace?: false;
}
export interface ReplaceEntry<I = Given, A = Given, U = Given> extends ContractOptions<A, I> {
	run: UsingReplaceFn<I, A, U>;
	replace: true;
	pure?: false;
}
export type HandlerEntry<I = Given, A = Given, U = Given> =
	| ChangeEntry<I, A, U>
	| PureEntry<I, A>
	| ReplaceEntry<I, A, U>;
// What isn't an entry says nothing of its kind. Said, so that an entry that says neither `pure`
// nor `replace` is told to be a `Change`'s, and its function's parameters are read from it.
type NoKind = { pure?: undefined; replace?: undefined };
// How a handler may be written here: a function (a `Change`), an entry, or a handler.
export type Written<I = Given, A = Given, U = Given> =
	| (UsingChangeFn<I, A, U> & NoKind)
	| HandlerEntry<I, A, U>
	| (Handles<A> & NoKind);
// The answers by the ask's name: what to do with each way it came out.
export type AnswersByName<I = Given> = Record<
	string,
	{
		[O in keyof HandlersByOutcome<I, Given>]?: HandlersByOutcome<I, Given>[O] | HandlerEntry<I>;
	}
>;
// What to do with each way an ask came out: what an answer that came out ok gives, and one
// that came out in error, are what the ask says.
export interface OutcomeHandlers<I, K, U> {
	ok?: Written<I, SuccessOf<K>, U>;
	error?: Written<I, ErrorOf<K>, U>;
	timeout?: Written<I, number, U>;
	unhandled?: Written<I, string, U>;
}
// The keys of the uses that are asks.
export type AskKeys<Us> = {
	[K in keyof Us]: [AskOf<Us[K]>] extends [never] ? never : K;
}[keyof Us];
// The answers: a list of `AnswerHandler`s, or by the key of each ask the declaration uses; of
// one that uses no ask, by the ask's name.
export type AnswersFor<Us, I, U> =
	| AnswerHandler<I>[]
	| ([AskKeys<Us>] extends [never]
			? AnswersByName<I>
			: { [K in AskKeys<Us>]?: OutcomeHandlers<I, AskOf<Us[K]>, U> });
// Where what is provided is: an `AbstractPath`, a field's name, or a list of steps and names.
export type Where = string | readonly (string | AbstractStep)[];
// One view is the main one; several are by name.
export type Views = Record<string, unknown>;
// The messages a declaration says: shapes by name, as `messages` takes or gives them.
export type SaidMessages = Parameters<typeof shapesOf>[0];
// The types of a query, as a declaration says them: the type of what it gives, or
// `{ args, returns }`.
export type SaidQuery = CoreType | QueryTypes;
// How a declaration says a loop: the field it goes over, alone or with the types of what its
// `enrich` gives a body besides the item.
export type SaidLoop<K extends string = string> = K | { of: K; locals?: Fields };
// The hooks of the loops a declaration says, each of the items of what it is of; of one that
// says none, `Loop`s as they are written.
export type LoopsFor<F extends Fields, M extends object, Ls> = [Ls] extends [undefined]
	? Record<string, Loop<ComponentInstance<F, M>>>
	: {
			[K in keyof Ls]?: Omit<
				LoopHooks<ComponentInstance<F, M>, LoopItem<F, Ls[K]>, LoopKey<F, Ls[K]>, Given>,
				"of"
			>;
		};
// What a declaration takes: what a component is, said apart from how it does it.
export interface Declared<
	F extends Fields,
	Ms,
	Ns,
	Us = Record<never, never>,
	Qs = undefined,
	Ls = undefined,
	Lc = undefined,
> {
	name: string;
	// What it holds: a struct, with a field for each thing.
	model?: StructType<F>;
	// The messages it takes, each with the shape of its args. Given, they are exactly those
	// `make` is given handlers for; left out, nothing is said of them.
	messages?: Ms & SaidMessages;
	// The messages it may notify its ancestors with, each with the shape of its args.
	notifies?: Ns & SaidMessages;
	// The types of its queries. Given, they are exactly those `make` is given functions for.
	queries?: Qs & Record<string, SaidQuery>;
	implements?: readonly Implementable[];
	// Each abstract path leads somewhere in the component: its steps name fields its model has.
	provides?: Record<string, AbstractPathFor<NoInfer<ComponentInstance<F>>> | Where>;
	// What each loop goes over: the name of an array or a record of the model, or
	// `{ of, locals }` with the types of what its `enrich` gives a body besides. Given, `make`
	// is given only the hooks of those.
	loops?: Ls & Record<string, SaidLoop<keyof F & string>>;
	// The types of the locals it has under each name. Given, they are exactly those written.
	locals?: Lc & Record<string, Fields>;
	// What it needs from others, by a key: a use (`porcelain/uses`), an `Ask`, or a message
	// `messages` gave. A handler reads each as `context.uses.<key>`.
	uses?: Us & Record<string, SaidUse>;
	meta?: Meta;
	// What is said about it for whoever shows it: `title`, `description`, `examples`.
	annotations?: Annotations;
}
type Made<F extends Fields, M extends object> = NoInfer<ComponentInstance<F, M>>;
// The handlers of the messages a declaration says, each taking the args its shape says: every
// one of them, and no other. Of one that says none, any.
export type HandlersFor<Ms, I, On, U = Given> = [Ms] extends [undefined]
	? On & Record<string, Written<I, Given, U>>
	: { [N in keyof Ms]: Written<I, ShapeArgs<Ms[N]>, U> };
// What a spec keeps of its handlers, as a type: of the messages a declaration says, what
// handles the args each says.
export type OnFor<Ms, On> = [Ms] extends [undefined]
	? On
	: { [N in keyof Ms]: Handles<ShapeArgs<Ms[N]>> };
// How a component is written: `extra/component`'s sections that aren't the declaration's, with
// handlers and answers as they may be written here, and the views beside them.
export interface WrittenSections<
	F extends Fields,
	Ms,
	Us,
	Qs,
	Ls,
	Lc,
	M extends object,
	On = Handlers,
	Q extends object = NoQueries,
> extends Omit<
		CompleteSections<F, M, On, Q>,
		| "fields"
		| "meta"
		| "annotations"
		| "implements"
		| "messages"
		| "notifies"
		| "provides"
		| "on"
		| "answers"
		| "loops"
	> {
	on?: HandlersFor<Ms, Made<F, M>, On, BoundUses<Us>>;
	answers?: AnswersFor<Us, Made<F, M>, BoundUses<Us>>;
	// A `Loop`, or what one is made from. Said as two records and not one of either: a
	// `new Loop(...)` reads its component from the first.
	loops?: LoopsFor<F, M, Ls>;
	// Its views: each a function of `h` and `m` (`porcelain/view`), or the view itself. `view`
	// is the main one and `views` the others by name, for a target named "dom"; `renders` holds
	// those for other targets, by the target's name.
	view?: SaidView<F, Qs, Us, HtmlTags, Ls, Lc>;
	views?: Record<string, SaidView<F, Qs, Us, HtmlTags, Ls, Lc>>;
	renders?: Record<
		string,
		SaidView<F, Qs, Us, Given, Ls, Lc> | Record<string, SaidView<F, Qs, Us, Given, Ls, Lc>>
	>;
}
export type PlainLoops<
	F extends Fields,
	Ms,
	Us,
	Qs,
	Ls,
	Lc,
	M extends object,
	On = Handlers,
	Q extends object = NoQueries,
> = Omit<WrittenSections<F, Ms, Us, Qs, Ls, Lc, M, On, Q>, "loops"> & {
	loops?: Record<string, LoopHooks<ComponentInstance<F, M>, Given, Given, Given>>;
};
// What a component is, said apart from how it does it. It is an `Interface`: what another
// component may say it implements.
export declare class Declaration<
	F extends Fields = Record<never, never>,
	Ms = undefined,
	Ns = undefined,
	Us = Record<never, never>,
	Qs = undefined,
	Ls = undefined,
	Lc = undefined,
> extends Interface {
	model: StructType<F>;
	// The shapes of the messages it takes and of those it notifies with, as it said them: null
	// for what it didn't say.
	says: {
		messages: Record<string, CoreType | null> | null;
		notifies: Record<string, CoreType | null> | null;
	};
	queryTypes: Record<string, QueryTypes> | null;
	implements: readonly Implementable[];
	provides: Record<string, AbstractPath | Where>;
	meta: Meta;
	annotations: Annotations;
	uses: Record<string, Use>;
	// The loops it says, each `{ of, locals }`, and the types of its locals: null for what it
	// doesn't say.
	loops: Record<string, { of: string; locals: Fields }> | null;
	locals: Record<string, Fields> | null;
	constructor(said: Declared<F, Ms, Ns, Us, Qs, Ls, Lc>);
	// The component: `extra/component`'s complete `ComponentSpec`, of what this says and of how
	// it is written.
	make<M extends object = NoMethods, On = Handlers, Q extends object = NoQueries>(
		written?: WrittenSections<F, Ms, Us, Qs, Ls, Lc, M, On, Q>,
	): ComponentSpec<F, M, OnFor<Ms, On>, Q>;
	// With its loops written as what a `Loop` is made from. Said apart: a `new Loop(...)` reads
	// its component from where it is written, and wouldn't from a type that is one or the other.
	make<M extends object = NoMethods, On = Handlers, Q extends object = NoQueries>(
		written?: PlainLoops<F, Ms, Us, Qs, Ls, Lc, M, On, Q>,
	): ComponentSpec<F, M, OnFor<Ms, On>, Q>;
}
// A component, written short, in two steps: what it is, then how it does it.
// `component({ name, model, messages, ... }).make({ on, view, ... })`.
export declare const component: <
	F extends Fields = Record<never, never>,
	const Ms = undefined,
	const Ns = undefined,
	Us = Record<never, never>,
	const Qs = undefined,
	const Ls = undefined,
	Lc = undefined,
>(
	said: Declared<F, Ms, Ns, Us, Qs, Ls, Lc>,
) => Declaration<F, Ms, Ns, Us, Qs, Ls, Lc>;
// The declaration a spec was made from; null for one that wasn't made from one.
export declare const declarationOf: (
	spec: object,
) => Declaration<Given, Given, Given, Given, Given, Given, Given> | null;
// The views a spec was written with for targets of a name, made in a dialect (HTML's when it
// says none); null when it has none.
export declare const viewsOf: (spec: object, targetName: string, dialect?: Dialect) => Views | null;
// What `defineViews` asks of a target: its name, the namespace of its elements (HTML's when
// null or left out: its views are written in the dialect of it), and to be given a spec's views.
export interface Defining {
	name: string;
	ns?: string | null;
	define(spec: Given, views: Given): unknown;
}
// Gives a target the views each spec was written with for targets of its name. A spec with
// none for it is left out: the target says so if it is asked to show one.
export declare const defineViews: <T extends Defining>(
	target: T,
	...specs: readonly (object | readonly object[])[]
) => T;
