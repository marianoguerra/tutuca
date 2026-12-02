import assert from "node:assert/strict";
import { test } from "node:test";
import { Ask } from "../src/ask.js";
import { ComponentScope, ComponentType } from "../src/component.js";
import { Change, ComponentSpec, watch } from "../src/extra/component.js";
import { Interface } from "../src/extra/interface.js";
import { LiteralsType, NumberType, StringType, StructType } from "../src/extra/schema.js";
import {
	AskUse,
	ComponentUse,
	MessageUse,
	messageMaker,
	ProvidedUse,
	Use,
	unmetUses,
} from "../src/extra/uses.js";
import { Host } from "../src/host.js";
import { EventArg, Message } from "../src/message.js";
import { AbstractPath, FieldStep, Path } from "../src/path.js";
import { Send } from "../src/view.js";

const text = () => new StructType({ text: new StringType() });

test("messageMaker: the messages of a name and a shape, checked as they are made", () => {
	const shape = text();
	const logged = messageMaker("Logged", shape);
	assert.deepEqual([logged.name, logged.shape], ["Logged", shape]);
	const made = logged({ text: "hi" });
	assert.ok(made instanceof Message);
	assert.deepEqual([made.name, made.args, made.expects], ["Logged", { text: "hi" }, shape]);
	assert.throws(() => logged({ text: 3 }), /Logged takes Struct\(text:String\), not \{"text":3\}/);
	// For a view, the send, which keeps what is expected for the message it becomes.
	const send = logged.with({ text: new EventArg("value") });
	assert.ok(send instanceof Send);
	assert.equal(send.expects, shape);
	// Of no shape, it takes any args.
	assert.equal(messageMaker("Any", null)({ at: 1 }).expects, null);
});

test("a use says whether it is met in a scope", () => {
	const scope = new ComponentScope("app");
	const save = new Ask("jar/Save");
	const jarLike = new Interface("JarLike", { messages: { Took: null } });
	const jar = new ComponentSpec("Jar", { on: { Took: new Change(() => {}) } });
	const box = new ComponentSpec("Box", {});
	const shelf = new ComponentSpec("Shelf", {
		uses: {
			log: new MessageUse("Logged", text()),
			save: new AskUse(save),
			Jar: new ComponentUse("Jar", { implements: jarLike }),
			Box: new ComponentUse("Box", { implements: jarLike }),
			Lid: new ComponentUse("Lid", { optional: true }),
			theme: new ProvidedUse("theme", new LiteralsType(["light", "dark"])),
		},
	});
	scope.registerComponent(box);
	// A message is met anywhere, and what is provided is known only where the component is.
	assert.deepEqual(
		unmetUses(shelf, scope).map(({ key, problem }) => `${key}: ${problem}`),
		[
			"save: nobody answers jar/Save",
			"Jar: no component is named Jar",
			"Box: Box isn't a JarLike: its message Took is missing (JarLike)",
		],
	);
	// A scope gains what was missing: components arrive over time.
	scope.registerComponent(jar);
	scope.registerAskHandler(save, () => 1);
	assert.deepEqual(
		unmetUses(shelf, scope).map(({ key }) => key),
		["Box"],
	);
	// One that is optional may not be met, and is left out.
	assert.equal(shelf.uses.Lid.problemIn(scope), "no component is named Lid");
	assert.deepEqual(unmetUses(new ComponentSpec("Plain", {}), scope), []);
	assert.throws(() => new ComponentSpec("Bad", { uses: { save } }), /Bad: uses.save is a Use/);
	assert.throws(() => new Use().bind({}), /doesn't say what a handler gets/);
});

test("a handler reads what its component uses as context.uses", () => {
	const scope = new ComponentScope("app");
	const save = new Ask("jar/Save", { args: new StructType({ cookies: new NumberType() }) });
	const jar = new ComponentSpec("Jar", { fields: { cookies: new NumberType() } });
	scope.registerComponent(jar);
	const asked = [];
	scope.registerAskHandler(save, (args) => {
		asked.push(args);
		return "saved";
	});
	const got = {};
	const shelf = new ComponentSpec("Shelf", {
		uses: {
			log: new MessageUse("Logged", text()),
			save: new AskUse(save),
			Jar: new ComponentUse("Jar"),
			Lid: new ComponentUse("Lid", { optional: true }),
			Missing: new ComponentUse("Missing"),
			theme: new ProvidedUse("theme", new LiteralsType(["light", "dark"])),
			mood: new ProvidedUse("mood", null, { optional: true }),
		},
		answers: [],
		on: {
			go: new Change((_draft, _args, context) => {
				const { uses } = context;
				got.keys = Object.keys(uses);
				got.logged = uses.log({ text: "went" });
				context.notify(got.logged);
				uses.save({ cookies: 2 });
				got.jar = uses.Jar.make({ cookies: 5 }).cookies;
				got.jarSpec = uses.Jar.spec;
				got.lid = uses.Lid;
				got.theme = uses.theme;
				got.mood = uses.mood;
				try {
					uses.Missing;
				} catch (error) {
					got.missing = error.message;
				}
			}),
			wrong: new Change((_draft, _args, context) => context.uses.save({ cookies: "two" })),
		},
	});
	scope.registerComponent(shelf);
	// What is provided comes from above: a room provides the theme its shelf reads.
	const room = new ComponentSpec("Room", {
		fields: {
			theme: new StringType({ annotations: { default: "dark" } }),
			shelf: new ComponentType(shelf),
		},
		provides: { theme: new AbstractPath([new FieldStep("theme")]) },
	});
	scope.registerComponent(room);
	const atShelf = new Path([new FieldStep("shelf")]);
	const told = [];
	const host = new Host(scope.make(room), { on: { Logged: (args) => told.push(args) } });
	const broken = [];
	watch(host, { broken: (error) => broken.push(error.message) });
	host.send(atShelf, new Message("go"));
	host.turn();
	assert.deepEqual(got.keys, ["log", "save", "Jar", "Lid", "Missing", "theme", "mood"]);
	assert.deepEqual([got.logged.name, got.logged.args], ["Logged", { text: "went" }]);
	assert.deepEqual(told, [{ text: "went" }]);
	assert.deepEqual(asked, [{ cookies: 2 }]);
	assert.equal(got.jar, 5);
	assert.equal(got.jarSpec, jar);
	assert.equal(got.lid, null);
	assert.equal(got.theme, "dark");
	assert.equal(got.mood, null);
	assert.equal(got.missing, "uses Missing: no component is named Missing");
	// An ask its spec knows is asked with what the ask says it takes.
	host.send(atShelf, new Message("wrong"));
	host.turn();
	assert.deepEqual(broken, ["Shelf.wrong: emits:ask:jar/Save:args"]);
	assert.deepEqual(asked, [{ cookies: 2 }]);
});

test("what is provided is of the type a use expects, or it is refused as it is read", () => {
	const reads = (type, options) => {
		const reader = new ComponentSpec("Reader", {
			uses: { theme: new ProvidedUse("theme", type, options) },
			on: { read: new Change((_draft, _args, context) => context.uses.theme) },
		});
		const room = new ComponentSpec("Room", {
			fields: {
				theme: new StringType({ annotations: { default: "blue" } }),
				reader: new ComponentType(reader),
			},
			provides: { theme: new AbstractPath([new FieldStep("theme")]) },
		});
		const host = new Host(room.make());
		host.send(new Path([new FieldStep("reader")]), new Message("read"));
		return () => host.turn();
	};
	assert.throws(
		reads(new LiteralsType(["light", "dark"])),
		/uses theme: what is provided isn't a Literals\(\["light","dark"\]\)/,
	);
	assert.doesNotThrow(reads(new StringType()));
});
