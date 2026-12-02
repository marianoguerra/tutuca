import type { AnyComponentSpec } from "../component.js";
import { AnyComponentType, ComponentType, NamedComponentType } from "../extra/component.js";
import { ImplementsType, type Interface } from "../extra/interface.js";
import {
	AnyType,
	ArrayType,
	Between,
	BooleanType,
	Filter,
	Finite,
	GreaterThan,
	GreaterThanOrEqualTo,
	Int,
	LessThan,
	LessThanOrEqualTo,
	LiteralsType,
	MaxLength,
	MaxProperties,
	MinLength,
	MinProperties,
	NullOrType,
	NumberType,
	Pattern,
	type Predicate,
	RecordType,
	StringType,
	StructType,
	UnionType,
} from "../extra/schema.js";
import type { Type as CoreType, Fields } from "../schema.js";

// A component: of a spec, of whatever spec its scope has under a name, or of any.
declare function componentType(): AnyComponentType;
declare function componentType(name: string): NamedComponentType;
declare function componentType<S extends AnyComponentSpec>(spec: S): ComponentType<S>;
// The types, written short: each gives the type `extra/schema` (or `component`) has for it.
// A type with nothing to be given is a value (`Schema.String`), one that holds others a
// function of them (`Schema.Array(Schema.String)`). What narrows a type is given with `check`
// and what is said about it with `annotate`, each giving the type anew:
// `Schema.Int.check(Schema.isGreaterThan(0)).annotate({ default: 3 })`.
export declare const Schema: {
	Any: AnyType;
	String: StringType;
	Number: NumberType;
	// A number that isn't NaN or an infinity.
	Finite: NumberType;
	// A whole number.
	Int: NumberType;
	Boolean: BooleanType;
	Literals: <const V>(literals: readonly V[]) => LiteralsType<V>;
	NullOr: <T>(of: CoreType<T>) => NullOrType<T>;
	Union: <Ts extends readonly CoreType[]>(members: Ts) => UnionType<Ts>;
	Array: <T>(of: CoreType<T>) => ArrayType<T>;
	// A plain object with any keys: the keys are strings, and it is said so.
	Record: <T>(key: StringType, of: CoreType<T>) => RecordType<T>;
	Struct: <F extends Fields>(fields: F) => StructType<F>;
	Component: typeof componentType;
	// A component that implements an interface.
	Implements: (face: Interface) => ImplementsType;

	// The checks.
	isMinLength: (length: number) => MinLength;
	isMaxLength: (length: number) => MaxLength;
	isMinProperties: (length: number) => MinProperties;
	isMaxProperties: (length: number) => MaxProperties;
	isPattern: (pattern: RegExp) => Pattern;
	isFinite: () => Finite;
	isInt: () => Int;
	isGreaterThan: (minimum: number) => GreaterThan;
	isGreaterThanOrEqualTo: (minimum: number) => GreaterThanOrEqualTo;
	isLessThan: (maximum: number) => LessThan;
	isLessThanOrEqualTo: (maximum: number) => LessThanOrEqualTo;
	isBetween: (bounds: { minimum: number; maximum: number }) => Between;
	makeFilter: <T = unknown>(
		predicate: Predicate<T>,
		options?: { identifier?: string | null },
	) => Filter<T>;
};
