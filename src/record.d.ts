import type { ComponentScope, ScopeSections } from "./component.js";
import type { Fields, FieldValues } from "./schema.js";
export declare const tutucaSym: unique symbol;
export type Draft<T> = T extends (...args: never[]) => unknown
	? T
	: T extends AnyInstance<infer S>
		? {
				-readonly [K in Exclude<keyof T, typeof tutucaSym>]: Draft<T[K]>;
			} & AnyInstance<S>
		: T extends readonly (infer U)[]
			? Draft<U>[]
			: T extends object
				? {
						-readonly [K in keyof T]: Draft<T[K]>;
					}
				: T;
// biome-ignore lint/suspicious/noExplicitAny: any fields, any methods
export type AnyRecordSpec = RecordSpec<any, any>;
export type AnyInstance<S extends AnyRecordSpec = AnyRecordSpec> = {
	readonly [tutucaSym]: RecordInfo<S>;
};
export type NoMethods = Record<never, never>;
export type Instance<
	F extends Fields,
	M extends object = NoMethods,
	S extends AnyRecordSpec = RecordSpec<F, M>,
> = Readonly<FieldValues<F>> & M & AnyInstance<S>;
export type InstanceOf<S extends AnyRecordSpec> =
	S extends RecordSpec<infer F, infer M> ? Instance<F, M, S> : never;
export type ValuesFor<F extends Fields> = {
	readonly [K in keyof F]?: FieldValues<F>[K];
};
export declare class RecordInfo<S extends AnyRecordSpec = AnyRecordSpec> {
	readonly id: number;
	readonly spec: S;
	readonly scope: ComponentScope | null;
	constructor(id: number, spec: S, scope: ComponentScope | null);
	get specName(): string;
	isOf(spec: AnyRecordSpec): boolean;
	sameAs(other: unknown): boolean;
	lookup<K extends keyof ScopeSections>(section: K, name: string): ScopeSections[K] | null;
}
export declare function infoOf<S extends AnyRecordSpec>(value: AnyInstance<S>): RecordInfo<S>;
export declare function infoOf(value: unknown): RecordInfo | undefined;
export declare const isRecord: (value: unknown) => value is AnyInstance;
export declare class RecordSpec<F extends Fields = Fields, M extends object = NoMethods> {
	name: string;
	fields: F;
	methods: M;
	proto: object;
	constructor(name: string, fields: F, methods?: M & ThisType<Instance<F, M>>);
	make(values?: ValuesFor<F>, scope?: ComponentScope | null): Instance<F, M, this>;
}
export declare const update: <T>(instance: T, change: (draft: Draft<T>) => void) => T;
