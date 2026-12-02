import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentSpec as CoreComponentSpec } from "../src/component.js";
import { Change, ComponentSpec, PureChange, Query } from "../src/extra/component.js";
import { ImplementsType, Interface } from "../src/extra/interface.js";
import {
	ArrayType,
	MinLength,
	NoDefaultError,
	NumberType,
	StringType,
	StructType,
	signatureOf,
} from "../src/extra/schema.js";
import { MessageHandler } from "../src/handler.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";

const amountArgs = () => new StructType({ amount: new NumberType() });

const countable = new Interface("Countable", {
	pure: { add: amountArgs() },
	messages: { reset: null },
	queries: { total: { returns: new NumberType() }, plus: { args: [new NumberType()] } },
});

const sections = () => ({
	fields: { count: new NumberType() },
	queries: {
		total: new Query(
			function () {
				return this.count;
			},
			{ returns: new NumberType() },
		),
		plus: new Query(
			function (n) {
				return this.count + n;
			},
			{ args: [new NumberType()] },
		),
	},
	messages: { add: amountArgs(), reset: null },
	on: {
		add: new PureChange((draft, args) => {
			draft.count += args.amount;
		}),
		reset: new Change((draft) => {
			draft.count = 0;
		}),
	},
});

const counterSpec = new ComponentSpec("Counter", { ...sections(), implements: [countable] });

test("a spec that implements an interface lacks nothing of it", () => {
	assert.deepEqual(countable.problems(counterSpec), []);
	assert.deepEqual(counterSpec.implements, [countable]);
	assert.equal(String(countable), "Countable");
});

test("implementing is said: a component of a spec that says so", () => {
	assert.equal(countable.isImplementedBy(counterSpec.make()), true);
	// One that has everything and doesn't say so isn't one.
	const alikeSpec = new ComponentSpec("Alike", sections());
	assert.deepEqual(countable.problems(alikeSpec), []);
	assert.equal(countable.isImplementedBy(alikeSpec.make()), false);
	assert.equal(countable.isImplementedBy({ count: 1 }), false);
	assert.equal(countable.isImplementedBy(null), false);
});

test("problems: what a spec lacks, in words", () => {
	const lackingSpec = component({
		name: "Lacking",
		model: Schema.Struct({ count: new NumberType() }),
		messages: { add: new StructType({ by: new NumberType() }) },
	}).make({
		queries: {
			total: new Query(() => "many", { returns: new StringType() }),
			plus: new Query((n) => n, { args: [new StringType()] }),
		},
		on: {
			add: new Change((draft, args) => {
				draft.count += args.by;
			}),
		},
	});
	assert.deepEqual(countable.problems(lackingSpec), [
		"its message reset is missing (Countable)",
		"its message add isn't pure, Countable's is",
		"its message add takes Struct(by:Number), Countable's takes Struct(amount:Number)",
		"its query total gives String, Countable's gives Number",
		"its query plus takes (String), Countable's takes (Number)",
	]);
});

test("a component's own spec says no types: what an interface asks for of them is lacking", () => {
	const plainSpec = new CoreComponentSpec("Plain", {
		queries: { total: () => 1, plus: (n) => n },
		on: { add: new PureChange(() => {}), reset: new MessageHandler(() => {}) },
	});
	assert.deepEqual(countable.problems(plainSpec), [
		"its message add doesn't say its args, Countable's does",
		"its query total doesn't say what it gives, Countable's does",
		"its query plus takes (), Countable's takes (Number)",
	]);
	// An interface that asks for names alone is one it has.
	const named = new Interface("Named", { pure: { add: null }, queries: { total: {} } });
	assert.deepEqual(named.problems(plainSpec), []);
});

test("a spec is checked against what it says it implements, as it is made", () => {
	assert.throws(
		() => component({ name: "Empty", implements: [countable] }).make(),
		/Empty: its message reset is missing \(Countable\); its message add is missing/,
	);
});

test("ImplementsType: a field holding any component that implements it", () => {
	const type = new ImplementsType(countable);
	const counter = counterSpec.make({ count: 2 });
	assert.equal(type.is(counter), true);
	assert.equal(type.is(component({ name: "Other" }).make().make()), false);
	assert.equal(type.is(null), false);
	assert.throws(() => type.make(undefined), NoDefaultError);
	assert.equal(signatureOf(type), "Implements(Countable)");
	const boardSpec = component({
		name: "Board",
		model: Schema.Struct({ items: new ArrayType(type) }),
	}).make();
	assert.deepEqual(boardSpec.make({ items: [counter] }).items, [counter]);
	assert.deepEqual(boardSpec.make({ items: [counter, 3] }).items, []);
	assert.throws(() =>
		component({ name: "Pair", model: new StructType({ first: type }) })
			.make()
			.make(),
	);
});

test("notifies: what an interface says its components notify with, they say they may", () => {
	const closable = new Interface("Closable", { notifies: { closed: null } });
	const says = component({ name: "Panel", implements: [closable] }).make({
		on: {
			close: {
				run: (_draft, _args, context) => context.notify({ name: "closed", args: {} }),
				emits: { notify: ["closed"] },
			},
		},
	});
	assert.deepEqual(closable.problems(says), []);
	const silent = component({ name: "Quiet" }).make({ on: { close: () => {} } });
	assert.deepEqual(closable.problems(silent), [
		"it doesn't say it notifies closed, Closable's does",
	]);
});

test("notifies: the args an interface says, a spec says the same", () => {
	const idArgs = () => new StructType({ id: new NumberType() });
	const closable = new Interface("Closable", { notifies: { closed: idArgs(), moved: null } });
	const panel = (notifies) => new ComponentSpec("Panel", { notifies, implements: [] });
	assert.deepEqual(closable.problems(panel({ closed: idArgs(), moved: null })), []);
	assert.deepEqual(closable.problems(panel({ closed: null, moved: null })), [
		"it doesn't say the args it notifies closed with, Closable's does",
	]);
	assert.deepEqual(
		closable.problems(panel({ closed: new StructType({ id: new StringType() }), moved: null })),
		["it notifies closed with Struct(id:String), Closable's with Struct(id:Number)"],
	);
	assert.deepEqual(closable.problems(panel({ closed: idArgs() })), [
		"it doesn't say it notifies moved, Closable's does",
	]);
});

test("ImplementsType: what narrows it is part of its signature", () => {
	const face = new Interface("Closable");
	const any = new ImplementsType(face);
	assert.equal(signatureOf(any), "Implements(Closable)");
	assert.notEqual(signatureOf(any.check(new MinLength(1))), signatureOf(any));
});
