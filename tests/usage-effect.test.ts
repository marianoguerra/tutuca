// What a component written with Effect's schemas has inferred, and what its types refuse.
// tsc checks it against the declarations (npm run check:ts), and node runs it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Context, Effect, Layer, Schema } from "effect";
import { ComponentScope, type MessageOf } from "../src/component.js";
import { answer, app } from "../src/effect/app.js";
import { ask, component, messages, uses } from "../src/effect/component.js";
import { Component, toType } from "../src/effect/schema.js";
import { signatureOf } from "../src/extra/schema.js";
import { Path } from "../src/path.js";
import type { InstanceOf } from "../src/record.js";

// Whether two types are the same one: same<A, B>(true) compiles only when they are.
type Equal<A, B> =
	(<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const same = <A, B>(_proof: Equal<A, B>): void => {};

const Count = Schema.Struct({ many: Schema.Int.check(Schema.isGreaterThan(0)) });
const Msg = messages({ Took: Count, Baked: Count, Typed: { text: Schema.String } });
const SaveJar = ask("jar/Save", {
	args: Schema.Struct({ cookies: Schema.Int }),
	success: Schema.Struct({ at: Schema.Number }),
	error: Schema.Struct({ reason: Schema.String }),
});
const lidSpec = component({
	name: "Lid",
	model: Schema.Struct({ color: Schema.String }),
}).make({ view: (h, m) => h.i(m.color) });

const Jar = component({
	name: "Jar",
	model: Schema.Struct({
		cookies: Schema.Int.annotate({ description: "How many are left", default: 3 }),
		note: Schema.String,
		tags: Schema.Array(Schema.String),
		at: Schema.Struct({ x: Schema.Number }),
		lid: Component(lidSpec),
	}),
	messages: Msg,
	queries: { isEmpty: Schema.Boolean },
	uses: {
		save: SaveJar,
		log: uses.message("Logged", Schema.Struct({ text: Schema.String })),
		theme: uses.provided("theme", Schema.Literals(["light", "dark"]), { optional: true }),
	},
});
const jarSpec = Jar.make({
	queries: {
		get isEmpty(): boolean {
			return this.cookies === 0;
		},
	},
	on: {
		Took: {
			run: (draft, { many }, ctx) => {
				same<typeof many, number>(true);
				draft.cookies -= many;
				ctx.uses.save({ cookies: draft.cookies });
				ctx.notify(ctx.uses.log({ text: "took" }));
				same<typeof ctx.uses.theme, "light" | "dark" | null>(true);
				if (many > 100) {
					// @ts-expect-error cookies is a number
					ctx.uses.save({ cookies: "all" });
					// @ts-expect-error the declaration uses no such thing
					ctx.uses.sav({ cookies: 1 });
				}
			},
			pre: (jar, { many }) => jar.cookies >= many,
			why: "a jar gives no more cookies than it has",
		},
		Baked: (draft, { many }) => {
			draft.cookies += many;
		},
		Typed: (draft, { text }) => {
			same<typeof text, string>(true);
			draft.note = text;
		},
	},
	answers: {
		save: {
			ok: (draft, value) => {
				same<typeof value, { at: number }>(true);
				draft.note = `saved at ${value.at}`;
			},
			error: (draft, { reason }) => {
				same<typeof reason, string>(true);
				draft.note = `not saved: ${reason}`;
			},
		},
	},
	view: (h, m) => {
		same<ReturnType<(typeof m.cookies)["eval"]>, number>(true);
		same<ReturnType<(typeof m.at.x)["eval"]>, number>(true);
		const refused = () => {
			// @ts-expect-error the model has no cookeis
			m.cookeis;
		};
		same<typeof refused, () => void>(true);
		return h.section(
			h.p(m.cookies, " cookies"),
			h.ul(m.tags.each((tag) => h.li(tag))),
			h.button({ "on:click": Msg.Took({ many: 1 }) }, "Take 1"),
			h.input({ "on:input": Msg.Typed.with({ text: h.event.value }) }),
			h.span(m.note),
			m.lid.render(),
			h.if(m.isEmpty, h.b("none left")),
		);
	},
});

test("a component written with Effect's schemas has the types its schemas say", () => {
	type JarInstance = InstanceOf<typeof jarSpec>;
	same<JarInstance["cookies"], number>(true);
	same<JarInstance["tags"], string[]>(true);
	type JarMessage = MessageOf<typeof jarSpec>;
	same<JarMessage["name"], "Took" | "Baked" | "Typed">(true);
	same<Extract<JarMessage, { name: "Typed" }>["args"], { text: string }>(true);
	// What it holds and takes is what one written with Tutuca's own types does.
	assert.equal(signatureOf(jarSpec.fields.cookies), "Number{int}");
	const took = jarSpec.messages.Took;
	assert.ok(took !== null && took !== undefined);
	assert.equal(signatureOf(took), "Struct(many:Number{int,greaterThan(0)})");
	const said = jarSpec.fields.cookies as unknown as { annotations: { description: string } };
	assert.equal(said.annotations.description, "How many are left");
	assert.equal(jarSpec.make({ lid: lidSpec.make() }).cookies, 3);
	assert.equal(signatureOf(toType(Count)), "Struct(many:Number{int,greaterThan(0)})");
	// How far a field goes is a key Effect's annotations are told of: a level that isn't one
	// doesn't compile.
	Schema.String.annotate({ "tutuca/sync": "local" });
	// @ts-expect-error no such level
	Schema.String.annotate({ "tutuca/sync": "locl" });
	// @ts-expect-error many is a number
	assert.throws(() => Msg.Took({ many: "1" }));
	assert.throws(() =>
		// @ts-expect-error Typed isn't handled: every message the declaration says is
		Jar.make({ on: { Took: () => {}, Baked: () => {} } }),
	);
});

class Clock extends Context.Service<Clock, { now(): number }>()("Clock") {}

test("the asks a component uses are services a layer has to provide", async () => {
	const SaveLive = answer(
		SaveJar,
		Effect.gen(function* () {
			const clock = yield* Clock;
			return ({ cookies }: { cookies: number }) =>
				cookies === 0
					? Effect.fail({ reason: "empty" })
					: Effect.succeed({ at: clock.now() + cookies });
		}),
	);
	const layer = SaveLive.pipe(Layer.provide(Layer.succeed(Clock, { now: () => 100 })));
	const scope = new ComponentScope("app");
	scope.registerComponent(jarSpec);
	scope.registerComponent(lidSpec);
	// jsdom has no types here: it is imported by a name the types don't follow.
	const jsdom: string = "jsdom";
	const { JSDOM } = await import(jsdom);
	const mount = () => {
		const { document } = new JSDOM('<div id="app"></div>').window;
		const container = document.getElementById("app") as unknown as globalThis.Element;
		return { container, root: scope.make(jarSpec, { lid: lidSpec.make() }) };
	};
	const one = mount();
	const { host, stop } = app({
		root: one.root,
		container: one.container,
		specs: [jarSpec, lidSpec],
		layer,
		requestTurn: () => {},
	});
	host.send(new Path(), Msg.Took({ many: 1 }));
	host.turn();
	await new Promise((resolve) => setTimeout(resolve, 5));
	host.turn();
	assert.equal(host.root.note, "saved at 102");
	await stop();

	const refused = () => {
		const two = mount();
		// @ts-expect-error the jar uses jar/Save, and no layer provides it
		app({ root: two.root, container: two.container, specs: [jarSpec, lidSpec] });
		app({
			root: two.root,
			container: two.container,
			specs: [jarSpec, lidSpec],
			// @ts-expect-error the layer still needs a Clock
			layer: SaveLive,
		});
		// A component that uses no ask needs no layer.
		app({ root: lidSpec.make(), container: two.container, specs: [lidSpec] });
	};
	same<typeof refused, () => void>(true);
});
