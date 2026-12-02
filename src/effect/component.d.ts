// A component, its messages and what it uses, written with Effect's schemas.
import type { Context, Effect, Schema } from "effect";
import type { Ask } from "../ask.js";
import type { Handlers, NoQueries } from "../component.js";
import type { ComponentSpec } from "../extra/component.js";
import type { StructType } from "../extra/schema.js";
import type { AskUse, MessageMaker, MessageUse, ProvidedUse, UseOptions } from "../extra/uses.js";
import type { Message } from "../message.js";
import type {
	Declaration,
	OnFor,
	PlainLoops,
	Declared as WrittenDeclared,
	WrittenSections,
} from "../porcelain/component.js";
import type { uses as writtenUses } from "../porcelain/uses.js";
import type { NoMethods } from "../record.js";
import type { Type as CoreType, Fields } from "../schema.js";
import type { Lower } from "./schema.js";

// biome-ignore lint/suspicious/noExplicitAny: an ask of any types
type Given = any;
// How a shape is written here: a schema, fields written out, each a schema (a struct of them:
// `{}` is one that takes no args), or null for a shape that isn't said.
export type Shape = Schema.Top | Readonly<Record<string, Schema.Top>> | CoreType | null;
// The Tutuca type a shape says.
export type LowerShape<S> = S extends MessageMaker
	? S
	: S extends Schema.Top
		? Lower<S>
		: S extends CoreType
			? S
			: S extends null
				? null
				: S extends Readonly<Record<string, Schema.Top>>
					? StructType<{ -readonly [K in keyof S]: Lower<S[K]> }>
					: never;
export type LowerShapes<Ss> = [Ss] extends [undefined]
	? undefined
	: { [N in keyof Ss]: LowerShape<Ss[N]> };
// The args a shape says.
export type ArgsOf<S> = LowerShape<S> extends CoreType<infer A> ? A : Given;
// The Tutuca type of a shape.
export declare const typeOfShape: <S extends Shape>(shape: S) => LowerShape<S>;
// `porcelain/message`'s, of shapes that are schemas.
export declare const messages: <const Ss extends Record<string, Shape>>(
	shapes: Ss,
) => {
	readonly [N in keyof Ss & string]: MessageMaker<
		N,
		LowerShape<Ss[N]> extends CoreType | null ? LowerShape<Ss[N]> : null
	>;
};
export declare function message<N extends string, S extends Schema.Top>(
	name: N,
	shape: S,
	args?: S["Type"],
): Message<N, S["Type"] & Record<string, unknown>>;
export declare function message<
	N extends string,
	A extends Record<string, unknown> = Record<never, never>,
>(name: N, args?: A): Message<N, A>;
// What says, in a type, which ask a service answers: its name.
export interface AskService<N extends string> {
	readonly "~tutuca/ask": N;
}
// Who answers an ask: a function of its args that gives an `Effect` of what comes of it.
export type Answering<A, R, E, Rq = never> = (args: A) => Effect.Effect<R, E, Rq>;
// An ask, of schemas: `porcelain/message`'s, which is also something an Effect `Layer`
// provides. `service` is the key of who answers it.
export type ServedAsk<N extends string = string, A = Given, R = Given, E = Given> = Ask<A, R, E> & {
	readonly service: Context.Service<AskService<N>, Answering<A, R, E>>;
};
// What may be said where a type is: a schema, a Tutuca type, or null for one that isn't said.
export type SaidType = Schema.Top | CoreType | null;
// What an ask says of itself here, and the ask of a name that says it.
export interface SaidAsk<S extends Shape, R extends SaidType, E extends SaidType> {
	args?: S;
	success?: R;
	error?: E;
}
export type AskOfSaid<N extends string, S, R, E> = ServedAsk<
	N,
	[S] extends [null] ? void : ArgsOf<S>,
	ValueOf<R>,
	ValueOf<E>
>;
export declare const ask: <
	const N extends string,
	S extends Shape = null,
	R extends SaidType = null,
	E extends SaidType = null,
>(
	name: N,
	types?: SaidAsk<S, R, E>,
) => AskOfSaid<N, S, R, E>;
// What a type or a schema holds: unknown, of one that isn't said.
export type ValueOf<S> = [S] extends [null]
	? unknown
	: Lower<S> extends CoreType<infer V>
		? V
		: unknown;
// `porcelain/uses`'s, of shapes and types that are schemas.
export declare const uses: {
	message: <N extends string, S extends Shape = null>(
		name: N,
		shape?: S,
		options?: UseOptions,
	) => MessageUse<N, LowerShape<S> extends CoreType | null ? LowerShape<S> : null>;
	ask: <
		const N extends string,
		S extends Shape = null,
		R extends SaidType = null,
		E extends SaidType = null,
	>(
		name: N,
		types?: SaidAsk<S, R, E>,
		options?: UseOptions,
	) => AskUse<AskOfSaid<N, S, R, E>>;
	component: (typeof writtenUses)["component"];
	provided: <S extends SaidType = null, const O extends boolean = false>(
		name: string,
		type?: S,
		options?: UseOptions<O>,
	) => ProvidedUse<ValueOf<S>, NoInfer<O>>;
};
// The types of a query, as a declaration says them here: the schema of what it gives, or
// `{ args, returns }`.
export type SaidQuery =
	| Schema.Top
	| CoreType
	| { args?: readonly (Schema.Top | CoreType)[]; returns?: Schema.Top | CoreType | null };
export type LowerQuery<Q> = Q extends Schema.Top | CoreType
	? Lower<Q>
	: Q extends { args?: infer As; returns?: infer R }
		? { args: As; returns: R extends Schema.Top | CoreType ? Lower<R> : null }
		: never;
export type LowerQueries<Qs> = [Qs] extends [undefined]
	? undefined
	: { [K in keyof Qs]: LowerQuery<Qs[K]> };
// The types of locals, said as schemas, and as the Tutuca types they are of.
export type SaidLocals = Readonly<Record<string, Schema.Top | CoreType>>;
export type LowerLocals<Fs> = { -readonly [K in keyof Fs]: Lower<Fs[K]> };
// A loop as a declaration says it here, and as `porcelain/component` takes it.
export type SaidLoop<K extends string = string> = K | { of: K; locals?: SaidLocals };
export type LowerLoops<Ls> = [Ls] extends [undefined]
	? undefined
	: {
			[K in keyof Ls]: Ls[K] extends { of: infer O; locals: infer Lc }
				? { of: O; locals: LowerLocals<Lc> }
				: Ls[K];
		};
export type LowerAllLocals<Lc> = [Lc] extends [undefined]
	? undefined
	: { [K in keyof Lc]: LowerLocals<Lc[K]> };
// The fields of a model, as the Tutuca types they are of.
export type LowerFields<Fs> = { [K in keyof Fs]: Lower<Fs[K]> } extends infer F extends Fields
	? F
	: never;
// What a declaration takes here: `porcelain/component`'s, with its model, messages,
// notifications, queries, loops and locals said as schemas.
export interface Declared<Fs extends Schema.Struct.Fields, Ms, Ns, Us, Qs, Ls, Lc>
	extends Pick<
		WrittenDeclared<LowerFields<Fs>, undefined, undefined, Us>,
		"name" | "uses" | "implements" | "provides" | "meta" | "annotations"
	> {
	// What it holds: a struct whose fields are all there, each of plain data or a component.
	model?: Schema.Struct<Fs>;
	messages?: Ms & Record<string, Shape | MessageMaker>;
	notifies?: Ns & Record<string, Shape | MessageMaker>;
	queries?: Qs & Record<string, SaidQuery>;
	// What each loop goes over, and the types of the locals it has under each name.
	loops?: Ls & Record<string, SaidLoop<keyof Fs & string>>;
	locals?: Lc & Record<string, SaidLocals>;
}
// The services of the asks a declaration uses: what a `Layer` has to provide for it.
export type ServicesOf<Us> = {
	[K in keyof Us]: Us[K] extends ServedAsk<infer N>
		? AskService<N>
		: Us[K] extends AskUse<ServedAsk<infer N>>
			? AskService<N>
			: never;
}[keyof Us];
// What a spec keeps, as a type, of the services it needs.
export interface Requiring<R> {
	// Nothing at run time: what keeps R part of the type.
	readonly requires?: R;
}
// A declaration made here: `porcelain/component`'s, whose spec also says, as a type, the
// services it needs.
export interface ServedDeclaration<F extends Fields, Ms, Ns, Us, Qs, Ls, Lc>
	extends Declaration<F, Ms, Ns, Us, Qs, Ls, Lc> {
	make<M extends object = NoMethods, On = Handlers, Q extends object = NoQueries>(
		written?: WrittenSections<F, Ms, Us, Qs, Ls, Lc, M, On, Q>,
	): ComponentSpec<F, M, OnFor<Ms, On>, Q> & Requiring<ServicesOf<Us>>;
	make<M extends object = NoMethods, On = Handlers, Q extends object = NoQueries>(
		written?: PlainLoops<F, Ms, Us, Qs, Ls, Lc, M, On, Q>,
	): ComponentSpec<F, M, OnFor<Ms, On>, Q> & Requiring<ServicesOf<Us>>;
}
// A component, written with Effect's schemas: `porcelain/component`'s declaration, of the
// types its `model`, `messages`, `notifies`, `queries`, and its loops' and locals' are of. Its
// `make` is the same.
export declare const component: <
	Fs extends Schema.Struct.Fields = Record<never, never>,
	const Ms = undefined,
	const Ns = undefined,
	Us = Record<never, never>,
	const Qs = undefined,
	const Ls = undefined,
	Lc = undefined,
>(
	said: Declared<Fs, Ms, Ns, Us, Qs, Ls, Lc>,
) => ServedDeclaration<
	LowerFields<Fs>,
	LowerShapes<Ms>,
	LowerShapes<Ns>,
	Us,
	LowerQueries<Qs>,
	LowerLoops<Ls>,
	LowerAllLocals<Lc>
>;
