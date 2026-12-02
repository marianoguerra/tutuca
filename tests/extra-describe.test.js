import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentSpec as CoreComponentSpec } from "../src/component.js";
import { describe, fingerprintOf } from "../src/extra/describe.js";
import { Interface } from "../src/extra/interface.js";
import { signatureOf } from "../src/extra/schema.js";
import { MessageHandler } from "../src/handler.js";
import { component } from "../src/porcelain/component.js";
import { ask, messages } from "../src/porcelain/message.js";
import { Schema } from "../src/porcelain/schema.js";
import { uses } from "../src/porcelain/uses.js";
import { NumberType } from "../src/schema.js";

const Count = Schema.Struct({ many: Schema.Int });
const SaveJar = ask("jar/Save", { args: { cookies: Schema.Int }, success: Schema.Number });
const JarLike = new Interface("JarLike", {});
const jarOf = ({ model = {}, written = {} } = {}) =>
	component({
		name: "Jar",
		model: Schema.Struct({
			cookies: Schema.Int.annotate({ description: "How many are left", default: 3 }),
			...model,
		}),
		messages: messages({ Took: Count, Reset: {} }),
		notifies: { Emptied: {} },
		queries: { isEmpty: Schema.Boolean },
		uses: {
			save: SaveJar,
			log: uses.message("Logged", { text: Schema.String }),
			Lid: uses.component("Lid", { implements: JarLike, optional: true }),
			theme: uses.provided("theme", Schema.String),
		},
		implements: [JarLike],
		annotations: { title: "A jar", description: "It holds cookies" },
	}).make({
		queries: {
			get isEmpty() {
				return this.cookies === 0;
			},
		},
		invariants: { fits: (jar) => jar.cookies <= 6 },
		on: {
			Took: {
				run: (draft, { many }) => {
					draft.cookies -= many;
				},
				pure: true,
			},
			Reset: { run: () => {}, emits: { notify: ["Emptied"] } },
		},
		...written,
	});

test("describe: everything a spec says of itself, with no state", () => {
	const said = describe(jarOf());
	assert.equal(said.name, "Jar");
	assert.deepEqual(said.annotations, { title: "A jar", description: "It holds cookies" });
	assert.deepEqual(said.implements, [JarLike]);
	// The model: the type of each field, with what is said about it.
	assert.deepEqual(Object.keys(said.model), ["cookies"]);
	assert.equal(said.model.cookies.annotations.description, "How many are left");
	assert.deepEqual(
		said.messages.map(({ name, pure, replace, args, emits }) => [
			name,
			pure,
			replace,
			signatureOf(args),
			emits,
		]),
		[
			["Took", true, false, "Struct(many:Number{int})", null],
			["Reset", false, false, "Struct()", { notify: ["Emptied"] }],
		],
	);
	assert.deepEqual(said.notifies, ["Emptied"]);
	assert.equal(signatureOf(said.notifyTypes.Emptied), "Struct()");
	assert.deepEqual(
		said.queries.map(({ name, args, returns }) => [name, args, returns]),
		[["isEmpty", [], Schema.Boolean]],
	);
	assert.deepEqual(said.invariants, ["fits"]);
	// What it needs from others, as data.
	assert.deepEqual(
		said.uses.map(({ key, kind, name, optional }) => [key, kind, name, optional]),
		[
			["save", "ask", "jar/Save", false],
			["log", "message", "Logged", false],
			["Lid", "component", "Lid", true],
			["theme", "provided", "theme", false],
		],
	);
	const [save, log, lid, theme] = said.uses;
	assert.equal(signatureOf(save.args), "Struct(cookies:Number{int})");
	assert.deepEqual([save.success, save.error], [Schema.Number, null]);
	assert.equal(signatureOf(log.shape), "Struct(text:String)");
	assert.equal(lid.implements, JarLike);
	assert.equal(theme.type, Schema.String);
	assert.match(said.fingerprint, /^[0-9a-f]{8}$/);
});

test("describe takes component's spec too, which says less", () => {
	const spec = new CoreComponentSpec("Plain", {
		fields: { count: new NumberType() },
		queries: { double: () => 2 },
		on: { inc: new MessageHandler(() => {}) },
	});
	const said = describe(spec);
	assert.deepEqual(said.messages, [
		{ name: "inc", pure: false, replace: false, args: null, emits: null },
	]);
	assert.deepEqual(said.queries, [{ name: "double", args: null, returns: null }]);
	assert.deepEqual(
		[said.annotations, said.uses, said.invariants, said.notifies, said.implements],
		[{}, [], [], [], []],
	);
	assert.deepEqual(Object.keys(said.model), ["count"]);
});

test("fingerprintOf: the same for two specs that hold and take the same", () => {
	const print = fingerprintOf(jarOf());
	// Made again, and with what it does written otherwise: the same shape.
	assert.equal(fingerprintOf(jarOf()), print);
	assert.equal(fingerprintOf(jarOf({ written: { invariants: {} } })), print);
	assert.equal(describe(jarOf()).fingerprint, print);
	// Another field, another type of a field, another message: another shape.
	assert.notEqual(fingerprintOf(jarOf({ model: { note: Schema.String } })), print);
	assert.notEqual(fingerprintOf(jarOf({ model: { cookies: Schema.Number } })), print);
	const other = component({
		name: "Jar",
		model: Schema.Struct({ cookies: Schema.Int }),
		messages: { Took: Count },
	}).make({ on: { Took: () => {} } });
	assert.notEqual(fingerprintOf(other), print);
	// What is said about a field isn't part of it: its default, its description.
	const annotated = component({
		name: "Jar",
		model: Schema.Struct({ cookies: Schema.Int.annotate({ default: 9 }) }),
		messages: { Took: Count },
	}).make({ on: { Took: () => {} } });
	assert.equal(fingerprintOf(annotated), fingerprintOf(other));
});

test("describe: what a spec notifies with is what its answers may notify with too", () => {
	const said = describe(
		jarOf({
			written: {
				answers: { "jar/Save": { ok: { run: () => {}, emits: { notify: ["Saved"] } } } },
			},
		}),
	);
	assert.deepEqual(said.notifies, ["Emptied", "Saved"]);
});
