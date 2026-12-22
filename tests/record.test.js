import assert from "node:assert/strict";
import { test } from "node:test";
import { infoOf, isRecord, RecordInfo, RecordSpec, tutucaSym, update } from "../src/record.js";
import { ArrayType, NumberType, RecordType, StringType, Type } from "../src/schema.js";

const counterSpec = new RecordSpec(
	"Counter",
	{ count: new NumberType(), label: new StringType() },
	{
		get doubled() {
			return this.count * 2;
		},
		isAbove(limit) {
			return this.count > limit;
		},
	},
);

test("an instance is its fields, with defaults for what is missing or invalid", () => {
	const counter = counterSpec.make({ count: 3, label: 7 });
	assert.deepEqual(Object.keys(counter), ["count", "label"]);
	assert.equal(counter.count, 3);
	assert.equal(counter.label, "");
	const empty = counterSpec.make();
	assert.equal(empty.count, 0);
	assert.equal(empty.label, "");
});

test("methods are on the prototype", () => {
	const counter = counterSpec.make({ count: 3 });
	assert.equal(counter.doubled, 6);
	assert.equal(counter.isAbove(2), true);
	assert.equal(Object.hasOwn(counter, "isAbove"), false);
	assert.equal(Object.getPrototypeOf(counter), counterSpec.proto);
});

test("one symbol holds the instance info", () => {
	const a = counterSpec.make();
	const b = counterSpec.make();
	assert.deepEqual(Object.getOwnPropertySymbols(a), [tutucaSym]);
	assert.ok(infoOf(a) instanceof RecordInfo);
	assert.equal(infoOf(a).isOf(counterSpec), true);
	assert.equal(infoOf(a).specName, "Counter");
	assert.equal(infoOf(a).scope, null);
	assert.notEqual(infoOf(a).id, infoOf(b).id);
	assert.equal(infoOf(a).sameAs(infoOf(b)), false);
	assert.equal(isRecord(a), true);
	assert.equal(isRecord({ count: 0 }), false);
	assert.equal(isRecord(null), false);
});

test("instances are frozen", () => {
	const counter = counterSpec.make();
	assert.throws(() => {
		counter.count = 1;
	}, TypeError);
});

test("update gives a new instance with the same info, prototype and id", () => {
	const before = counterSpec.make({ count: 1 });
	const after = update(before, (draft) => {
		draft.count += 1;
	});
	assert.notEqual(after, before);
	assert.equal(before.count, 1);
	assert.equal(after.count, 2);
	assert.equal(after.doubled, 4);
	assert.equal(infoOf(after), infoOf(before));
	assert.equal(infoOf(after).sameAs(infoOf(before)), true);
	assert.deepEqual(Object.keys(after), ["count", "label"]);
	assert.equal(Object.isFrozen(after), true);
	assert.equal(infoOf(after).spec, counterSpec);
});

test("an update that changes nothing gives back the same instance", () => {
	const before = counterSpec.make({ count: 1 });
	assert.equal(
		update(before, () => {}),
		before,
	);
	assert.equal(
		update(before, (draft) => {
			draft.count = 1;
		}),
		before,
	);
});

test("update reaches into lists and maps, sharing what it leaves alone", () => {
	const boardSpec = new RecordSpec("Board", {
		names: new ArrayType(new StringType()),
		scores: new RecordType(new NumberType()),
	});
	const before = boardSpec.make({ names: ["ana"], scores: { ana: 1 } });
	const after = update(before, (draft) => {
		draft.scores.ana = 2;
	});
	assert.equal(after.scores.ana, 2);
	assert.equal(before.scores.ana, 1);
	assert.equal(after.names, before.names);
});

test("the info looks names up in the scope the instance was made in", () => {
	const scope = { find: (section, name) => (section === "asks" && name === "now" ? 42 : null) };
	assert.equal(infoOf(counterSpec.make({}, scope)).lookup("asks", "now"), 42);
	assert.equal(infoOf(counterSpec.make({}, scope)).lookup("asks", "other"), null);
	assert.equal(infoOf(counterSpec.make()).lookup("asks", "now"), null);
});

test("a name is a field or a method, not both", () => {
	assert.throws(() => new RecordSpec("Bad", { count: new NumberType() }, { count() {} }));
});

test("a field may be named as a method of Object.prototype", () => {
	const spec = new RecordSpec("Named", {
		toString: new NumberType(),
		constructor: new NumberType(),
	});
	assert.equal(spec.name, "Named");
});

test("what an instance is made with is frozen with it: whoever gave it can't change it after", () => {
	class Anything extends Type {
		is() {
			return true;
		}
	}
	const spec = new RecordSpec("Holder", { items: new ArrayType(new Anything()) });
	const given = [{ deep: [1] }];
	const instance = spec.make({ items: given });
	assert.throws(() => given.push(2), TypeError);
	assert.throws(() => given[0].deep.push(2), TypeError);
	const next = update(instance, (draft) => {
		draft.items.push(3);
	});
	assert.deepEqual(next.items, [{ deep: [1] }, 3]);
	// What has a class of its own is left as it is.
	const date = new Date(0);
	assert.equal(Object.isFrozen(spec.make({ items: [date] }).items[0]), false);
});
