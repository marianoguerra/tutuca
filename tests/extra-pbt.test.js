import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { ComponentScope, ComponentType } from "../src/component.js";
import { Interface } from "../src/extra/interface.js";
import { Arbitraries, componentPaths, MessageCommand, PropertyBroken } from "../src/extra/pbt.js";
import {
	ArrayType,
	Between,
	GreaterThanOrEqualTo,
	Int,
	LiteralsType,
	MaxLength,
	MinLength,
	NumberType,
	StringType,
	StructType,
} from "../src/extra/schema.js";
import { TextTarget } from "../src/extra/to-html.js";
import { EntryStep, IndexStep, KeyStep, Path } from "../src/path.js";
import { component, defineViews } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { html } from "../src/porcelain/tags.js";
import { send } from "../src/porcelain/view.js";
import { BooleanType } from "../src/schema.js";

const NAME = new StructType({ title: new StringType({ checks: [new MaxLength(20)] }) });

const todoSpec = component({
	name: "Todo",
	model: Schema.Struct({
		title: new StringType({ checks: [new MaxLength(20)] }),
		status: new LiteralsType(["todo", "done"]),
		done: new BooleanType(),
	}),
	messages: { rename: NAME, toggle: new StructType({}) },
}).make({
	invariants: { doneIsDone: (todo) => todo.done === (todo.status === "done") },
	on: {
		rename: {
			run: (draft, { title }) => {
				draft.title = title;
			},
		},
		toggle: {
			run: (draft) => {
				draft.done = !draft.done;
				draft.status = draft.done ? "done" : "todo";
			},
		},
	},
});
const listSpec = component({
	name: "List",
	model: Schema.Struct({
		todos: new ArrayType(new ComponentType(todoSpec), { checks: [new MaxLength(5)] }),
		picked: new NumberType({ checks: [new Int(), new GreaterThanOrEqualTo(0)] }),
	}),
	messages: {
		add: NAME,
		remove: new StructType({
			index: new NumberType({ checks: [new Int(), new Between({ minimum: 0, maximum: 5 })] }),
		}),
		pick: new StructType({}),
	},
}).make({
	on: {
		add: {
			run: (draft, { title }, context) => {
				if (draft.todos.length < 5) draft.todos.push(context.make("Todo", { title }));
			},
		},
		remove: {
			run: (draft, { index }) => {
				draft.todos.splice(index, 1);
			},
		},
		pick: {
			run: (draft, _args, context) => {
				draft.picked = Math.floor(context.random() * 10);
			},
		},
	},
});
const scope = new ComponentScope("app");
scope.registerComponent(todoSpec);
scope.registerComponent(listSpec);
const arbs = () => new Arbitraries({ fc, scope });
const runs = { numRuns: 40, seed: 7 };
// What fast-check found wrong: the error a property threw, under its own.
const failsWith = (pattern) => (error) =>
	pattern.test(String(error.cause?.message ?? error.message));

test("values are made as their types say", () => {
	const A = arbs();
	const cases = [
		[
			new StringType({ checks: [new MinLength(2), new MaxLength(3)] }),
			(v) => v.length >= 2 && v.length <= 3,
		],
		[
			new NumberType({ checks: [new Int(), new Between({ minimum: 1, maximum: 4 })] }),
			(v) => Number.isInteger(v) && v >= 1 && v <= 4,
		],
		[new LiteralsType(["a", "b"]), (v) => v === "a" || v === "b"],
		[new ArrayType(new BooleanType()), (v) => Array.isArray(v) && v.length <= 3],
	];
	for (const [type, check] of cases)
		for (const value of fc.sample(A.value(type), { numRuns: 30, seed: 1 }))
			assert.ok(check(value), `${JSON.stringify(value)}`);
});

test("instances are made in the scope, valid, with their invariants holding", () => {
	for (const list of fc.sample(arbs().instance(listSpec), { numRuns: 30, seed: 2 })) {
		assert.ok(list.todos.length <= 5);
		for (const todo of list.todos) assert.equal(todo.done, todo.status === "done");
	}
});

test("componentPaths: every component, with the path to it", () => {
	const list = listSpec.make(
		{ todos: [todoSpec.make({ title: "a" }), todoSpec.make({ title: "b" })] },
		scope,
	);
	const found = componentPaths(list);
	const at = (index) => new Path([new IndexStep("todos", index)]);
	assert.deepEqual(
		found.map(([path]) => String(path)),
		[new Path(), at(0), at(1)].map(String),
	);
	assert.equal(found[2][1].title, "b");
});

test("componentPaths: through maps and the plain data fields hold, to the component itself", () => {
	const boxSpec = component({
		name: "Box",
		model: Schema.Struct({
			byId: Schema.Record(Schema.String, new ComponentType(todoSpec)),
			nested: new ArrayType(new ArrayType(new ComponentType(todoSpec))),
		}),
	}).make({});
	const box = boxSpec.make(
		{
			byId: { a: todoSpec.make({ title: "a" }, scope) },
			nested: [[todoSpec.make({ title: "n" }, scope)]],
		},
		scope,
	);
	const found = componentPaths(box);
	assert.deepEqual(
		found.map(([path]) => String(path)),
		[
			new Path(),
			new Path([new KeyStep("byId", "a")]),
			new Path([new IndexStep("nested", 0), new EntryStep(0)]),
		].map(String),
	);
	for (const [path, value] of found) assert.equal(path.getIn(box), value);
});

test("a command goes to the nth component of its spec there is, or to none", () => {
	const list = listSpec.make({ todos: [todoSpec.make({ title: "a" })] }, scope);
	const command = new MessageCommand(todoSpec, "rename", 3, { title: "b" });
	assert.equal(command.sendIn(list).message.name, "rename");
	assert.equal(command.sendIn(listSpec.make({}, scope)), null);
	assert.equal(String(command), 'Todo#3.rename({"title":"b"})');
});

test("neverBreaks holds of components that keep what they say", () => {
	const A = arbs();
	fc.assert(A.neverBreaks(A.instance(listSpec)), runs);
});

test("neverBreaks finds a message that breaks an invariant, and says which", () => {
	const broken = component({
		name: "Todo",
		model: new StructType(todoSpec.fields),
		messages: todoSpec.messages,
	}).make({
		invariants: todoSpec.invariants,
		on: {
			...todoSpec.on,
			toggle: (draft) => {
				draft.done = !draft.done;
			},
		},
	});
	const other = new ComponentScope("app");
	other.registerComponent(broken);
	const A = new Arbitraries({ fc, scope: other });
	const root = fc.constant(null).map(() => broken.make({}, other));
	assert.throws(
		() => fc.assert(A.neverBreaks(root), runs),
		failsWith(/Todo#\d+\.toggle\(\{\}\) broke/),
	);
	assert.throws(
		() => A.run(broken.make({}, other), [new MessageCommand(broken, "toggle", 0, {})]),
		PropertyBroken,
	);
});

test("isDeterministic holds of handlers that read the world through their context", () => {
	const A = arbs();
	fc.assert(A.isDeterministic(A.instance(listSpec)), runs);
	const dice = component({
		name: "Dice",
		model: Schema.Struct({ rolled: new NumberType() }),
		messages: { roll: new StructType({}) },
	}).make({
		on: {
			roll: {
				run: (draft) => {
					draft.rolled = Math.random();
				},
			},
		},
	});
	const other = new ComponentScope("app");
	other.registerComponent(dice);
	const B = new Arbitraries({ fc, scope: other });
	const roots = fc.constant(null).map(() => dice.make({}, other));
	assert.throws(
		() => fc.assert(B.isDeterministic(roots, { maxCommands: 3 }), runs),
		failsWith(/Two runs made two roots/),
	);
});

test("messageArgs says the args a contract doesn't", () => {
	const counter = component({
		name: "Counter",
		model: Schema.Struct({ count: new NumberType() }),
	}).make({
		on: {
			add: (draft, { amount }) => {
				draft.count += amount;
			},
		},
	});
	const other = new ComponentScope("app");
	other.registerComponent(counter);
	assert.throws(() => new Arbitraries({ fc, scope: other }).command(), /No message/);
	const A = new Arbitraries({
		fc,
		scope: other,
		messageArgs: { Counter: { add: fc.record({ amount: fc.integer({ min: 0, max: 3 }) }) } },
	});
	const [command] = fc.sample(A.command(), { numRuns: 1, seed: 3 });
	assert.equal(command.name, "add");
});

test("a field of an interface holds an instance of a spec of the scope that implements it", () => {
	const Named = new Interface("Named", {});
	const tagSpec = component({
		name: "Tag",
		model: Schema.Struct({ title: Schema.String }),
		implements: [Named],
	}).make({});
	const holderSpec = component({
		name: "Holder",
		model: Schema.Struct({ named: Schema.Implements(Named) }),
	}).make({});
	const other = new ComponentScope("app");
	for (const spec of [todoSpec, tagSpec, holderSpec]) other.registerComponent(spec);
	const A = new Arbitraries({ fc, scope: other });
	for (const holder of fc.sample(A.value(Schema.Implements(Named)), { numRuns: 10, seed: 3 }))
		assert.ok(Named.isImplementedBy(holder));
	const Unmet = new Interface("Unmet", {});
	assert.throws(
		() => A.value(Schema.Implements(Unmet)),
		/No component of the scope implements Unmet/,
	);
});

test("run says what was wrong before any command, as the root's", () => {
	const badSpec = component({ name: "Bad", model: Schema.Struct({ kind: Schema.String }) }).make({
		renders: { text: html.tags.div({ on: { click: send("gone") } }) },
	});
	const target = defineViews(new TextTarget(), [badSpec]);
	assert.throws(
		() => arbs().run(badSpec.make(), [], { target }),
		(error) =>
			error instanceof PropertyBroken &&
			error.command === null &&
			/^The root broke:\n {2}error unknown-handler/.test(error.message),
	);
});
