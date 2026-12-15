import {
	Capture,
	DropAmong,
	DropHalf,
	DropIndex,
	EventProperty,
	SvgPoint,
} from "../extra/event-args.js";
import { DroppedFiles, TargetFiles } from "../extra/files.js";
import type { MessageMaker, MessageUse, ProvidedUse, Use } from "../extra/uses.js";
import { type Args, EventArg, type ReactionOptions } from "../message.js";
import type { AbstractPath } from "../path.js";
import { Provided } from "../provide.js";
import type { AnyInstance } from "../record.js";
import type { Type as CoreType, Fields, FieldValues, ValueOf } from "../schema.js";
import { PushView, Render, RenderEach, RenderItem, type RenderSource } from "../target.js";
import { Among } from "../util/walk.js";
import {
	Call,
	Each,
	type EachSource,
	Field,
	If,
	Local,
	LoopOf,
	On,
	Property,
	Send,
	type Sendable,
	type ViewExpression,
	WithLocals,
} from "../view.js";
import { type Dialect, type mathml, type OpenTags, type svg, type Tags } from "./tags.js";
// What a view reads.
export declare const field: <K extends string>(name: K) => Field<K>;
export declare const local: (name: string) => Local;
export declare const property: <Src>(source: Src, name: string) => Property<Src>;
export declare const call: <K extends string, As extends readonly unknown[]>(
	name: K,
	...args: As
) => Call<K, As>;
// From the nearest component above that provides it; `fallback`, when given, where none does.
export declare const provided: (...nameAndFallback: [name: string, fallback?: unknown]) => Provided;
// What an expression may give, said beside it: `among(field("itemClass"), ["", "done"])`.
export declare const among: <Src, const V>(source: Src, values: readonly V[]) => Among<Src, V>;
// What a view is made of.
export declare const $if: <Te, Tr, Ot = null>(
	test: Te,
	whenTrue: Tr,
	otherwise?: Ot,
) => If<Te, Tr, Ot>;
export declare const each: <Src extends EachSource, B>(source: Src, body: B) => Each<Src, B>;
export declare const loopOf: (loopName: string) => LoopOf;
export declare const withLocals: <B>(name: string, child: B) => WithLocals<B>;
// What a component is shown with.
export declare const render: <Src extends RenderSource>(
	source: Src,
	viewName?: string | null,
) => Render<Src>;
export declare const renderEach: <Src extends EachSource>(
	source: Src,
	viewName?: string | null,
) => RenderEach<Src>;
export declare const renderItem: (viewName?: string | null) => RenderItem;
export declare const pushView: <V extends string | ViewExpression, B>(
	viewName: V,
	child: B,
) => PushView<V, B>;
// What an element reacts with.
export declare const send: <N extends string, A extends Args = Record<never, never>>(
	name: N,
	args?: A,
) => Send<N, A>;
export declare const on: <Sd extends Sendable>(sent: Sd, options?: ReactionOptions) => On<Sd>;
export declare const capture: <Sd extends Sendable>(sent: Sd) => Capture<Sd>;
// What a message's arguments read of the event.
export declare const eventArg: <K extends string>(name: K) => EventArg<K>;
export declare const eventValue: () => EventArg<"value">;
export declare const eventChecked: () => EventArg<"checked">;
export declare const eventKey: () => EventArg<"key">;
export declare const eventDrag: () => EventArg<"drag">;
export declare const eventProperty: <K extends string>(name: K) => EventProperty<K>;
export declare const dropHalf: (axis?: "x" | "y") => DropHalf;
export declare const dropIndex: (selector: string, axis?: "x" | "y") => DropIndex;
export declare const dropAmong: (dragtype: string, axis?: "x" | "y") => DropAmong;
export declare const svgPoint: () => SvgPoint;
export declare const targetFiles: () => TargetFiles;
export declare const droppedFiles: () => DroppedFiles;

// A view written as a function of what it reads: `(h, m) => h.p(m.count)`.

// What reads a value in a view: an expression that gives it.
export type Reads<V> = ViewExpression<V>;
// What reads a struct: what reads each of its fields, and the whole under `$`.
export type ReadsStruct<V> = { readonly [K in keyof V]: Reads<V[K]> } & { readonly $: Reads<V> };
// What a loop's body gets for an item: its fields when it is a struct, itself when it is a
// component or a plain value.
export type ReadsItem<V> = V extends AnyInstance
	? Reads<V>
	: V extends readonly unknown[]
		? Reads<V>
		: V extends object
			? ReadsStruct<V>
			: Reads<V>;
// What reads a collection of the component: the expression, with `each`, and `renderEach` for
// one of components.
export interface ReadsCollection<V, T, K> extends ViewExpression<V> {
	each<B>(body: (item: ReadsItem<T>, key: Reads<K>) => B): Each<string, B>;
	renderEach(viewName?: string | null): RenderEach<string>;
}
// What reads a component the component holds: the expression, with `render`.
export interface ReadsComponent<V> extends ViewExpression<V> {
	render(viewName?: string | null): Render<AbstractPath>;
}
// What reads a field, by its type. What a struct holds is read as a property of it: a
// collection or a component in one has no `each` and no `render`.
export type ReadsField<Ty> = Ty extends { readonly kind: "Array"; of: CoreType<infer T> }
	? ReadsCollection<T[], T, number>
	: Ty extends { readonly kind: "Record"; of: CoreType<infer T> }
		? ReadsCollection<Record<string, T>, T, string>
		: Ty extends { readonly kind: "Struct"; fields: infer F extends Fields }
			? ReadsStruct<FieldValues<F>>
			: Ty extends CoreType<infer V>
				? [V] extends [AnyInstance]
					? ReadsComponent<V>
					: Reads<V>
				: Reads<unknown>;
// What reads a query, by its types as a declaration says them: one that takes nothing is
// read as a field is, and one that takes something is a function of its args.
export type ReadsQuery<Q> =
	Q extends CoreType<infer V>
		? Reads<V>
		: Q extends { args: readonly [unknown, ...unknown[]]; returns?: infer R }
			? (...args: unknown[]) => Reads<R extends CoreType<infer V> ? V : unknown>
			: Q extends { returns: CoreType<infer V> }
				? Reads<V>
				: Reads<unknown>;
// `m`: what stands for a component in a view: a key for each field of the model and for each
// query the declaration says.
export type Model<F extends Fields, Qs = undefined> = {
	readonly [K in keyof F]: ReadsField<F[K]>;
} & ([Qs] extends [undefined] ? unknown : { readonly [K in keyof Qs]: ReadsQuery<Qs[K]> });
// What `h.uses` has: a message the declaration uses, to make or send, and a value it is
// provided, to read.
export type UsedInView<Us> = {
	readonly [K in keyof Us as Us[K] extends MessageUse | MessageMaker
		? K
		: Us[K] extends ProvidedUse
			? K
			: never]: Us[K] extends MessageMaker<infer N, infer S>
		? MessageMaker<N, S>
		: Us[K] extends MessageUse<infer N, infer S>
			? MessageMaker<N, S>
			: Us[K] extends ProvidedUse<infer T, infer O>
				? Reads<O extends true ? T | null : T>
				: never;
};
// What a declaration says a loop is of: the name of a field, or `{ of, locals }`.
export type LoopField<L> = L extends string ? L : L extends { of: infer O } ? O : never;
export type LoopLocals<L> = L extends { locals: infer Lc extends Fields }
	? Lc
	: Record<never, never>;
// What a collection holds, and what an item of it is known by.
export type ItemValue<Ty> = Ty extends { readonly kind: "Array" | "Record"; of: CoreType<infer T> }
	? T
	: unknown;
export type KeyValue<Ty> = Ty extends { readonly kind: "Array" }
	? number
	: Ty extends { readonly kind: "Record" }
		? string
		: number | string;
// What an item of what a loop is of holds and is known by, of a model's fields and of the loop
// as its declaration says it.
export type LoopItem<F, L> = ItemValue<F[LoopField<L> & keyof F]>;
export type LoopKey<F, L> = KeyValue<F[LoopField<L> & keyof F]>;
// What reads the locals of a name: each of the type the declaration says.
export type ReadsLocals<Fs> = { readonly [K in keyof Fs]: Reads<ValueOf<Fs[K]>> };
// `h.loop`: a loop by name. Its body gets what reads an item of what the loop is of, its key,
// and the locals its `enrich` gives. Of a declaration that says no loops, any name, untyped.
export type LoopsMaking<F, Ls> = [Ls] extends [undefined]
	? Readonly<
			Record<
				string,
				{
					each<B>(
						body: (item: Local, key: Local, locals: Record<string, Local>) => B,
					): Each<LoopOf, B>;
				}
			>
		>
	: {
			readonly [K in keyof Ls]: {
				each<B>(
					body: (
						item: ReadsItem<LoopItem<F, Ls[K]>>,
						key: Reads<LoopKey<F, Ls[K]>>,
						locals: ReadsLocals<LoopLocals<Ls[K]>>,
					) => B,
				): Each<LoopOf, B>;
			};
		};
// `h.locals`: the child with the locals of a name: the child itself, or a function of what
// reads them.
export type LocalsMaking<Lc> = [Lc] extends [undefined]
	? Readonly<
			Record<string, <B>(child: B | ((locals: Record<string, Local>) => B)) => WithLocals<B>>
		>
	: {
			readonly [K in keyof Lc]: {
				<B>(child: (locals: ReadsLocals<Lc[K]>) => B): WithLocals<B>;
				<B extends object | string | number | null>(child: B): WithLocals<B>;
			};
		};
// What `h` has besides the tags of its dialect.
export interface Making<Us = Record<never, never>, F = Fields, Ls = undefined, Lc = undefined> {
	if: typeof $if;
	// What a message's args read of the event.
	event: {
		readonly value: EventArg<"value">;
		readonly checked: EventArg<"checked">;
		readonly key: EventArg<"key">;
		readonly drag: EventArg<"drag">;
		property(name: string): EventProperty;
	};
	// Over a loop the component has: `h.loop.visible.each((item, key, locals) => body)`.
	loop: LoopsMaking<F, Ls>;
	// The child with the locals the component has under a name.
	locals: LocalsMaking<Lc>;
	local: typeof local;
	uses: UsedInView<Us>;
	svg: (typeof svg)["tags"];
	mathml: (typeof mathml)["tags"];
	render: typeof render;
	pushView: typeof pushView;
	renderItem: typeof renderItem;
	among: typeof among;
}
// `h`: what a view is made with: the tags of a dialect, and what else a view is made of.
export type Maker<
	Us = Record<never, never>,
	T extends Tags = HtmlTags,
	F = Fields,
	Ls = undefined,
	Lc = undefined,
> = Making<Us, F, Ls, Lc> & Omit<Dialect<T>["tags"], keyof Making>;
export type HtmlTags = OpenTags<HTMLElementTagNameMap>;
// A view as it may be written: a function of `h` and `m`, or the view itself.
export type SaidView<
	F extends Fields,
	Qs,
	Us,
	T extends Tags = HtmlTags,
	Ls = undefined,
	Lc = undefined,
> = ((h: Maker<Us, T, F, Ls, Lc>, m: Model<F, Qs>) => unknown) | object;
// The type of what an expression gives, for those `m` and `h` gave: null for any other.
export declare const typeOfExpression: (expression: object) => CoreType | null;
// What a declaration is to a view: its model, the types of its queries, what it uses.
export interface Viewed {
	name: string;
	model: { fields: Fields };
	queryTypes?: Record<string, { args: readonly unknown[]; returns: CoreType | null }> | null;
	uses?: Record<string, Use>;
	loops?: Record<string, { of: string; locals: Fields }> | null;
	locals?: Record<string, Fields> | null;
}
// What a view knows of each loop: what it is of, and the types of what it gives besides.
export type KnownLoops = Record<string, { of: string | null; locals: Fields | null }>;
export declare const modelOf: (declaration: Viewed) => Record<string, unknown>;
export declare const makerOf: (declaration: Viewed, dialect?: Dialect, loops?: KnownLoops) => Maker;
// A view, from how it was written: a function is called with `h` and `m`, and what it gives
// is the view; anything else is the view itself.
export declare const viewOf: (
	said: unknown,
	declaration: Viewed,
	dialect?: Dialect,
	loops?: KnownLoops,
) => unknown;
