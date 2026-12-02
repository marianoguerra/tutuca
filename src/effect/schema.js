// An Effect `Schema` as the type Tutuca has for it. A schema is walked by its AST, and each
// node is made the type of `extra/schema` of the same kind, with its checks and what is said
// about it. So a component written with Effect's schemas holds, checks and says the same as
// one written with Tutuca's, and what reads a type (lint, sync, property tests) reads either.
//
// What Tutuca has no type for (a transformation's own shape, a class, a tuple, a struct with
// optional keys) is a `SchemaType`: it is valid for what the schema is, and nothing follows
// into it.
import { Schema, SchemaAST } from "effect";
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
	NoDefaultError,
	NullOrType,
	NumberType,
	Pattern,
	RecordType,
	StringType,
	StructType,
	Type,
	UnionType,
} from "../extra/schema.js";

// The type of a schema `toType` has no type for: valid for what the schema is valid for. It
// starts with what the schema is annotated to start with, and has no default of its own.
let nextNumber = 1;
export class SchemaType extends Type {
	constructor(schema, options = {}) {
		super(options);
		this.schema = schema;
		this.accepted = Schema.is(schema);
		this.identifier = SchemaAST.resolveIdentifier(schema.ast) ?? `#${nextNumber++}`;
	}
	get kind() {
		return "Schema";
	}
	signature() {
		return `Schema(${this.identifier})`;
	}
	accepts(value) {
		return this.accepted(value);
	}
	ownDefault() {
		throw new NoDefaultError(`Schema(${this.identifier}) has no default: annotate it with one`);
	}
}

// Under this key a schema says the Tutuca type it is of: what `Component` and `Implements`
// are made with.
const TYPE = "tutuca/type";

// What Effect says of a node for itself: not what is said about the type.
const OWN = ["expected", "representation", "arbitraryConstraint", "toJsonSchema", "meta"];
const annotationsOf = (ast) => {
	const said = {};
	for (const [key, value] of Object.entries(SchemaAST.resolve(ast) ?? {}))
		if (!OWN.includes(key) && !key.startsWith("~") && key !== TYPE) said[key] = value;
	return said;
};

// A check Tutuca has no check for runs as Effect's own, so nothing is weakened. One function
// a check, so that the same check is the same filter.
const predicates = new WeakMap();
const predicateOf = (check, ast) => {
	if (!predicates.has(check))
		predicates.set(check, (value) => check.run(value, ast, {}) === undefined);
	return predicates.get(check);
};

const PREFIX = "effect/schema/";
// The check Tutuca has for one of Effect's, told by what Effect says it is.
const KNOWN = {
	isMinLength: ({ minLength }) => new MinLength(minLength),
	isMaxLength: ({ maxLength }) => new MaxLength(maxLength),
	isMinProperties: ({ minProperties }) => new MinProperties(minProperties),
	isMaxProperties: ({ maxProperties }) => new MaxProperties(maxProperties),
	isPattern: ({ source, flags }) => new Pattern(new RegExp(source, flags)),
	isInt: () => new Int(),
	isFinite: () => new Finite(),
	isGreaterThan: ({ exclusiveMinimum }) => new GreaterThan(exclusiveMinimum),
	isGreaterThanOrEqualTo: ({ minimum }) => new GreaterThanOrEqualTo(minimum),
	isLessThan: ({ exclusiveMaximum }) => new LessThan(exclusiveMaximum),
	isLessThanOrEqualTo: ({ maximum }) => new LessThanOrEqualTo(maximum),
	isBetween: ({ minimum, maximum, ...rest }) =>
		Object.keys(rest).length === 0 ? new Between({ minimum, maximum }) : null,
};
const checksOf = (ast) =>
	(ast.checks ?? []).flatMap((check) => {
		// A group of checks is its checks.
		if (check._tag === "FilterGroup") return checksOf({ ...ast, checks: check.checks });
		const said = check.annotations?.representation ?? null;
		const name =
			typeof said?.id === "string" && said.id.startsWith(PREFIX)
				? said.id.slice(PREFIX.length)
				: null;
		const known =
			name !== null && Object.hasOwn(KNOWN, name) ? KNOWN[name](said.payload ?? {}) : null;
		if (known !== null) return [known];
		const identifier = check.annotations?.identifier ?? said?.id ?? null;
		return [new Filter(predicateOf(check, ast), { identifier })];
	});

const isOptional = (ast) => ast.context?.isOptional === true;

// The type of a node; null when Tutuca has none for it.
const typeOfAst = (ast) => {
	const options = () => ({ checks: checksOf(ast), annotations: annotationsOf(ast) });
	switch (ast._tag) {
		case "String":
			return new StringType(options());
		case "Number":
			return new NumberType(options());
		case "Boolean":
			return new BooleanType(options());
		case "Any":
		case "Unknown":
			return new AnyType(options());
		case "Literal":
			return new LiteralsType([ast.literal], options());
		case "Union": {
			const { types } = ast;
			if (types.length > 0 && types.every((type) => type._tag === "Literal"))
				return new LiteralsType(
					types.map((type) => type.literal),
					options(),
				);
			const held = types.filter((type) => type._tag !== "Null");
			if (types.length === 2 && held.length === 1) {
				const of = typeOfAst(held[0]);
				return of === null ? null : new NullOrType(of, options());
			}
			const members = types.map(typeOfAst);
			return members.includes(null) ? null : new UnionType(members, options());
		}
		case "Arrays": {
			if (ast.elements.length !== 0 || ast.rest.length !== 1) return null;
			const of = typeOfAst(ast.rest[0]);
			return of === null ? null : new ArrayType(of, options());
		}
		case "Objects": {
			const { propertySignatures: fields, indexSignatures: indexes } = ast;
			if (indexes.length === 0) {
				if (fields.some(({ name, type }) => typeof name !== "string" || isOptional(type)))
					return null;
				const types = fields.map(({ name, type }) => [name, typeOfAst(type)]);
				if (types.some(([, type]) => type === null)) return null;
				return new StructType(Object.fromEntries(types), options());
			}
			const [index] = indexes;
			const isByString =
				index.parameter._tag === "String" && (index.parameter.checks ?? []).length === 0;
			if (fields.length !== 0 || indexes.length !== 1 || !isByString) return null;
			const of = typeOfAst(index.type);
			return of === null ? null : new RecordType(of, options());
		}
		case "Declaration": {
			// What `Component` and `Implements` are made with, narrowed and said about as the
			// schema is.
			const type = ast.annotations?.[TYPE] ?? null;
			if (type === null) return null;
			const { checks, annotations } = options();
			// The identifier it was declared with is the schema's name, not said about the type.
			if (annotations.identifier === declaredAs.get(type)) delete annotations.identifier;
			return checks.length === 0 && Object.keys(annotations).length === 0
				? type
				: type.with({
						checks: [...type.checks, ...checks],
						annotations: Object.freeze({ ...type.annotations, ...annotations }),
					});
		}
		default:
			return null;
	}
};

const byAst = new WeakMap();
const schemas = new WeakMap();

// The Tutuca type of an Effect schema. The same schema gives the same type. What Tutuca has
// no type for, at any depth, makes the whole of what holds it a `SchemaType`: valid for the
// same values, and read by nobody.
export const toType = (schema) => {
	if (!Schema.isSchema(schema)) throw new TypeError("toType takes an Effect Schema");
	const { ast } = schema;
	if (!byAst.has(ast)) {
		const type = typeOfAst(ast) ?? new SchemaType(schema, { annotations: annotationsOf(ast) });
		byAst.set(ast, type);
		if (!schemas.has(type)) schemas.set(type, schema);
	}
	return byAst.get(ast);
};

// The schema a type was made from; null for a type that wasn't made from one.
export const schemaOf = (type) => schemas.get(type) ?? null;

// A schema or a type as a type: what is written with either is taken.
export const asType = (said) => (Schema.isSchema(said) ? toType(said) : said);

// The identifier each type was declared with, by type.
const declaredAs = new WeakMap();
const declared = (type, identifier) => {
	declaredAs.set(type, identifier);
	return Schema.declare((value) => type.is(value), { identifier, [TYPE]: type });
};

// A component, as a schema: of a spec, of whatever spec its scope has under a name, or of any.
// It is what Tutuca's own `Schema.Component` is, for a model written with Effect's schemas.
export const Component = (specOrName = null) => {
	if (specOrName === null) return declared(new AnyComponentType(), "Component");
	return typeof specOrName === "string"
		? declared(new NamedComponentType(specOrName), `Component(${specOrName})`)
		: declared(new ComponentType(specOrName), `Component(${specOrName.name})`);
};

// A component that implements an interface, as a schema.
export const Implements = (face) => declared(new ImplementsType(face), `Implements(${face.name})`);
