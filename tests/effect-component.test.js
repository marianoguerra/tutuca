import assert from "node:assert/strict";
import { test } from "node:test";
import { Context, Schema } from "effect";
import { Ask } from "../src/ask.js";
import { ask, component, message, messages, typeOfShape, uses } from "../src/effect/component.js";
import { Component } from "../src/effect/schema.js";
import { ComponentSpec } from "../src/extra/component.js";
import { describe, fingerprintOf } from "../src/extra/describe.js";
import { lint } from "../src/extra/lint.js";
import { signatureOf } from "../src/extra/schema.js";
import { Levels } from "../src/extra/sync-plain.js";
import { TextTarget } from "../src/extra/to-html.js";
import { AskUse, MessageUse, ProvidedUse } from "../src/extra/uses.js";
import { Message } from "../src/message.js";
import * as plain from "../src/porcelain/component.js";
import * as plainMessage from "../src/porcelain/message.js";
import { Schema as Tutuca } from "../src/porcelain/schema.js";
import * as plainUses from "../src/porcelain/uses.js";

test("typeOfShape: a schema is its type, fields a struct of them, null not said", () => {
	assert.equal(
		signatureOf(typeOfShape(Schema.Struct({ many: Schema.Int }))),
		"Struct(many:Number{int})",
	);
	assert.equal(signatureOf(typeOfShape({ text: Schema.String })), "Struct(text:String)");
	assert.equal(signatureOf(typeOfShape({})), "Struct()");
	assert.equal(typeOfShape(null), null);
	// A Tutuca type is left as it is: the two mix.
	assert.equal(typeOfShape(Tutuca.String), Tutuca.String);
	assert.equal(
		signatureOf(typeOfShape({ at: Tutuca.Number, by: Schema.String })),
		"Struct(at:Number,by:String)",
	);
});

test("messages and message: porcelain's, of shapes that are schemas", () => {
	const Count = Schema.Struct({ many: Schema.Int.check(Schema.isGreaterThan(0)) });
	const Msg = messages({ Took: Count, Typed: { text: Schema.String }, Reset: {}, Loose: null });
	const took = Msg.Took({ many: 1 });
	assert.ok(took instanceof Message);
	assert.deepEqual([took.name, took.args], ["Took", { many: 1 }]);
	assert.equal(signatureOf(took.expects), "Struct(many:Number{int,greaterThan(0)})");
	assert.throws(
		() => Msg.Took({ many: 0 }),
		/Took takes Struct\(many:Number\{int,greaterThan\(0\)\}\)/,
	);
	assert.equal(Msg.Typed.with({ text: "a" }).name, "Typed");
	assert.deepEqual(Msg.Reset().args, {});
	assert.equal(Msg.Loose.shape, null);
	// A name and a shape, said apart.
	assert.deepEqual(message("Baked", Count, { many: 2 }).args, { many: 2 });
	assert.throws(() => message("Baked", Count, { many: "2" }), TypeError);
	assert.equal(message("removed", { id: 3 }).expects, null);
});

test("an ask of schemas is an ask, and something a layer provides", () => {
	const SaveJar = ask("jar/Save", {
		args: Schema.Struct({ cookies: Schema.Int }),
		success: Schema.Struct({ at: Schema.Number }),
		error: Schema.Struct({ reason: Schema.String }),
	});
	assert.ok(SaveJar instanceof Ask);
	assert.equal(signatureOf(SaveJar.args), "Struct(cookies:Number{int})");
	assert.equal(signatureOf(SaveJar.success), "Struct(at:Number)");
	assert.equal(signatureOf(SaveJar.error), "Struct(reason:String)");
	assert.equal(Context.isKey(SaveJar.service), true);
	assert.equal(SaveJar.service.key, "tutuca/ask/jar/Save");
	assert.deepEqual([ask("now").args, ask("now").success], [null, null]);
});

test("uses: porcelain's, of shapes and types that are schemas", () => {
	const log = uses.message("Logged", { text: Schema.String });
	assert.ok(log instanceof MessageUse);
	assert.equal(signatureOf(log.shape), "Struct(text:String)");
	const save = uses.ask("jar/Save", { args: { cookies: Schema.Int } }, { optional: true });
	assert.ok(save instanceof AskUse);
	assert.equal(save.optional, true);
	assert.notEqual(save.ask.service, undefined);
	const theme = uses.provided("theme", Schema.Literals(["light", "dark"]));
	assert.ok(theme instanceof ProvidedUse);
	assert.equal(signatureOf(theme.type), 'Literals(["light","dark"])');
	assert.equal(uses.component("Jar").name, "Jar");
});

// The same component, written with Tutuca's own Schema and with Effect's: `S` is one or the
// other, and `w` what is written with it.
const jarOf = (S, w) => {
	const Count = S.Struct({ many: S.Int.check(S.isGreaterThan(0)) });
	const Msg = w.messages({ Took: Count, Baked: Count, Typed: { text: S.String } });
	const SaveJar = w.ask("jar/Save", {
		args: S.Struct({ cookies: S.Int }),
		success: S.Struct({ at: S.Number }),
		error: S.Struct({ reason: S.String }),
	});
	const Jar = w.component({
		name: "Jar",
		model: S.Struct({
			cookies: S.Int.annotate({ description: "How many are left", default: 3 }),
			note: S.String,
			tags: S.Array(S.String),
		}),
		messages: Msg,
		notifies: w.messages({ Emptied: {} }),
		queries: { isEmpty: S.Boolean },
		uses: {
			save: SaveJar,
			log: w.uses.message("Logged", S.Struct({ text: S.String })),
			theme: w.uses.provided("theme", S.Literals(["light", "dark"]), { optional: true }),
		},
		annotations: { title: "A jar" },
	});
	return Jar.make({
		queries: {
			get isEmpty() {
				return this.cookies === 0;
			},
		},
		invariants: {
			fits() {
				return this.cookies <= 6;
			},
		},
		on: {
			Took: {
				run: (draft, { many }, ctx) => {
					draft.cookies -= many;
					ctx.uses.save({ cookies: draft.cookies });
				},
				pre: (jar, { many }) => jar.cookies >= many,
				why: "a jar gives no more cookies than it has",
			},
			Baked: (draft, { many }) => {
				draft.cookies += many;
			},
			Typed: (draft, { text }) => {
				draft.note = text;
			},
		},
		answers: {
			save: {
				ok: (draft, { at }) => {
					draft.note = `saved at ${at}`;
				},
			},
		},
		view: (h, m) =>
			h.section(
				h.p({ class: "cookies" }, m.cookies, " cookies"),
				h.ul(m.tags.each((tag) => h.li(tag))),
				h.button({ "on:click": Msg.Took({ many: 1 }) }, "Take 1"),
				h.input({ "on:input": Msg.Typed.with({ text: h.event.value }) }),
				h.if(m.isEmpty, h.span("none left")),
			),
	});
};
const tutucaJar = () => jarOf(Tutuca, { ...plain, ...plainMessage, uses: plainUses.uses });
const effectJar = () => jarOf(Schema, { component, messages, ask, uses });

test("the same component written with either Schema is the same component", () => {
	const [ours, theirs] = [tutucaJar(), effectJar()];
	assert.ok(theirs instanceof ComponentSpec);
	// What each says of itself, by the signatures of its types.
	const said = (spec) => {
		const { model, messages: taken, notifyTypes, queries, uses: used, ...rest } = describe(spec);
		const type = (of) => (of === null ? null : signatureOf(of));
		return {
			...rest,
			model: Object.entries(model).map(([name, of]) => [name, signatureOf(of), of.annotations]),
			messages: taken.map((message) => ({ ...message, args: type(message.args) })),
			notifyTypes: Object.entries(notifyTypes).map(([name, of]) => [name, type(of)]),
			queries: queries.map((query) => ({ ...query, returns: type(query.returns) })),
			uses: used.map(({ args, success, error, shape, type: of, ...use }) => ({
				...use,
				types: [args, success, error, shape, of].map((one) => (one ? signatureOf(one) : null)),
			})),
		};
	};
	assert.deepEqual(said(theirs), said(ours));
	assert.equal(fingerprintOf(theirs), fingerprintOf(ours));
	// It starts the same, shows the same, and lint finds nothing in either.
	const shown = (spec) => {
		const target = plain.defineViews(new TextTarget("dom"), spec);
		target.render(spec.make({ tags: ["a"] }));
		return target.text;
	};
	assert.equal(shown(theirs), shown(ours));
	assert.equal(
		shown(theirs),
		'<section><p class="cookies">3 cookies</p><ul><li>a</li></ul><button>Take 1</button><input></input></section>',
	);
	for (const spec of [ours, theirs])
		assert.deepEqual(lint(plain.defineViews(new TextTarget("dom"), spec)).map(String), []);
});

test("a model is a struct whose fields are all there, and may hold a component", () => {
	assert.throws(
		() => component({ name: "X", model: Schema.Struct({ a: Schema.optional(Schema.String) }) }),
		/X: its model is a Schema.Struct whose fields are all there/,
	);
	assert.throws(
		() => component({ name: "X", model: Schema.String }),
		/X: its model is a Schema.Struct/,
	);
	const lidSpec = component({ name: "Lid", model: Schema.Struct({ color: Schema.String }) }).make();
	const jarSpec = component({
		name: "Jar",
		model: Schema.Struct({ lid: Component(lidSpec), lids: Schema.Array(Component(lidSpec)) }),
	}).make({ view: (h, m) => h.div(m.lid.render(), m.lids.renderEach()) });
	assert.equal(jarSpec.make().lid.color, "");
	assert.equal(signatureOf(jarSpec.fields.lids), "Array(Component(Lid))");
});

test("how far a field goes is said on its schema, as on a Tutuca type", () => {
	const written = (S, w) =>
		w
			.component({
				name: "Note",
				model: S.Struct({
					text: S.String,
					draft: S.String.annotate({ "tutuca/sync": "local" }),
					editing: S.Boolean.annotate({ "tutuca/sync": "none" }),
				}),
			})
			.make();
	const levels = new Levels();
	for (const spec of [written(Tutuca, plain), written(Schema, { component })])
		assert.deepEqual(
			["text", "draft", "editing"].map((field) => levels.of(spec, field)),
			["shared", "local", "none"],
		);
});
