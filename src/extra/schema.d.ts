import type { ComponentScope } from "../component.js";
import { Type as CoreType, type Fields, type FieldValues, type ValueOf } from "../schema.js";
export declare class NoDefaultError extends Error {}
export declare class Check<T = unknown> {
	args: readonly unknown[];
	constructor(args?: readonly unknown[]);
	get id(): string;
	test(_value: T): boolean;
	suggests(): T[];
	signature(): string;
}
export declare class MinLength extends Check<string | readonly unknown[]> {
	constructor(length: number);
	get id(): "minLength";
	test(value: string | readonly unknown[]): boolean;
}
export declare class MaxLength extends Check<string | readonly unknown[]> {
	constructor(length: number);
	get id(): "maxLength";
	test(value: string | readonly unknown[]): boolean;
}
export declare class MinProperties extends Check<Record<string, unknown>> {
	constructor(length: number);
	get id(): "minProperties";
	test(value: Record<string, unknown>): boolean;
}
export declare class MaxProperties extends Check<Record<string, unknown>> {
	constructor(length: number);
	get id(): "maxProperties";
	test(value: Record<string, unknown>): boolean;
}
export declare class Pattern extends Check<string> {
	constructor(pattern: RegExp);
	get id(): "pattern";
	test(value: string): boolean;
	signature(): string;
}
export declare class Finite extends Check<number> {
	get id(): "finite";
	test(value: number): boolean;
}
export declare class Int extends Check<number> {
	get id(): "int";
	test(value: number): boolean;
}
export declare class GreaterThan extends Check<number> {
	constructor(minimum: number);
	get id(): "greaterThan";
	test(value: number): boolean;
	suggests(): number[];
}
export declare class GreaterThanOrEqualTo extends Check<number> {
	constructor(minimum: number);
	get id(): "greaterThanOrEqualTo";
	test(value: number): boolean;
	suggests(): number[];
}
export declare class LessThan extends Check<number> {
	constructor(maximum: number);
	get id(): "lessThan";
	test(value: number): boolean;
	suggests(): number[];
}
export declare class LessThanOrEqualTo extends Check<number> {
	constructor(maximum: number);
	get id(): "lessThanOrEqualTo";
	test(value: number): boolean;
	suggests(): number[];
}
export declare class Between extends Check<number> {
	constructor(bounds: { minimum: number; maximum: number });
	get id(): "between";
	test(value: number): boolean;
	suggests(): number[];
}
// What a filter's function gives: true or nothing for a value that passes, false or what is
// wrong in words for one that doesn't.
export type Predicate<T> = (value: T) => boolean | string | undefined;
// A check of one's own: a function of a value. With an `identifier` it is the same check
// wherever it is written; with none, only where it is the same function.
export declare class Filter<T = unknown> extends Check<T> {
	predicate: Predicate<T>;
	identifier: string | null;
	constructor(predicate: Predicate<T>, options?: { identifier?: string | null });
	get id(): string;
	test(value: T): boolean;
}
// What is said about a type: what it starts with instead of its own, and what it is for.
export interface Annotations<T = unknown> {
	default?: T;
	title?: string;
	description?: string;
	examples?: readonly T[];
	// How far a field of the type goes when its component is kept or sent (`extra/sync-plain`):
	// to everyone, kept on this device, kept nowhere. Shared, unless said.
	"tutuca/sync"?: "shared" | "local" | "none";
	[key: string]: unknown;
}
export interface TypeOptions<T> {
	checks?: readonly Check<T>[];
	annotations?: Annotations<T>;
}
export declare const signatureOf: (type: CoreType) => string;
export declare class Type<T = unknown> extends CoreType<T> {
	checks: readonly Check<T>[];
	annotations: Readonly<Annotations<T>>;
	constructor(options?: TypeOptions<T>);
	with(changes: object): this;
	checked<C extends readonly Check<T>[]>(checks: C): C;
	check(...checks: Check<T>[]): this;
	annotate(annotations: Annotations<T>): this;
	accepts(_value: unknown): boolean;
	ownDefault(_scope?: ComponentScope | null): T;
	kindSaid(): string;
	signature(): string;
	is(value: unknown): value is T;
	makeDefault(scope?: ComponentScope | null): T;
	make(value: unknown, scope?: ComponentScope | null): T;
}
export declare class AnyType extends Type<unknown> {
	get kind(): "Any";
	accepts(_value: unknown): boolean;
	ownDefault(): unknown;
}
export declare class StringType extends Type<string> {
	get kind(): "String";
	accepts(value: unknown): boolean;
	ownDefault(): string;
}
export declare class NumberType extends Type<number> {
	get kind(): "Number";
	accepts(value: unknown): boolean;
	ownDefault(): number;
}
export declare class BooleanType extends Type<boolean> {
	get kind(): "Boolean";
	accepts(value: unknown): boolean;
	ownDefault(): boolean;
}
export declare class LiteralsType<const V> extends Type<V> {
	literals: readonly V[];
	constructor(literals: readonly V[], options?: TypeOptions<V>);
	get kind(): "Literals";
	kindSaid(): string;
	accepts(value: unknown): boolean;
	ownDefault(): V;
}
export declare class NullOrType<T> extends Type<T | null> {
	of: CoreType<T>;
	constructor(of: CoreType<T>, options?: TypeOptions<T | null>);
	get kind(): "NullOr";
	kindSaid(): string;
	accepts(value: unknown): boolean;
	ownDefault(): T | null;
}
export declare class UnionType<Ts extends readonly CoreType[]> extends Type<ValueOf<Ts[number]>> {
	members: Ts;
	constructor(members: Ts, options?: TypeOptions<ValueOf<Ts[number]>>);
	get kind(): "Union";
	kindSaid(): string;
	accepts(value: unknown): boolean;
	ownDefault(scope?: ComponentScope | null): ValueOf<Ts[number]>;
}
export declare class ArrayType<T> extends Type<T[]> {
	of: CoreType<T>;
	constructor(of: CoreType<T>, options?: TypeOptions<T[]>);
	get kind(): "Array";
	kindSaid(): string;
	accepts(value: unknown): boolean;
	ownDefault(): T[];
}
export declare class RecordType<T> extends Type<Record<string, T>> {
	of: CoreType<T>;
	constructor(of: CoreType<T>, options?: TypeOptions<Record<string, T>>);
	get kind(): "Record";
	kindSaid(): string;
	accepts(value: unknown): boolean;
	ownDefault(): Record<string, T>;
}
export declare class StructType<F extends Fields> extends Type<FieldValues<F>> {
	fields: F;
	constructor(fields: F, options?: TypeOptions<FieldValues<F>>);
	get kind(): "Struct";
	kindSaid(): string;
	accepts(value: unknown): boolean;
	ownDefault(scope?: ComponentScope | null): FieldValues<F>;
}
