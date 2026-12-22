import assert from "node:assert/strict";
import { test } from "node:test";
// biome-ignore lint/correctness/noUnresolvedImports: jsdom uses conditional exports that Node resolves.
import { JSDOM } from "jsdom";
import { ComponentScope, ComponentSpec } from "../src/component.js";
import { Host } from "../src/extra/host.js";
import { MemoLowering } from "../src/extra/lowering.js";
import { IdentityCache } from "../src/extra/tree-cache.js";
import { Path } from "../src/path.js";
import { Answerer, answer, app, pageTarget, waitWithTimeout } from "../src/porcelain/app.js";
import { component } from "../src/porcelain/component.js";
import { ask, message } from "../src/porcelain/message.js";
import { abstractPath } from "../src/porcelain/path.js";
import { Schema } from "../src/porcelain/schema.js";
import { html } from "../src/porcelain/tags.js";
import { field, send } from "../src/porcelain/view.js";
import { StringType } from "../src/schema.js";
import { DomTarget, Lowering } from "../src/target/dom.js";
import { TreeCache } from "../src/target.js";

const { div, span, button, ul, li } = html.tags;

const counter = component({
	name: "Counter",
	model: Schema.Struct({ count: Schema.Int, marks: Schema.Array(Schema.String) }),
}).make({
	on: {
		inc: (draft, _args, context) => {
			draft.count += 1;
			context.sendAt(abstractPath(), message("mark"));
		},
		mark: (draft) => {
			draft.marks.push(`at ${draft.count}`);
		},
	},
	view: div(
		span(field("count")),
		button({ "on:click": send("inc") }, "+"),
		ul(...["a", "b"].map((name) => li({ key: name }, name))),
	),
});

test("an app is a host and a DOM target joined: shown, and what happens arrives", () => {
	const { document } = new JSDOM('<div id="app"></div>').window;
	const container = document.getElementById("app");
	const turns = [];
	const records = [];
	const { host, target } = app({
		root: counter.make(),
		container,
		specs: [counter],
		requestTurn: (run) => turns.push(run),
	});
	host.listen((record) => records.push(String(record)));
	assert.ok(host instanceof Host);
	assert.ok(target instanceof DomTarget);
	assert.equal(container.querySelector("span").textContent, "0");
	// A key is the target's to read: it isn't written to the page.
	assert.equal(container.querySelector("ul").innerHTML, "<li>a</li><li>b</li>");
	const { MouseEvent } = document.defaultView;
	container.querySelector("button").dispatchEvent(new MouseEvent("click", { bubbles: true }));
	// The event and what it caused are done, and shown, at once: no turn is asked for.
	assert.equal(container.querySelector("span").textContent, "1");
	assert.deepEqual(host.root.marks, ["at 1"]);
	assert.equal(turns.length, 0);
	assert.deepEqual(records, [
		"#1 send inc at ·: handled",
		"#2 send mark at ·: handled",
		"settled (upTo: 2)",
	]);
});

test("stop: the host is stopped and the target detached, so nothing there is a message", () => {
	const { document } = new JSDOM('<div id="app"></div>').window;
	const container = document.getElementById("app");
	const shown = app({ root: counter.make(), container, specs: [counter], requestTurn: () => {} });
	shown.stop();
	assert.equal(shown.host.isStopped, true);
	assert.equal(shown.target.listenedTypes.size, 0);
	const { MouseEvent } = document.defaultView;
	container.querySelector("button").dispatchEvent(new MouseEvent("click", { bubbles: true }));
	assert.equal(shown.host.root.count, 0);
});

test("views gives the target the views of specs written without them", () => {
	const plain = new ComponentSpec("Plain", { fields: { text: new StringType() } });
	const { document } = new JSDOM('<div id="app"></div>').window;
	const container = document.getElementById("app");
	app({
		root: plain.make({ text: "hi" }),
		container,
		views: (target) => target.define(plain, { main: html.tags.p(field("text")) }),
		requestTurn: () => {},
	});
	assert.equal(container.innerHTML, "<p>hi</p>");
});

test("an app keeps what didn't change, unless it is told not to", () => {
	const make = (options) => {
		const { document } = new JSDOM('<div id="app"></div>').window;
		const container = document.getElementById("app");
		return app({ root: counter.make(), container, specs: [counter], ...options }).target;
	};
	const kept = make({});
	assert.ok(kept.cache instanceof IdentityCache);
	assert.ok(kept.lowering instanceof MemoLowering);
	assert.equal(kept.cache.misses, 1);
	const plain = make({ cache: false });
	assert.equal(plain.cache.constructor, TreeCache);
	assert.equal(plain.lowering.constructor, Lowering);
	assert.equal(plain.container.innerHTML, kept.container.innerHTML);
});

test("asks: who answers each ask, said in the scope the root was made in", async () => {
	const SaveJar = ask("jar/Save", { args: { cookies: Schema.Int }, success: Schema.Number });
	const jar = component({
		name: "Jar",
		model: Schema.Struct({ cookies: Schema.Int.annotate({ default: 3 }), at: Schema.Number }),
		uses: { save: SaveJar },
	}).make({
		on: { save: (draft, _args, ctx) => ctx.uses.save({ cookies: draft.cookies }) },
		answers: {
			save: {
				ok: (draft, at) => {
					draft.at = at;
				},
			},
		},
		view: span(field("at")),
	});
	const mount = (root, asks) => {
		const { document } = new JSDOM('<div id="app"></div>').window;
		const container = document.getElementById("app");
		return app({ root, container, specs: [jar], asks, requestTurn: () => {} });
	};
	const scope = new ComponentScope("app");
	scope.registerComponent(jar);
	const asked = [];
	const answerer = answer(SaveJar, ({ cookies }, { signal }) => {
		asked.push([cookies, signal instanceof AbortSignal]);
		return Promise.resolve(7);
	});
	assert.ok(answerer instanceof Answerer);
	const { host } = mount(scope.make("Jar"), [answerer]);
	// It is the scope's to say, and no more: said by hand, it is the same.
	assert.equal(scope.askHandlerFor(SaveJar), answerer.handler);
	host.send(new Path(), message("save"));
	host.turn();
	await Promise.resolve();
	host.turn();
	assert.deepEqual(asked, [[3, true]]);
	assert.equal(host.root.at, 7);
	// A scope further in may say another, which the outer one's doesn't replace.
	const inner = scope.child("inner");
	inner.registerAskHandler(SaveJar, () => 9);
	const within = mount(inner.make("Jar"), []);
	within.host.send(new Path(), message("save"));
	within.host.turn();
	assert.equal(within.host.root.at, 9);
	// A root made in no scope has nowhere to say who answers.
	assert.throws(
		() => mount(jar.make(), [answerer]),
		/asks are answered in the scope the root was made in/,
	);
	assert.doesNotThrow(() => mount(jar.make(), []));
	assert.throws(() => answer("jar/Save", () => 1), /answer takes an Ask/);
});

test("stop takes who answers out of the scope: another app can be made in it", () => {
	const Now = ask("now");
	const scope = new ComponentScope("app");
	scope.registerComponent(counter);
	const mount = (asks, options = {}) => {
		const { document } = new JSDOM('<div id="app"></div>').window;
		const container = document.getElementById("app");
		const root = scope.make("Counter");
		return app({ root, container, specs: [counter], asks, requestTurn: () => {}, ...options });
	};
	const [first, second] = [answer(Now, () => 1), answer(Now, () => 2)];
	const one = mount([first]);
	assert.throws(() => mount([second]), /already registered/, "one at a time");
	assert.equal(scope.askHandlerFor(Now), first.handler);
	one.stop();
	assert.equal(scope.askHandlerFor(Now), null);
	const two = mount([second]);
	one.stop();
	assert.equal(scope.askHandlerFor(Now), second.handler, "stopped again, it takes out nothing");
	two.stop();
	// One that couldn't be made, or said only in part, leaves nothing behind.
	const views = () => {
		throw new Error("no views");
	};
	assert.throws(() => mount([first], { views }), /no views/);
	assert.throws(() => mount([first, second]), /already registered/);
	assert.equal(scope.askHandlerFor(Now), null);
});

test("an ask's time limit passes with nothing said of how, and a target may be made alone", async () => {
	const Never = ask("never/Comes", { success: Schema.String });
	const waiting = component({
		name: "Waiting",
		model: Schema.Struct({ said: Schema.String }),
		uses: { never: Never },
	}).make({
		on: { go: (_draft, _args, ctx) => ctx.uses.never({}, { timeout: 1 }) },
		answers: {
			never: {
				timeout: (draft) => {
					draft.said = "too late";
				},
			},
		},
		view: span(field("said")),
	});
	const { document } = new JSDOM('<div id="app"></div>').window;
	const container = document.getElementById("app");
	const scope = new ComponentScope("app");
	scope.registerComponent(waiting);
	const shown = app({
		root: scope.make("Waiting", { said: "" }),
		container,
		specs: [waiting],
		asks: [answer(Never, () => new Promise(() => {}))],
	});
	shown.host.send(new Path(), message("go", {}));
	await new Promise((resolve) => setTimeout(resolve, 30));
	assert.equal(container.textContent, "too late");
	shown.stop();
	let isCalled = false;
	waitWithTimeout(1, () => {
		isCalled = true;
	})();
	await new Promise((resolve) => setTimeout(resolve, 10));
	assert.equal(isCalled, false, "given up, it doesn't call");
	assert.ok(pageTarget(container, { cache: false }).cache instanceof TreeCache);
	assert.ok(pageTarget(container).cache instanceof IdentityCache);
});
