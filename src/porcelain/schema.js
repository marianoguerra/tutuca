import { AnyComponentType, ComponentType, NamedComponentType } from "../extra/component.js";
import { ImplementsType } from "../extra/interface.js";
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
	RecordType,
	StringType,
	StructType,
	UnionType,
} from "../extra/schema.js";

// The types, written short: each gives the type `extra/schema` (or `component`) has for it.
// A type with nothing to be given is a value (`Schema.String`), one that holds others a
// function of them (`Schema.Array(Schema.String)`). What narrows a type is given with `check`
// and what is said about it with `annotate`, each giving the type anew:
// `Schema.Int.check(Schema.isGreaterThan(0)).annotate({ default: 3 })`.
export const Schema = {
	Any: new AnyType(),
	String: new StringType(),
	Number: new NumberType(),
	// A number that isn't NaN or an infinity.
	Finite: new NumberType({ checks: [new Finite()] }),
	// A whole number.
	Int: new NumberType({ checks: [new Int()] }),
	Boolean: new BooleanType(),
	Literals: (literals) => new LiteralsType(literals),
	NullOr: (of) => new NullOrType(of),
	Union: (members) => new UnionType(members),
	Array: (of) => new ArrayType(of),
	// A plain object with any keys: the keys are strings, and it is said so.
	Record: (key, of) => {
		if (!(key instanceof StringType) || key.checks.length > 0)
			throw new TypeError("A Record's keys are Schema.String");
		return new RecordType(of);
	},
	Struct: (fields) => new StructType(fields),
	// A component: of a spec, of whatever spec its scope has under a name, or of any.
	Component: (specOrName = null) => {
		if (specOrName === null) return new AnyComponentType();
		return typeof specOrName === "string"
			? new NamedComponentType(specOrName)
			: new ComponentType(specOrName);
	},
	// A component that implements an interface.
	Implements: (face) => new ImplementsType(face),

	// The checks.
	isMinLength: (length) => new MinLength(length),
	isMaxLength: (length) => new MaxLength(length),
	isMinProperties: (length) => new MinProperties(length),
	isMaxProperties: (length) => new MaxProperties(length),
	isPattern: (pattern) => new Pattern(pattern),
	isFinite: () => new Finite(),
	isInt: () => new Int(),
	isGreaterThan: (minimum) => new GreaterThan(minimum),
	isGreaterThanOrEqualTo: (minimum) => new GreaterThanOrEqualTo(minimum),
	isLessThan: (maximum) => new LessThan(maximum),
	isLessThanOrEqualTo: (maximum) => new LessThanOrEqualTo(maximum),
	isBetween: (bounds) => new Between(bounds),
	makeFilter: (predicate, options = {}) => new Filter(predicate, options),
};
