import { Ask } from "../ask.js";
import type { Implementable } from "../extra/component.js";
import {
	type Asking,
	AskUse,
	ComponentUse,
	type MessageMaker,
	MessageUse,
	ProvidedUse,
	Use,
	type UsedComponent,
	type UseOptions,
} from "../extra/uses.js";
import type { Type as CoreType } from "../schema.js";
import type { Shape, ShapeArgs, TypeOfShape } from "./message.js";

// biome-ignore lint/suspicious/noExplicitAny: an ask of any types
type Given = any;
// What an ask says of itself, written short: the shape of its args, and the types of what
// comes of it.
export interface SaidAsk<S extends Shape = Shape, R = Given, E = Given> {
	args?: S;
	success?: CoreType<R> | null;
	error?: CoreType<E> | null;
}
// What a component needs from others, written short. Each says by name what it needs and the
// shape it expects it to have, and takes `{ optional: true }` when it may not be met.
export declare const uses: {
	// A message it sends to someone it may not know.
	message: <N extends string, S extends Shape = null>(
		name: N,
		shape?: S,
		options?: UseOptions,
	) => MessageUse<N, TypeOfShape<S>>;
	// An ask it asks.
	ask: <S extends Shape = null, R = unknown, E = unknown>(
		name: string,
		types?: SaidAsk<S, R, E>,
		options?: UseOptions,
	) => AskUse<Ask<ShapeArgs<S>, R, E>>;
	// A component its scope has under a name.
	component: <const O extends boolean = false>(
		name: string,
		options?: UseOptions<O> & { implements?: (Implementable & { name: string }) | null },
	) => ComponentUse<NoInfer<O>>;
	// A value provided from above.
	provided: <T = unknown, const O extends boolean = false>(
		name: string,
		type?: CoreType<T> | null,
		options?: UseOptions<O>,
	) => ProvidedUse<T, NoInfer<O>>;
};
// How a use may be written in a declaration: a use, an `Ask`, or what `messages` gave for a name.
export type SaidUse = Use | Ask<Given, Given, Given> | MessageMaker;
// A use, from how it was written in a declaration.
export declare const toUse: (said: SaidUse, key: string) => Use;
// What a handler gets for a use, as `context.uses.<key>`.
export type Bound<U> =
	U extends MessageMaker<infer N, infer S>
		? MessageMaker<N, S>
		: U extends MessageUse<infer N, infer S>
			? MessageMaker<N, S>
			: U extends AskUse<Ask<infer A, Given, Given>>
				? Asking<A>
				: U extends Ask<infer A, Given, Given>
					? Asking<A>
					: U extends ComponentUse<infer O>
						? O extends true
							? UsedComponent | null
							: UsedComponent
						: U extends ProvidedUse<infer T, infer O>
							? O extends true
								? T | null
								: T
							: unknown;
export type BoundUses<Us> = { readonly [K in keyof Us]: Bound<Us[K]> };
// The ask of a use: never for a use that asks nothing.
export type AskOf<U> =
	U extends AskUse<infer K> ? K : U extends Ask<Given, Given, Given> ? U : never;
// What comes of an ask: what an answer that came out ok gives, and one that came out in error.
export type SuccessOf<K> = K extends Ask<Given, infer R, Given> ? R : unknown;
export type ErrorOf<K> = K extends Ask<Given, Given, infer E> ? E : unknown;
