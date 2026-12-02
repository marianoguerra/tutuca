export interface PathStep {
	follow(walk: Walk): void;
	equals(other: unknown): boolean;
	toString(): string;
}
export interface AbstractStep {
	resolve(value: unknown): PlaceStep;
	toString(): string;
}
export type Place = Path<readonly PlaceStep[]>;
type FieldOf<V, N> = string extends N
	? unknown
	: N extends keyof V
		? V[N]
		: {
				noSuchField: N;
			};
type ItemOf<C> = C extends {
	noSuchField: unknown;
}
	? C
	: C extends readonly (infer T)[]
		? T | undefined
		: C extends Readonly<Record<string, infer T>>
			? T | undefined
			: unknown;
export type StepInto<V, S> = unknown extends V
	? unknown
	: S extends FieldStep<infer N>
		? FieldOf<V, N>
		: S extends IndexStep<infer F>
			? ItemOf<FieldOf<V, F>>
			: S extends KeyStep<infer F>
				? ItemOf<FieldOf<V, F>>
				: S extends SelectedItemStep<infer F, string>
					? ItemOf<FieldOf<V, F>>
					: S extends EntryStep
						? ItemOf<V>
						: unknown;
export type Follow<V, Ss> = Ss extends readonly []
	? V
	: Ss extends readonly [infer S, ...infer Rest]
		? StepInto<V, S> extends infer X
			? unknown extends X
				? unknown
				: Follow<NonNullable<X>, Rest> | Extract<X, undefined>
			: never
		: unknown;
type Holding<N extends string, Inner> = string extends N
	? unknown
	: {
			readonly [P in N]: Inner;
		};
type CollectionOf<T> = readonly T[] | Readonly<Record<string, T>>;
export type StepNeeds<S, Inner> =
	S extends FieldStep<infer N>
		? Holding<N, Inner>
		: S extends IndexStep<infer F>
			? Holding<F, readonly Inner[]>
			: S extends KeyStep<infer F>
				? Holding<F, Readonly<Record<string, Inner>>>
				: S extends SelectedItemStep<infer F, infer K>
					? Holding<F, CollectionOf<Inner>> & Holding<K, string | number>
					: unknown;
export type Needs<Ss> = Ss extends readonly [infer S, ...infer Rest]
	? StepNeeds<S, Needs<Rest>>
	: unknown;
export declare abstract class PlaceStep implements PathStep, AbstractStep {
	abstract get(value: unknown): unknown;
	abstract set(draft: unknown, newValue: unknown): void;
	abstract equals(other: unknown): boolean;
	resolve(_value: unknown): this;
	follow(walk: Walk): void;
}
export declare class FieldStep<N extends string = string> extends PlaceStep {
	name: N;
	constructor(name: N);
	get(value: unknown): unknown;
	set(draft: unknown, newValue: unknown): void;
	equals(other: unknown): boolean;
	toString(): string;
}
export declare class EntryStep extends PlaceStep {
	key: string | number;
	constructor(key: string | number);
	get(value: unknown): unknown;
	set(draft: unknown, newValue: unknown): void;
	equals(other: unknown): boolean;
	toString(): string;
}
export declare class IndexStep<F extends string = string> extends PlaceStep {
	field: F;
	index: number;
	constructor(field: F, index: number);
	get(value: unknown): unknown;
	set(draft: unknown, newValue: unknown): void;
	equals(other: unknown): boolean;
	toString(): string;
}
export declare class KeyStep<F extends string = string> extends PlaceStep {
	field: F;
	key: string;
	constructor(field: F, key: string);
	get(value: unknown): unknown;
	set(draft: unknown, newValue: unknown): void;
	equals(other: unknown): boolean;
	toString(): string;
}
export declare const stepOf: <F extends string>(
	collection: unknown,
	field: F,
	key: string | number,
) => IndexStep<F> | KeyStep<F>;
export declare class Walk {
	values: unknown[];
	places: (Place | null)[];
	constructor(root: unknown);
	get value(): unknown;
	get place(): Place | null;
	push(value: unknown, place: Place | null): void;
}
export declare class Path<const Ss extends readonly PathStep[] = readonly PathStep[]> {
	steps: Ss;
	constructor(steps?: Ss);
	get isRoot(): boolean;
	walk(root: unknown): Walk;
	getIn<R>(root: R): Follow<R, Ss>;
	locate(root: unknown): Place;
	setIn(draft: unknown, newValue: unknown): unknown;
	append<T extends PathStep>(step: T): Path<readonly [...Ss, T]>;
	parent(): Path<readonly Ss[number][]> | null;
	ancestors(): Path<readonly Ss[number][]>[];
	concat<const Ts extends readonly PathStep[]>(other: Path<Ts>): Path<readonly [...Ss, ...Ts]>;
	equals(other: unknown): boolean;
	toString(): string;
}
export declare class SelectedItemStep<F extends string = string, K extends string = string>
	implements AbstractStep
{
	field: F;
	keyField: K;
	constructor(field: F, keyField: K);
	resolve(value: unknown): IndexStep<F> | KeyStep<F>;
	toString(): string;
}
export declare class AbstractPath<
	const Ss extends readonly AbstractStep[] = readonly AbstractStep[],
> {
	steps: Ss;
	// Nothing at run time: what its steps need of the value it is resolved against, as a type.
	from?(value: Needs<Ss>): void;
	constructor(steps?: Ss);
	resolve(value: unknown): Place;
	toString(): string;
}
export type AbstractPathFor<
	I,
	Ss extends readonly AbstractStep[] = readonly AbstractStep[],
> = AbstractPath<Ss> & {
	from?(value: I): void;
};
