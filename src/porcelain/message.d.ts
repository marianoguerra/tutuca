import { Ask } from "../ask.js";
import type { StructType } from "../extra/schema.js";
import type { AsArgs, MessageMaker } from "../extra/uses.js";
import { type Args, Message } from "../message.js";
import type { Type as CoreType, Fields, FieldValues } from "../schema.js";

// biome-ignore lint/suspicious/noExplicitAny: the args of a shape that isn't said
type Given = any;
// How the shape of a message's args is written: a type, fields written out (a struct of them:
// `{}` is one that takes no args), or null for a shape that isn't said.
export type Shape = CoreType | Fields | null;
// The type a shape says.
export type TypeOfShape<S> = S extends CoreType ? S : S extends Fields ? StructType<S> : null;
// The args a shape says: any, of one that isn't said. It reads the shape of what `messages`
// gave too.
export type ShapeArgs<S> = S extends { readonly shape: infer T }
	? ShapeArgs<T>
	: S extends CoreType<infer T>
		? T
		: S extends Fields
			? FieldValues<S>
			: Given;
// The type a shape says: a type is itself, fields written out are a struct of them, and null
// is a shape that isn't said.
export declare const shapeOf: <S extends Shape>(shape: S) => TypeOfShape<S>;
// A message, of no shape (`message("removed", { id })`) or of one its args are checked against.
export declare function message<N extends string, S extends CoreType>(
	name: N,
	shape: S,
	args?: ShapeArgs<S>,
): Message<N, AsArgs<ShapeArgs<S>>>;
export declare function message<N extends string, A extends Args = Record<never, never>>(
	name: N,
	args?: A,
): Message<N, A>;
export declare function message<N extends string, S extends Fields>(
	name: N,
	shape: S,
	args: ShapeArgs<S>,
): Message<N, AsArgs<ShapeArgs<S>>>;
// The messages of one side, by name, each with its shape: a function for each, which makes it.
export declare const messages: <const Ss extends Record<string, Shape>>(
	shapes: Ss,
) => { readonly [N in keyof Ss & string]: MessageMaker<N, TypeOfShape<Ss[N]>> };
// The shapes, by name, of what `messages` gave, or of shapes written as it takes them.
export declare const shapesOf: (
	said: Record<string, Shape | { readonly shape: CoreType | null }>,
) => Record<string, CoreType | null>;
// An ask, which may say the shape of what it is asked with and the types of what comes of it.
export declare function ask<S extends Shape, R = unknown, E = unknown>(
	name: string,
	types: { args?: S; success?: CoreType<R> | null; error?: CoreType<E> | null },
): Ask<ShapeArgs<S>, R, E>;
export declare function ask<A = void, R = unknown, E = unknown>(name: string): Ask<A, R, E>;
