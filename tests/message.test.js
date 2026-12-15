import assert from "node:assert/strict";
import { test } from "node:test";
import {
	AbstractMessage,
	EVENT_DEFAULTS,
	EventArg,
	EventContext,
	eventData,
	Message,
	Reaction,
	reactionTo,
} from "../src/message.js";

test("a message is a name and named arguments", () => {
	const message = new Message("add", { text: "milk" });
	assert.equal(message.name, "add");
	assert.deepEqual(message.args, { text: "milk" });
	assert.deepEqual(new Message("clear").args, {});
});

test("an abstract message evals to a message, in a context", () => {
	const abstract = new AbstractMessage("add", { text: new EventArg("value"), list: "shopping" });
	const message = abstract.resolve(new EventContext({ value: "milk", key: "Enter" }));
	assert.ok(message instanceof Message);
	assert.equal(message.name, "add");
	assert.deepEqual(message.args, { text: "milk", list: "shopping" });
});

test("the same abstract message evals again for another event", () => {
	const abstract = new AbstractMessage("add", { text: new EventArg("value") });
	assert.deepEqual(abstract.resolve(new EventContext({ value: "a" })).args, { text: "a" });
	assert.deepEqual(abstract.resolve(new EventContext({ value: "b" })).args, { text: "b" });
});

test("plain values, objects included, are kept as they are", () => {
	const point = { x: 1 };
	const message = new AbstractMessage("move", { to: point, n: null }).resolve(new EventContext({}));
	assert.equal(message.args.to, point);
	assert.equal(message.args.n, null);
});

test("anything with resolve(context) can be an argument", () => {
	class Now {
		resolve(context) {
			return context.clock;
		}
	}
	const message = new AbstractMessage("stamp", { at: new Now() }).resolve({ clock: 1234 });
	assert.deepEqual(message.args, { at: 1234 });
});

test("a reaction takes only the events it is for", () => {
	const add = new AbstractMessage("add", { text: new EventArg("value") });
	const onEnter = new Reaction(add, { key: "Enter", held: ["ctrl"], prevent: true });
	assert.equal(onEnter.takes({ key: "Enter", ctrl: true }), true);
	assert.equal(onEnter.takes({ key: "Enter", ctrl: false }), false);
	assert.equal(onEnter.takes({ key: "a", ctrl: true }), false);
	assert.equal(onEnter.prevent, true);
	assert.equal(onEnter.stop, false);
	assert.deepEqual(
		onEnter.resolve(new EventContext({ value: "milk" })),
		new Message("add", { text: "milk" }),
	);
	// Without a key or held keys it takes every event, as a message does.
	assert.equal(new Reaction(add).takes({}), true);
	assert.equal(add.takes({}), true);
});

test("reactionTo: the first of a message, a reaction or a list that takes the event, as a Reaction", () => {
	const add = new Reaction(new AbstractMessage("add"), { key: "Enter" });
	const cancel = new Reaction(new AbstractMessage("cancel"), { key: "Escape" });
	const any = new AbstractMessage("any");
	assert.equal(reactionTo([add, cancel], { key: "Escape" }), cancel);
	assert.equal(reactionTo([add, cancel], { key: "a" }), null);
	// A message alone comes back as the reaction that does nothing to the event.
	const found = reactionTo([add, any], { key: "a" });
	assert.ok(found instanceof Reaction);
	assert.equal(found.message, any);
	assert.deepEqual([found.key, found.prevent, found.stop], [null, false, false]);
	assert.equal(reactionTo(any, { key: "a" }).message, any);
	assert.equal(reactionTo(add, { key: "a" }), null);
	assert.equal(reactionTo(undefined, {}), null);
});

test("eventData: what a target says of an event, over what every event says", () => {
	assert.deepEqual(eventData({ type: "click", value: "x", ctrl: true, key: undefined, extra: 1 }), {
		...EVENT_DEFAULTS,
		type: "click",
		value: "x",
		ctrl: true,
		extra: 1,
	});
	assert.deepEqual(Object.keys(EVENT_DEFAULTS), [
		"type",
		"key",
		"ctrl",
		"alt",
		"shift",
		"meta",
		"value",
		"checked",
		"pointer",
		"rect",
		"drag",
	]);
	assert.ok(Object.isFrozen(EVENT_DEFAULTS));
});
