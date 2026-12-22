import assert from "node:assert/strict";
import { test } from "node:test";
import { Answer, AnswerHandler, Ask } from "../src/ask.js";
import { ComponentType } from "../src/component.js";
import { Address, componentPathAt, deliverAnswer, deliverMessage } from "../src/deliver.js";
import { PureChange, Replace } from "../src/extra/component.js";
import { Message } from "../src/message.js";
import { FieldStep, IndexStep, Path } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { infoOf } from "../src/record.js";
import { ArrayType, NumberType, StringType, Type } from "../src/schema.js";

const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: new NumberType() }),
}).make({
	on: {
		inc: (draft) => {
			draft.count += 1;
		},
		add: (draft, args) => {
			draft.count += args.amount;
		},
		nothing: () => {},
		tell: (_draft, _args, context) => {
			context.told = true;
		},
	},
});
const listSpec = component({
	name: "Counters",
	model: Schema.Struct({
		title: new StringType(),
		counters: new ArrayType(new ComponentType(counterSpec)),
	}),
}).make({
	on: {
		rename: (draft, args) => {
			draft.title = args.title;
		},
	},
});
const makeList = () =>
	listSpec.make({ title: "Mine", counters: [counterSpec.make(), counterSpec.make({ count: 5 })] });

test("a message at the root's path changes the root", () => {
	const root = counterSpec.make();
	const delivery = deliverMessage(root, new Path(), new Message("add", { amount: 3 }), null);
	assert.equal(delivery.handled, true);
	assert.equal(delivery.root.count, 3);
	assert.equal(root.count, 0);
	assert.equal(infoOf(delivery.root), infoOf(root));
});

test("a message at a deeper path changes that component, and copies only the way to it", () => {
	const root = makeList();
	const path = new Path([new IndexStep("counters", 1)]);
	const { root: after, handled } = deliverMessage(root, path, new Message("inc"), null);
	assert.equal(handled, true);
	assert.equal(after.counters[1].count, 6);
	assert.equal(root.counters[1].count, 5);
	assert.notEqual(after, root);
	assert.notEqual(after.counters, root.counters);
	assert.equal(after.counters[0], root.counters[0]);
	assert.equal(infoOf(after), infoOf(root));
	assert.equal(infoOf(after.counters[1]), infoOf(root.counters[1]));
	assert.equal(Object.isFrozen(after.counters[1]), true);
});

test("the same message name means what each component says", () => {
	const root = makeList();
	const { root: after } = deliverMessage(
		root,
		new Path(),
		new Message("rename", { title: "Ours" }),
		null,
	);
	assert.equal(after.title, "Ours");
	assert.equal(after.counters, root.counters);
});

test("no handler, or no component at the path: nothing is handled and the root is the same", () => {
	const root = makeList();
	const unknown = deliverMessage(root, new Path(), new Message("inc"), null);
	assert.equal(unknown.handled, false);
	assert.equal(unknown.root, root);
	const noComponent = deliverMessage(
		root,
		new Path([new FieldStep("title")]),
		new Message("inc"),
		null,
	);
	assert.equal(noComponent.handled, false);
	const gone = deliverMessage(
		root,
		new Path([new IndexStep("counters", 9)]),
		new Message("inc"),
		null,
	);
	assert.equal(gone.handled, false);
	assert.equal(gone.root, root);
});

test("a handler that changes nothing is handled, and gives back the same root", () => {
	const root = makeList();
	const path = new Path([new IndexStep("counters", 0)]);
	const delivery = deliverMessage(root, path, new Message("nothing"), null);
	assert.equal(delivery.handled, true);
	assert.equal(delivery.root, root);
});

test("the context reaches the handler as it is", () => {
	const context = { told: false };
	deliverMessage(counterSpec.make(), new Path(), new Message("tell"), context);
	assert.equal(context.told, true);
});

test("a replace replaces the component where it is, at the root or deeper", () => {
	const offSpec = component({ name: "Off" }).make();
	const onSpec = component({ name: "On" }).make({
		on: { turnOff: new Replace(() => offSpec.make()), stay: new Replace((instance) => instance) },
	});
	const panelSpec = component({
		name: "Panel",
		model: Schema.Struct({ lights: new ArrayType(new ComponentType(onSpec)) }),
	}).make();

	const atRoot = deliverMessage(onSpec.make(), new Path(), new Message("turnOff"), null);
	assert.equal(infoOf(atRoot.root).isOf(offSpec), true);

	const panel = panelSpec.make({ lights: [onSpec.make(), onSpec.make()] });
	const path = new Path([new IndexStep("lights", 1)]);
	const { root: after } = deliverMessage(panel, path, new Message("turnOff"), null);
	assert.equal(infoOf(after.lights[1]).isOf(offSpec), true);
	assert.equal(after.lights[0], panel.lights[0]);
	assert.equal(infoOf(after), infoOf(panel));

	const stayed = deliverMessage(panel, path, new Message("stay"), null);
	assert.equal(stayed.handled, true);
	assert.equal(stayed.root, panel);
});

test("componentPathAt is the place itself, or the nearest component above it", () => {
	const root = makeList();
	const second = new Path([new IndexStep("counters", 1)]);
	assert.equal(componentPathAt(root, second), second);
	assert.equal(
		String(componentPathAt(root, second.concat(new Path([new FieldStep("count")])))),
		".counters[1]",
	);
	assert.equal(String(componentPathAt(root, new Path([new FieldStep("title")]))), "·");
	assert.equal(String(componentPathAt(root, new Path())), "·");
});

test("an answer is delivered to the handler for that ask coming out that way", () => {
	const askerSpec = component({
		name: "Asker",
		model: Schema.Struct({ price: new NumberType(), note: new StringType() }),
	}).make({
		answers: [
			new AnswerHandler(new Ask("price"), {
				ok: (draft, value) => {
					draft.price = value;
				},
				error: (draft, error) => {
					draft.note = error.message;
				},
			}),
		],
	});
	const holderSpec = component({
		name: "Holder",
		model: Schema.Struct({ askers: new ArrayType(new ComponentType(askerSpec)) }),
	}).make();
	const root = holderSpec.make({ askers: [askerSpec.make(), askerSpec.make()] });
	const path = new Path([new IndexStep("askers", 1)]);

	const ok = deliverAnswer(root, path, new Answer("price", "ok", 12), null);
	assert.equal(ok.handled, true);
	assert.equal(ok.root.askers[1].price, 12);
	assert.equal(ok.root.askers[0], root.askers[0]);

	const error = deliverAnswer(
		root,
		path,
		new Answer("price", "error", new Error("no price")),
		null,
	);
	assert.equal(error.root.askers[1].note, "no price");

	// No handler for that outcome, for that ask, or nothing there: nothing happens.
	for (const [askName, outcome, where] of [
		["price", "unhandled", path],
		["other", "ok", path],
		["price", "ok", new Path([new IndexStep("askers", 9)])],
	]) {
		const delivery = deliverAnswer(root, where, new Answer(askName, outcome, 1), null);
		assert.equal(delivery.handled, false);
		assert.equal(delivery.root, root);
	}
});

test("a pure change is delivered to as any other: the context isn't handed to it", () => {
	const seen = [];
	const pureSpec = component({
		name: "Tally",
		model: Schema.Struct({ count: new NumberType() }),
	}).make({
		on: {
			add: new PureChange((draft, args, context) => {
				seen.push(context);
				draft.count += args.amount;
			}),
		},
	});
	const holderSpec = component({
		name: "Holder",
		model: Schema.Struct({ tally: new ComponentType(pureSpec) }),
	}).make();
	const before = holderSpec.make();
	const context = { told: false };
	const path = new Path([new FieldStep("tally")]);
	const { root, handled } = deliverMessage(
		before,
		path,
		new Message("add", { amount: 2 }),
		context,
	);
	assert.equal(handled, true);
	assert.equal(root.tally.count, 2);
	assert.equal(before.tally.count, 0);
	assert.notEqual(seen[0], context);
	assert.equal(typeof seen[0].make, "function");
});

test("an address finds a component that moved, and none that is gone", () => {
	const leaf = component({ name: "Leaf", model: Schema.Struct({}) }).make({});
	// What a field of any type may hold: whatever it is given.
	class AnyType extends Type {
		is() {
			return true;
		}
		makeDefault() {
			return null;
		}
	}
	const holder = component({
		name: "Holder",
		model: Schema.Struct({ held: new AnyType() }),
	}).make({});
	const one = leaf.make();
	const address = Address.of(one, new Path());
	// Data that isn't plain isn't looked into: it may lead back to itself.
	const outside = new (class Outside {
		self = this;
	})();
	const places = [
		one,
		[leaf.make(), one],
		{ a: leaf.make(), b: one },
		[{ kept: { deep: [one] } }],
		[outside, null, 3, "text", holder.make({ held: [one] })],
	];
	for (const held of places) {
		const root = holder.make({ held });
		assert.equal(address.find(root).getIn(root), one);
	}
	assert.equal(address.find(holder.make({ held: [leaf.make(), outside] })), null);
});

test("an address looks nearest to where it was first, and once in each root", () => {
	class AnyType extends Type {
		is() {
			return true;
		}
		makeDefault() {
			return null;
		}
	}
	const leaf = component({ name: "Leaf", model: Schema.Struct({}) }).make({});
	const holder = component({
		name: "Holder",
		model: Schema.Struct({ aside: new AnyType(), held: new AnyType() }),
	}).make({});
	const one = leaf.make();
	let looks = 0;
	// Says when what is in it is looked at.
	const watched = (value) =>
		Object.defineProperty({}, "in", {
			enumerable: true,
			get() {
				looks += 1;
				return value;
			},
		});
	const at = (...steps) => new Path(steps);
	const address = new Address(at(new IndexStep("held", 1)), infoOf(one).id);

	// Beside where it was: nothing else is looked into, neither the other field nor its siblings.
	const sorted = holder.make({ aside: watched(one), held: [watched(null), leaf.make(), one] });
	looks = 0;
	assert.equal(address.find(sorted).equals(at(new IndexStep("held", 2))), true);
	assert.equal(looks, 0);

	// One that is in two places is found in the nearest, though the other comes first.
	const inner = holder.make({ aside: one, held: [] });
	const nested = holder.make({ aside: [one], held: inner });
	const deep = new Address(at(new FieldStep("held"), new IndexStep("held", 0)), infoOf(one).id);
	assert.equal(deep.find(nested).equals(at(new FieldStep("held"), new FieldStep("aside"))), true);

	// Gone: all is looked into, once, however many times the same root is asked of.
	const without = holder.make({ aside: watched(leaf.make()), held: [leaf.make()] });
	looks = 0;
	assert.equal(address.find(without), null);
	const once = looks;
	assert.equal(once > 0, true);
	assert.equal(address.find(without), null);
	assert.equal(looks, once);
	// Of another root it looks anew.
	assert.equal(address.find(sorted).getIn(sorted), one);
	assert.equal(address.find(null), null);

	// What is in many places is looked into once: these lead to the last in 2^40 ways.
	let shared = [leaf.make()];
	for (let i = 0; i < 40; i += 1) shared = [shared, shared];
	assert.equal(address.find(holder.make({ held: shared })), null);
});
