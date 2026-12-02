import assert from "node:assert/strict";
import { test } from "node:test";
import { Ask } from "../src/ask.js";
import { NumberType, StringType, StructType, signatureOf } from "../src/extra/schema.js";
import { EventArg, Message } from "../src/message.js";
import { ask, message, messages, shapeOf, shapesOf } from "../src/porcelain/message.js";
import { Schema } from "../src/porcelain/schema.js";
import { Send } from "../src/view.js";

test("a message and an ask written short", () => {
	assert.deepEqual(message("removed", { id: 3 }), new Message("removed", { id: 3 }));
	assert.deepEqual(message("removed").args, {});
	assert.equal(message("removed", { id: 3 }).expects, null);
	assert.ok(ask("now") instanceof Ask);
	assert.equal(ask("now").name, "now");
});

test("a message is a name and a shape, each said apart from the other", () => {
	const Count = Schema.Struct({ many: Schema.Int.check(Schema.isGreaterThan(0)) });
	// One shape, under any name: the shape's own name is nowhere in the message.
	const took = message("Took", Count, { many: 1 });
	const baked = message("Baked", Count, { many: 2 });
	assert.deepEqual([took.name, took.args], ["Took", { many: 1 }]);
	assert.deepEqual([baked.name, baked.args], ["Baked", { many: 2 }]);
	// It remembers the shape it was made with, for whoever delivers it.
	assert.equal(took.expects, Count);
	// The args are checked against the shape as it is made.
	assert.throws(
		() => message("Took", Count, { many: 0 }),
		/Took takes Struct\(many:Number\{int,greaterThan\(0\)\}\), not \{"many":0\}/,
	);
	assert.throws(() => message("Took", Count, { many: "1" }), TypeError);
	assert.throws(() => message("Took", Count), TypeError);
	// A shape may be fields written out, and one that takes nothing is said with none.
	assert.deepEqual(message("Typed", { text: Schema.String }, { text: "a" }).args, { text: "a" });
	assert.throws(() => message("Typed", { text: Schema.String }, { text: 1 }), TypeError);
	assert.deepEqual(message("Reset", Schema.Struct({})).args, {});
});

test("shapeOf: a type is itself, fields a struct of them, null not said", () => {
	const type = new StructType({ id: new NumberType() });
	assert.equal(shapeOf(type), type);
	assert.equal(signatureOf(shapeOf({ id: new StringType() })), "Struct(id:String)");
	assert.equal(signatureOf(shapeOf({})), "Struct()");
	assert.equal(shapeOf(null), null);
});

test("messages: a function for each message of a side, by name", () => {
	const Count = Schema.Struct({ many: Schema.Int });
	const Msg = messages({ Took: Count, Baked: Count, Typed: { text: Schema.String }, Reset: {} });
	assert.deepEqual(Object.keys(Msg), ["Took", "Baked", "Typed", "Reset"]);
	assert.ok(Object.isFrozen(Msg));
	const took = Msg.Took({ many: 1 });
	assert.ok(took instanceof Message);
	assert.deepEqual([took.name, took.args, took.expects], ["Took", { many: 1 }, Count]);
	// The same shape under two names gives two messages.
	assert.equal(Msg.Baked({ many: 1 }).name, "Baked");
	assert.deepEqual(Msg.Reset().args, {});
	assert.throws(() => Msg.Took({ many: "1" }), /Took takes Struct\(many:Number\{int\}\)/);
	assert.throws(() => Msg.Reset({ now: true }), /Reset takes Struct\(\)/);
	// Each says its name and its shape.
	assert.equal(Msg.Took.name, "Took");
	assert.equal(Msg.Took.shape, Count);
	assert.equal(signatureOf(Msg.Typed.shape), "Struct(text:String)");
});

test("with: the send for a view, where some args are read as the event happens", () => {
	const Msg = messages({ Typed: { text: Schema.String }, Loose: null });
	const send = Msg.Typed.with({ text: new EventArg("value") });
	assert.ok(send instanceof Send);
	assert.equal(send.name, "Typed");
	assert.ok(send.args.text instanceof EventArg);
	assert.deepEqual(Msg.Typed.with().args, {});
	// A shape left null isn't said: its messages take any args.
	assert.equal(Msg.Loose.shape, null);
	assert.deepEqual(Msg.Loose({ any: "thing" }).args, { any: "thing" });
	assert.equal(Msg.Loose({ any: "thing" }).expects, null);
});

test("shapesOf: the shapes by name, of what messages gave or of shapes as it takes them", () => {
	const Count = Schema.Struct({ many: Schema.Int });
	const Msg = messages({ Took: Count, Reset: {} });
	assert.equal(shapesOf(Msg).Took, Count);
	assert.equal(signatureOf(shapesOf(Msg).Reset), "Struct()");
	const written = shapesOf({ Took: Count, Typed: { text: Schema.String }, Loose: null });
	assert.equal(written.Took, Count);
	assert.equal(signatureOf(written.Typed), "Struct(text:String)");
	assert.equal(written.Loose, null);
});
