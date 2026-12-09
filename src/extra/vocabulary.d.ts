import type { ComponentScope } from "../component.js";
import { Type } from "./schema.js";

// biome-ignore lint/suspicious/noExplicitAny: any class may be of a vocabulary
type AnyClass = abstract new (...args: any[]) => unknown;
// The type of a field that holds something of a class of the vocabulary.
export declare class IsAType extends Type {
	base: AnyClass;
	constructor(base: AnyClass, options?: ConstructorParameters<typeof Type>[0]);
	get kind(): string;
	kindSaid(): string;
	accepts(value: unknown): boolean;
}
export declare const DATA: Type;
export declare const isA: (base: AnyClass) => IsAType;
export declare const listOf: (type: Type) => Type;
export declare const orNull: (type: Type) => Type;
export interface KindOptions {
	name?: string;
	// How one is made from its fields, when `new` has to be called.
	make?: ((values: Record<string, unknown>) => unknown) | null;
	// What extends the class and has no kind of its own is written as it.
	inherited?: boolean;
}
// A class of the vocabulary: its name and the type of each of its fields.
export declare class Kind {
	name: string;
	cls: AnyClass;
	fields: Record<string, Type>;
	inherited: boolean;
	make: (values: Record<string, unknown>) => unknown;
	constructor(cls: AnyClass, fields: Record<string, Type>, options?: KindOptions);
}
export declare const sameData: (a: unknown, b: unknown) => boolean;
// Plain data that says something of a vocabulary: `$` is its kind.
export type Said = unknown;
export declare class Vocabulary {
	kinds: Map<string, Kind>;
	byClass: Map<AnyClass, Kind>;
	made: ComponentScope | null;
	constructor(kinds?: readonly Kind[]);
	add(kind: Kind): this;
	with(kinds: readonly Kind[]): Vocabulary;
	kindOf(value: unknown): Kind | null;
	// Anything of the vocabulary as plain data.
	said(value: unknown, path?: readonly (string | number)[]): Said;
	// What plain data says, made again.
	read(
		plain: Said,
		options?: { scope?: ComponentScope | null },
		path?: readonly (string | number)[],
	): unknown;
	same(a: unknown, b: unknown): boolean;
	// The scope of its components: one spec for each kind.
	get scope(): ComponentScope;
	toComponent(value: unknown, options?: { scope?: ComponentScope | null }): unknown;
	shown(plain: unknown, scope: ComponentScope | null): unknown;
	fromComponent(component: unknown, options?: { scope?: ComponentScope | null }): unknown;
}
