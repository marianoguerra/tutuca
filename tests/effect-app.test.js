import assert from "node:assert/strict";
import { test } from "node:test";
import { Context, Effect, Layer, Schema } from "effect";
// biome-ignore lint/correctness/noUnresolvedImports: jsdom uses conditional exports that Node resolves.
import { JSDOM } from "jsdom";
import { ComponentScope } from "../src/component.js";
import { answer, answererOf, app, askedBy } from "../src/effect/app.js";
import { ask, component, messages } from "../src/effect/component.js";
import { watch } from "../src/extra/component.js";
import { Path } from "../src/path.js";
import { answer as plainAnswer } from "../src/porcelain/app.js";
import { ask as plainAsk } from "../src/porcelain/message.js";

const SaveJar = ask("jar/Save", {
	args: Schema.Struct({ cookies: Schema.Int }),
	success: Schema.Struct({ at: Schema.Number }),
	error: Schema.Struct({ reason: Schema.String }),
});
const Now = plainAsk("now");
const Msg = messages({ Saved: {}, GaveUp: {}, Hurried: {}, Asked: {} });
const jarSpec = component({
	name: "Jar",
	model: Schema.Struct({ cookies: Schema.Int.annotate({ default: 3 }), note: Schema.String }),
	messages: Msg,
	uses: { save: SaveJar, now: Now },
}).make({
	on: {
		Saved: (draft, _args, ctx) => ctx.uses.save({ cookies: draft.cookies }),
		GaveUp: (_draft, _args, ctx) => ctx.uses.save.cancel(),
		Hurried: (draft, _args, ctx) => ctx.uses.save({ cookies: draft.cookies }, { timeout: 10 }),
		Asked: (_draft, _args, ctx) => ctx.uses.now(),
	},
	answers: {
		save: {
			ok: (draft, { at }) => {
				draft.note = `saved at ${at}`;
			},
			error: (draft, error) => {
				draft.note = `not saved: ${error?.reason ?? error?.message ?? String(error)}`;
			},
			timeout: (draft, after) => {
				draft.note = `gave up after ${after}`;
			},
		},
		now: {
			ok: (draft, at) => {
				draft.note = `now ${at}`;
			},
		},
	},
	view: (h, m) => h.span(m.note),
});

const later = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));
// A page, an app on it, and what settles it: a turn, what was asked answered, another turn.
const mount = (options = {}, values = {}) => {
	const scope = options.scope ?? new ComponentScope("app");
	if (scope.find("components", "Jar") === null) scope.registerComponent(jarSpec);
	const { document } = new JSDOM('<div id="app"></div>').window;
	const container = document.getElementById("app");
	const waits = [];
	const made = app({
		root: scope.make("Jar", values),
		container,
		specs: [jarSpec],
		requestTurn: () => {},
		wait: (ms, run) => {
			const id = setTimeout(run, ms);
			waits.push(id);
			return () => clearTimeout(id);
		},
		...options.app,
	});
	const settle = async (ms) => {
		made.host.turn();
		await later(ms);
		made.host.turn();
		return made.host.root.note;
	};
	const send = (message) => made.host.send(new Path(), message);
	return { ...made, scope, container, settle, send };
};

test("answer: who answers an ask, as a layer that provides its service", () => {
	const given = answer(SaveJar, ({ cookies }) => Effect.succeed({ at: cookies }));
	assert.equal(Layer.isLayer(given), true);
	assert.equal(
		Layer.isLayer(
			answer(
				SaveJar,
				Effect.succeed(() => Effect.succeed({ at: 1 })),
			),
		),
		true,
	);
	// An ask that wasn't made here is no service.
	assert.throws(() => answer(Now, () => Effect.succeed(1)), /answer takes an ask made here/);
	assert.deepEqual(askedBy([jarSpec, [jarSpec]]), [SaveJar]);
});

test("an ask is answered by the service a layer provides, which may read other services", async () => {
	class Clock extends Context.Service()("Clock") {}
	const SaveLive = answer(
		SaveJar,
		Effect.gen(function* () {
			const clock = yield* Clock;
			return ({ cookies }) =>
				cookies === 0
					? Effect.fail({ reason: "empty" })
					: Effect.succeed({ at: clock.now() + cookies });
		}),
	);
	const layer = SaveLive.pipe(Layer.provide(Layer.succeed(Clock, { now: () => 100 })));
	const one = mount({ app: { layer } });
	one.send(Msg.Saved());
	assert.equal(await one.settle(), "saved at 103");
	assert.equal(one.container.innerHTML, "<span>saved at 103</span>");
	await one.stop();
	// What it failed with is what the ask says an error is: the error's handler gets it.
	const two = mount({ app: { layer } }, { cookies: 0 });
	two.send(Msg.Saved());
	assert.equal(await two.settle(), "not saved: empty");
	await two.stop();
});

test("what a service dies of isn't the error its ask says: it is said, and changes nothing", async () => {
	// A typed failure is the ask's `error`. A defect isn't: the answer is refused, with what was
	// thrown, to whoever checks the host; with no one, it is thrown out of the turn.
	const broken = [];
	const told = (made) => watch(made.host, { broken: (error) => broken.push(error.message) });
	const dies = mount({ app: { layer: answer(SaveJar, () => Effect.die(new Error("boom"))) } });
	told(dies);
	dies.send(Msg.Saved());
	assert.equal(await dies.settle(), "");
	assert.deepEqual(broken, ["Jar.jar/Save.error: args (Error: boom)"]);
	await dies.stop();
	// With no layer the service isn't there: it is said as the ask comes out, not as it mounts.
	broken.length = 0;
	const none = mount();
	told(none);
	none.send(Msg.Saved());
	assert.equal(await none.settle(), "");
	assert.equal(broken.length, 1);
	assert.match(broken[0], /^Jar\.jar\/Save\.error: args \(.*Service not found.*jar\/Save/);
	await none.stop();
	const loud = mount();
	loud.send(Msg.Saved());
	loud.host.turn();
	await later();
	assert.throws(() => loud.host.turn(), /Jar\.jar\/Save\.error: args/);
	await loud.stop();
});

test("giving an ask up, and its time limit, interrupt the service's fiber", async () => {
	const seen = [];
	const slow = answer(SaveJar, ({ cookies }) =>
		Effect.sleep("200 millis").pipe(
			Effect.as({ at: cookies }),
			Effect.onInterrupt(() => Effect.sync(() => seen.push("interrupted"))),
			Effect.ensuring(Effect.sync(() => seen.push("finalized"))),
		),
	);
	const one = mount({ app: { layer: slow } });
	one.send(Msg.Saved());
	one.host.turn();
	await later(5);
	one.send(Msg.GaveUp());
	assert.equal(await one.settle(20), "");
	assert.deepEqual(seen, ["interrupted", "finalized"]);
	await one.stop();
	// Past its time limit the ask comes out as a timeout, and the fiber is interrupted.
	seen.length = 0;
	const two = mount({ app: { layer: slow } });
	two.send(Msg.Hurried());
	assert.equal(await two.settle(40), "gave up after 10");
	assert.deepEqual(seen, ["interrupted", "finalized"]);
	await two.stop();
});

test("stop stops the host and disposes the runtime: what the layer acquired is released", async () => {
	const seen = [];
	const layer = Layer.effect(
		SaveJar.service,
		Effect.acquireRelease(
			Effect.sync(() => {
				seen.push("acquired");
				return ({ cookies }) => Effect.succeed({ at: cookies });
			}),
			() => Effect.sync(() => seen.push("released")),
		),
	);
	const one = mount({ app: { layer } });
	// A layer is built when first needed.
	assert.deepEqual(seen, []);
	one.send(Msg.Saved());
	assert.equal(await one.settle(), "saved at 3");
	assert.deepEqual(seen, ["acquired"]);
	await one.stop();
	assert.deepEqual(seen, ["acquired", "released"]);
	// And what `porcelain/app`'s stop does: the target hears nothing more.
	assert.equal(one.host.isStopped, true);
	assert.equal(one.target.listenedTypes.size, 0);
});

test("a plain answerer and a service sit side by side, and a scope's own is left to it", async () => {
	const layer = answer(SaveJar, ({ cookies }) => Effect.succeed({ at: cookies }));
	// One ask by a function, as porcelain/app takes it, and the other by the layer.
	const mixed = mount({ app: { layer, asks: [plainAnswer(Now, () => 7)] } });
	mixed.send(Msg.Asked());
	assert.equal(await mixed.settle(), "now 7");
	mixed.send(Msg.Saved());
	assert.equal(await mixed.settle(), "saved at 3");
	await mixed.stop();
	// A function given for an ask a service could answer answers it.
	const over = mount({ app: { layer, asks: [plainAnswer(SaveJar, () => ({ at: 99 }))] } });
	over.send(Msg.Saved());
	assert.equal(await over.settle(), "saved at 99");
	await over.stop();
	// And what the scope already says is left as it is.
	const scope = new ComponentScope("app");
	scope.registerAskHandler(SaveJar, () => ({ at: 42 }));
	const kept = mount({ scope, app: { layer } });
	kept.send(Msg.Saved());
	assert.equal(await kept.settle(), "saved at 42");
	await kept.stop();
});

test("answererOf: the function a scope takes, of a runtime that has the service", async () => {
	const { ManagedRuntime } = await import("effect");
	const runtime = ManagedRuntime.make(
		answer(SaveJar, ({ cookies }) =>
			cookies < 0 ? Effect.fail({ reason: "negative" }) : Effect.succeed({ at: cookies }),
		),
	);
	const answering = answererOf(runtime, SaveJar);
	const { signal } = new AbortController();
	assert.deepEqual(await answering({ cookies: 2 }, { signal }), { at: 2 });
	await assert.rejects(answering({ cookies: -1 }, { signal }), { reason: "negative" });
	await runtime.dispose();
});

test("started again in the same scope, it is answered by the services of its own run", async () => {
	const scope = new ComponentScope("app");
	const layer = answer(SaveJar, ({ cookies }) => Effect.succeed({ at: cookies }));
	for (let run = 0; run < 2; run++) {
		const one = mount({ scope, app: { layer } });
		one.send(Msg.Saved());
		assert.equal(await one.settle(), "saved at 3");
		await one.stop();
	}
});
