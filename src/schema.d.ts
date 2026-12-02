import type { ComponentScope } from "./component.js";
export declare class Type<T = unknown> {
	get kind(): string;
	is(_value: unknown): _value is T;
	makeDefault(_scope?: ComponentScope | null): T;
	make(value: unknown, scope?: ComponentScope | null): T;
}
export declare const isPlainObject: (value: unknown) => value is Record<string, unknown>;
export type ValueOf<Y> = Y extends Type<infer T> ? T : never;
export type Fields = Record<string, Type>;
export type FieldValues<F extends Fields> = {
	-readonly [K in keyof F]: ValueOf<F[K]>;
};
export declare class StringType extends Type<string> {
	get kind(): "String";
	is(value: unknown): value is string;
	makeDefault(): string;
}
export declare class NumberType extends Type<number> {
	get kind(): "Number";
	is(value: unknown): value is number;
	makeDefault(): number;
}
export declare class BooleanType extends Type<boolean> {
	get kind(): "Boolean";
	is(value: unknown): value is boolean;
	makeDefault(): boolean;
}
export declare class ArrayType<T> extends Type<T[]> {
	of: Type<T>;
	constructor(of: Type<T>);
	get kind(): "Array";
	is(value: unknown): value is T[];
	makeDefault(): T[];
}
// A plain object with any keys, each holding a value of one type.
export declare class RecordType<T> extends Type<Record<string, T>> {
	of: Type<T>;
	constructor(of: Type<T>);
	get kind(): "Record";
	is(value: unknown): value is Record<string, T>;
	makeDefault(): Record<string, T>;
}
