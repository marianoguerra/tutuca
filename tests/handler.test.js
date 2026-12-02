import assert from "node:assert/strict";
import { test } from "node:test";
import { MessageHandler } from "../src/handler.js";
import { FieldStep, Path } from "../src/path.js";
import { infoOf, isRecord, RecordSpec } from "../src/record.js";
import { NumberType, Type } from "../src/schema.js";

// A handler needs nothing of components: these are records, held in a field of another.
class RecordType extends Type {
	constructor(spec) {
		super();
		this.spec = spec;
	}
	is(value) {
		return isRecord(value);
	}
	makeDefault() {
		return this.spec.make();
	}
}

const counterSpec = new RecordSpec("Counter", { count: new NumberType() });
const doneSpec = new RecordSpec("Done", { final: new NumberType() });
const holderSpec = new RecordSpec("Holder", {
	held: new RecordType(counterSpec),
	other: new RecordType(counterSpec),
});
const atHeld = new Path([new FieldStep("held")]);

test("a handler runs its function on a draft of what is at the path", () => {
	const add = new MessageHandler((draft, args) => {
		draft.count += args.amount;
	});
	const counter = counterSpec.make({ count: 2 });
	const after = add.handle(counter, new Path(), { amount: 5 }, null);
	assert.equal(after.count, 7);
	assert.equal(counter.count, 2);
	assert.equal(infoOf(after), infoOf(counter));
});

test("deeper, it gives the root after: only what is on the way is another", () => {
	const inc = new MessageHandler((draft) => {
		draft.count += 1;
	});
	const holder = holderSpec.make({ held: counterSpec.make({ count: 3 }) });
	const after = inc.handle(holder, atHeld, {}, null);
	assert.equal(after.held.count, 4);
	assert.equal(after.other, holder.other);
	assert.ok(infoOf(after).sameAs(infoOf(holder)));
	assert.equal(holder.held.count, 3);
});

test("a function that changes nothing leaves the very same root", () => {
	const nothing = new MessageHandler(() => {});
	const itself = new MessageHandler((draft) => draft);
	const holder = holderSpec.make();
	assert.equal(nothing.handle(holder, atHeld, {}, null), holder);
	assert.equal(nothing.handle(holder, new Path(), {}, null), holder);
	assert.equal(itself.handle(holder, atHeld, {}, null), holder);
	assert.equal(itself.handle(holder, new Path(), {}, null), holder);
});

test("what the function returns takes the place: at the root, and deeper", () => {
	const finish = new MessageHandler((draft) => doneSpec.make({ final: draft.count }));
	const counter = counterSpec.make({ count: 3 });
	const done = finish.handle(counter, new Path(), {}, null);
	assert.ok(infoOf(done).isOf(doneSpec));
	assert.equal(done.final, 3);
	const holder = holderSpec.make({ held: counter });
	const after = finish.handle(holder, atHeld, {}, null);
	assert.ok(infoOf(after.held).isOf(doneSpec));
	assert.ok(Object.isFrozen(after.held));
});

test("what it returns is a record or nothing: anything else throws, and nothing is changed", () => {
	const slip = new MessageHandler((draft) => draft.count++);
	const holder = holderSpec.make({ held: counterSpec.make({ count: 3 }) });
	const refused = /A handler returns the component that takes this one's place, or nothing/;
	assert.throws(() => slip.handle(holder, atHeld, {}, null), refused);
	assert.throws(() => slip.handle(holder.held, new Path(), {}, null), refused);
	assert.equal(holder.held.count, 3);
});

test("the function gets the args and the context it was handed", () => {
	const seen = [];
	const tell = new MessageHandler((_draft, args, context) => {
		seen.push(args, context);
	});
	const args = { amount: 1 };
	const context = { told: true };
	tell.handle(counterSpec.make(), new Path(), args, context);
	assert.deepEqual(seen, [args, context]);
});
