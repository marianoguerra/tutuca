import assert from "node:assert/strict";
import { test } from "node:test";
import { Ask } from "../src/ask.js";
import { ComponentScope } from "../src/component.js";
import { watch } from "../src/extra/component.js";
import { Interface } from "../src/extra/interface.js";
import { signatureOf } from "../src/extra/schema.js";
import { AskUse, ComponentUse, MessageUse, ProvidedUse, unmetUses } from "../src/extra/uses.js";
import { Host } from "../src/host.js";
import { Path } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { ask, message, messages } from "../src/porcelain/message.js";
import { Schema } from "../src/porcelain/schema.js";
import { toUse, uses } from "../src/porcelain/uses.js";

test("each gives the use extra/uses has for it", () => {
	const logged = uses.message("Logged", { text: Schema.String });
	assert.ok(logged instanceof MessageUse);
	assert.equal(signatureOf(logged.shape), "Struct(text:String)");
	assert.equal(uses.message("Any").shape, null);
	const save = uses.ask("jar/Save", { args: { cookies: Schema.Int }, success: Schema.Number });
	assert.ok(save instanceof AskUse);
	assert.equal(save.ask.name, "jar/Save");
	assert.equal(signatureOf(save.ask.args), "Struct(cookies:Number{int})");
	assert.equal(save.ask.success, Schema.Number);
	assert.equal(save.ask.error, null);
	const face = new Interface("JarLike", {});
	const jar = uses.component("Jar", { implements: face, optional: true });
	assert.ok(jar instanceof ComponentUse);
	assert.deepEqual([jar.name, jar.implements, jar.optional], ["Jar", face, true]);
	const theme = uses.provided("theme", Schema.Literals(["light", "dark"]));
	assert.ok(theme instanceof ProvidedUse);
	assert.equal(theme.optional, false);
});

test("an ask says the shape of what it is asked with and the types of what comes of it", () => {
	const save = ask("jar/Save", {
		args: { cookies: Schema.Int },
		success: Schema.Struct({ at: Schema.Number }),
		error: Schema.Struct({ reason: Schema.String }),
	});
	assert.ok(save instanceof Ask);
	assert.equal(signatureOf(save.args), "Struct(cookies:Number{int})");
	assert.equal(signatureOf(save.success), "Struct(at:Number)");
	assert.equal(signatureOf(save.error), "Struct(reason:String)");
	assert.deepEqual([ask("now").args, ask("now").success, ask("now").error], [null, null, null]);
});

test("toUse: a use is itself, an ask one that asks it, a message of messages one that sends it", () => {
	const save = ask("jar/Save");
	const Msg = messages({ Took: { many: Schema.Int } });
	const provided = uses.provided("theme");
	assert.equal(toUse(provided, "theme"), provided);
	assert.equal(toUse(save, "save").ask, save);
	const took = toUse(Msg.Took, "took");
	assert.ok(took instanceof MessageUse);
	assert.deepEqual([took.name, took.shape], ["Took", Msg.Took.shape]);
	assert.throws(() => toUse("jar/Save", "save"), /uses.save is a use, an ask or a message/);
});

test("a declaration says what it uses, and its handlers and answers read it by key", () => {
	const Count = Schema.Struct({ many: Schema.Int });
	const SaveJar = ask("jar/Save", {
		args: { cookies: Schema.Int },
		success: Schema.Struct({ at: Schema.Number }),
		error: Schema.Struct({ reason: Schema.String }),
	});
	const Jar = component({
		name: "Jar",
		model: Schema.Struct({ cookies: Schema.Int.annotate({ default: 3 }), saved: Schema.String }),
		messages: { Took: Count, Spoiled: {} },
		uses: {
			save: SaveJar,
			log: uses.message("Logged", { text: Schema.String }),
		},
	});
	const jarSpec = Jar.make({
		on: {
			Took: (draft, { many }, ctx) => {
				draft.cookies -= many;
				ctx.notify(ctx.uses.log({ text: `took ${many}` }));
				ctx.uses.save({ cookies: draft.cookies });
			},
			Spoiled: (_draft, _args, ctx) => ctx.uses.save({ cookies: "none" }),
		},
		// By the key of the ask the declaration uses.
		answers: {
			save: {
				ok: (draft, { at }) => {
					draft.saved = `at ${at}`;
				},
				error: (draft, { reason }) => {
					draft.saved = `not saved: ${reason}`;
				},
			},
		},
	});
	assert.equal(jarSpec.asks["jar/Save"], SaveJar);
	assert.ok(jarSpec.uses.save instanceof AskUse);
	assert.notEqual(jarSpec.answerHandlerFor("jar/Save", "ok"), null);
	const run = (answerer, send = message("Took", { many: 1 })) => {
		const scope = new ComponentScope("app");
		scope.registerComponent(jarSpec);
		assert.deepEqual(
			unmetUses(jarSpec, scope).map(({ key, problem }) => `${key}: ${problem}`),
			["save: nobody answers jar/Save"],
		);
		scope.registerAskHandler(SaveJar, answerer);
		assert.deepEqual(unmetUses(jarSpec, scope), []);
		const logged = [];
		const broken = [];
		const host = new Host(scope.make("Jar"), { on: { Logged: (args) => logged.push(args.text) } });
		watch(host, { broken: (error) => broken.push(error.message) });
		host.send(new Path(), send);
		host.turn();
		return { saved: host.root.saved, cookies: host.root.cookies, logged, broken };
	};
	assert.deepEqual(
		run(() => ({ at: 7 })),
		{ saved: "at 7", cookies: 2, logged: ["took 1"], broken: [] },
	);
	// An error is what the ask says an error is.
	const failed = run(() => {
		throw { reason: "full" };
	});
	assert.equal(failed.saved, "not saved: full");
	// What comes of it that isn't what the ask says is refused, and changes nothing.
	assert.deepEqual(
		run(() => ({ at: "seven" })),
		{ saved: "", cookies: 2, logged: ["took 1"], broken: ["Jar.jar/Save.ok: args"] },
	);
	// And so is asking with what it doesn't take.
	assert.deepEqual(run(() => ({ at: 7 }), message("Spoiled")).broken, [
		"Jar.Spoiled: emits:ask:jar/Save:args",
	]);
});
