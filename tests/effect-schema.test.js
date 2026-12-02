import assert from "node:assert/strict";
import { test } from "node:test";
import { Schema as Effect } from "effect";
import {
	asType,
	Component,
	Implements,
	SchemaType,
	schemaOf,
	toType,
} from "../src/effect/schema.js";
import { AnyComponentType, ComponentType, NamedComponentType } from "../src/extra/component.js";
import { ImplementsType, Interface } from "../src/extra/interface.js";
import { Filter, NoDefaultError, StructType, signatureOf } from "../src/extra/schema.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";

test("a schema is the type Tutuca's own Schema gives when written the same", () => {
	// The same code, of one Schema and of the other: valid for the same values, by signature.
	const written = (S) => ({
		string: S.String,
		number: S.Number,
		int: S.Int,
		finite: S.Finite,
		boolean: S.Boolean,
		text: S.String.check(S.isMinLength(2), S.isMaxLength(5), S.isPattern(/^a/i)),
		positive: S.Int.check(S.isGreaterThan(0)),
		bounded: S.Number.check(
			S.isGreaterThanOrEqualTo(1),
			S.isLessThan(4),
			S.isLessThanOrEqualTo(9),
			S.isBetween({ minimum: 1, maximum: 3 }),
		),
		literals: S.Literals(["a", "b"]),
		nullOr: S.NullOr(S.String),
		union: S.Union([S.String, S.Number]),
		array: S.Array(S.String).check(S.isMaxLength(3)),
		record: S.Record(S.String, S.Number).check(S.isMinProperties(1), S.isMaxProperties(4)),
		struct: S.Struct({ a: S.String, at: S.Struct({ x: S.Number }), tags: S.Array(S.Int) }),
	});
	const [effect, tutuca] = [written(Effect), written(Schema)];
	for (const name of Object.keys(tutuca))
		assert.equal(signatureOf(toType(effect[name])), signatureOf(tutuca[name]), name);
	// And of the same classes, so whatever reads a type by its kind reads either.
	for (const name of Object.keys(tutuca))
		assert.equal(toType(effect[name]).constructor, tutuca[name].constructor, name);
});

test("what is said about a schema is said about its type", () => {
	const cookies = toType(
		Effect.Int.check(Effect.isGreaterThan(0)).annotate({
			title: "Cookies",
			description: "How many are left",
			default: 3,
			examples: [1, 2],
		}),
	);
	assert.deepEqual(cookies.annotations, {
		title: "Cookies",
		description: "How many are left",
		default: 3,
		examples: [1, 2],
	});
	assert.equal(cookies.makeDefault(), 3);
	assert.equal(cookies.make("many"), 3);
	// What Effect says of a check for itself isn't what is said about the type.
	assert.deepEqual(toType(Effect.Int).annotations, {});
	assert.deepEqual(toType(Effect.String.annotate({ description: "A name" })).annotations, {
		description: "A name",
	});
	// A default the checks refuse makes the value required, as a type's own does.
	const names = toType(Effect.Array(Effect.String).check(Effect.isMinLength(1)));
	assert.throws(() => names.make(undefined), NoDefaultError);
});

test("a check Tutuca has none for runs as Effect's own: nothing is weakened", () => {
	const even = toType(
		Effect.Number.check(Effect.makeFilter((n) => n % 2 === 0, { identifier: "Even" })),
	);
	assert.ok(even.checks[0] instanceof Filter);
	assert.equal(signatureOf(even), "Number{Even}");
	assert.deepEqual([even.is(4), even.is(3), even.is("4")], [true, false, false]);
	const trimmed = toType(Effect.String.check(Effect.isTrimmed()));
	assert.equal(signatureOf(trimmed), "String{effect/schema/isTrimmed}");
	assert.deepEqual([trimmed.is("a"), trimmed.is(" a")], [true, false]);
	// A group of checks is its checks.
	const int32 = toType(Effect.Number.check(Effect.isInt32()));
	assert.deepEqual([int32.is(3), int32.is(3.5), int32.is(2 ** 40)], [true, false, false]);
});

test("what Tutuca has no type for is a SchemaType: valid for what the schema is", () => {
	const loose = Effect.Struct({ name: Effect.String, nick: Effect.optional(Effect.String) });
	const type = toType(loose);
	assert.ok(type instanceof SchemaType);
	assert.equal(type.kind, "Schema");
	assert.deepEqual(
		[type.is({ name: "a" }), type.is({ name: "a", nick: "b" }), type.is({ nick: "b" })],
		[true, true, false],
	);
	assert.match(signatureOf(type), /^Schema\(#\d+\)$/);
	assert.throws(() => type.make(undefined), NoDefaultError);
	// With an identifier it is the same wherever it is written, and a default it is given is its.
	const named = toType(loose.annotate({ identifier: "Person", default: { name: "ana" } }));
	assert.equal(signatureOf(named), "Schema(Person)");
	assert.deepEqual(named.make(3), { name: "ana" });
	// What holds one, at any depth, is one too: nothing follows into it.
	assert.ok(toType(Effect.Array(loose)) instanceof SchemaType);
	assert.ok(toType(Effect.Tuple([Effect.String, Effect.Number])) instanceof SchemaType);
});

test("the same schema gives the same type, and a type says the schema it was made from", () => {
	const count = Effect.Struct({ many: Effect.Int });
	assert.equal(toType(count), toType(count));
	assert.equal(schemaOf(toType(count)), count);
	assert.equal(schemaOf(new StructType({})), null);
	assert.throws(() => toType(Schema.String), /toType takes an Effect Schema/);
	// A schema or a type as a type: what is written with either is taken.
	assert.equal(asType(count), toType(count));
	assert.equal(asType(Schema.String), Schema.String);
});

test("a component, as a schema: of a spec, of a name, of any, of an interface", () => {
	const lidSpec = component({ name: "Lid" }).make();
	const face = new Interface("LidLike", {});
	const ofSpec = toType(Component(lidSpec));
	assert.ok(ofSpec instanceof ComponentType);
	assert.equal(ofSpec.spec, lidSpec);
	assert.ok(toType(Component("Lid")) instanceof NamedComponentType);
	assert.ok(toType(Component()) instanceof AnyComponentType);
	assert.ok(toType(Implements(face)) instanceof ImplementsType);
	// It is a schema: valid, to Effect, for what the type is valid for.
	assert.deepEqual(
		[Effect.is(Component(lidSpec))(lidSpec.make()), Effect.is(Component(lidSpec))({})],
		[true, false],
	);
	// In a model it is a field that holds one, as Tutuca's own Schema.Component is.
	const jar = toType(
		Effect.Struct({ lid: Component(lidSpec), lids: Effect.Array(Component(lidSpec)) }),
	);
	assert.equal(signatureOf(jar), "Struct(lid:Component(Lid),lids:Array(Component(Lid)))");
	assert.equal(jar.fields.lid.spec, lidSpec);
});

test("a component, as a schema, keeps what it is annotated with and narrowed by", () => {
	const lidSpec = component({ name: "Lid" }).make();
	const face = new Interface("LidLike", {});
	for (const schema of [Component(lidSpec), Component("Lid"), Component(), Implements(face)]) {
		const bare = toType(schema);
		// Not annotated nor narrowed, it is the type it was declared with.
		assert.equal(toType(schema), bare);
		assert.deepEqual(bare.annotations, {});
		const local = toType(schema.annotate({ "tutuca/sync": "local" }));
		assert.deepEqual(local.annotations, { "tutuca/sync": "local" });
		assert.equal(local.kind, bare.kind);
		const never = toType(schema.check(Effect.makeFilter(() => false)));
		assert.equal(never.checks.length, 1);
		assert.equal(never.is(lidSpec.make()), false);
	}
	// Named anew, the name is said about it.
	assert.equal(
		toType(Component(lidSpec).annotate({ identifier: "Cap" })).annotations.identifier,
		"Cap",
	);
});
