import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentScope } from "../src/component.js";
import {
	AnyComponentType,
	ComponentSpec,
	ComponentType,
	NamedComponentType,
} from "../src/extra/component.js";
import { ImplementsType, Interface } from "../src/extra/interface.js";
import * as schema from "../src/extra/schema.js";
import { signatureOf } from "../src/extra/schema.js";
import { Schema } from "../src/porcelain/schema.js";

test("each gives the type extra/schema has for it, narrowed and annotated as it says", () => {
	assert.ok(Schema.String instanceof schema.StringType);
	assert.ok(Schema.Boolean instanceof schema.BooleanType);
	assert.ok(Schema.Any instanceof schema.AnyType);
	const made = Schema.Struct({
		title: Schema.String.check(Schema.isMinLength(1)).annotate({ default: "untitled" }),
		minutes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(5)),
		rate: Schema.Number.check(Schema.isLessThanOrEqualTo(1)),
		state: Schema.Literals(["open", "done"]),
		due: Schema.NullOr(Schema.Number),
		id: Schema.Union([Schema.Int, Schema.String]),
		tags: Schema.Array(Schema.String).check(Schema.isMaxLength(2)),
		byDay: Schema.Record(Schema.String, Schema.Boolean),
	});
	assert.equal(
		signatureOf(made),
		'Struct(title:String{minLength(1)},minutes:Number{int,greaterThanOrEqualTo(5)},rate:Number{lessThanOrEqualTo(1)},state:Literals(["open","done"]),due:NullOr(Number),id:Union(Number{int}|String),tags:Array(String){maxLength(2)},byDay:Record(Boolean))',
	);
	assert.deepEqual(made.makeDefault(), {
		title: "untitled",
		minutes: 5,
		rate: 0,
		state: "open",
		due: null,
		id: 0,
		tags: [],
		byDay: {},
	});
});

test("the checks Effect has under the same names: whole, finite, how many keys", () => {
	assert.equal(signatureOf(Schema.Finite), signatureOf(Schema.Number.check(Schema.isFinite())));
	assert.equal(signatureOf(Schema.Int), signatureOf(Schema.Number.check(Schema.isInt())));
	assert.ok(Schema.isFinite() instanceof schema.Finite);
	assert.ok(Schema.isInt() instanceof schema.Int);
	assert.equal(Schema.Finite.is(1.5), true);
	assert.equal(Schema.Finite.is(Number.POSITIVE_INFINITY), false);
	assert.equal(Schema.Finite.is(Number.NaN), false);
	assert.equal(Schema.Number.check(Schema.isInt()).is(1.5), false);
	const some = Schema.Record(Schema.String, Schema.Number).check(
		Schema.isMinProperties(1),
		Schema.isMaxProperties(2),
	);
	assert.equal(some.is({}), false);
	assert.equal(some.is({ a: 1 }), true);
	assert.equal(some.is({ a: 1, b: 2, c: 3 }), false);
});

test("a component: of a spec, of the spec a scope has under a name, or of any", () => {
	const counter = new ComponentSpec("Counter", {});
	const other = new ComponentSpec("Counter", {});
	assert.ok(Schema.Component(counter) instanceof ComponentType);
	assert.ok(Schema.Component() instanceof AnyComponentType);
	const named = Schema.Component("Counter");
	assert.ok(named instanceof NamedComponentType);
	assert.equal(signatureOf(named), "NamedComponent(Counter)");
	const app = new ComponentScope("app");
	app.registerComponent(counter);
	const editor = app.child("editor");
	editor.registerComponent(other);
	// What a scope makes under the name is one, and what another spec of that name isn't.
	assert.equal(named.is(app.make("Counter")), true);
	assert.equal(named.is(editor.make("Counter")), true);
	assert.equal(named.is(counter.make({}, editor)), false);
	assert.equal(named.is(new ComponentSpec("Timer", {}).make({}, app)), false);
	// The default is made by name in the scope the holder is made in: a scope swaps it.
	assert.equal(named.makeDefault(editor).constructor, other.make().constructor);
	assert.throws(() => named.makeDefault(), /No scope to make a Counter in/);
	// Made in no scope, a component is of the name its spec has.
	assert.equal(named.is(other.make()), true);
	assert.equal(named.is(3), false);
});

test("an interface's type", () => {
	const face = new Interface("Countable", {});
	assert.ok(Schema.Implements(face) instanceof ImplementsType);
	assert.equal(Schema.Implements(face).face, face);
});

test("a component, of a spec or of any, is narrowed and annotated as every type is", () => {
	const counter = new ComponentSpec("Counter", { fields: { count: Schema.Int } });
	for (const type of [Schema.Component(counter), Schema.Component()]) {
		const local = type.annotate({ "tutuca/sync": "local" });
		assert.equal(local.annotations["tutuca/sync"], "local");
		assert.equal(local.kind, type.kind);
		const never = type.check(Schema.makeFilter(() => false));
		assert.equal(never.is(counter.make()), false);
	}
	assert.equal(Schema.Component(counter).is(counter.make()), true);
	assert.equal(Schema.Component().is(counter.make()), true);
	assert.equal(signatureOf(Schema.Component(counter)), "Component(Counter)");
	const made = Schema.Component(counter).annotate({ default: null }).makeDefault();
	assert.equal(made, null);
	assert.throws(() => Schema.Component().makeDefault(), /has no default/);
});
