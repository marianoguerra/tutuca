import assert from "node:assert/strict";
import test from "node:test";
import { component, field, findInvalid, h, renderEach, send, t } from "../../src/tutuca.js";
import { setupHost } from "../helpers.js";

const Item = component({
	name: "Item",
	fields: { count: t.number() },
	view: h("button", { "on:click": send("inc") }, field("count")),
	on: {
		inc(next) {
			next.count = next.count > 0 ? "many" : next.count + 1;
		},
	},
});

const List = component({
	name: "List",
	fields: { items: t.array(t.component("Item")), title: t.string() },
	view: h("div", { "on:click": send("rename") }, renderEach(field("items"))),
	on: {
		rename(next) {
			next.title = 42;
			next.extra = true;
		},
	},
});

// The message issues of record, as { message, issues: [reason] }, pushed on reports.
const messageReports = (record, reports) => {
	const issues = record.issues.filter((i) => i.check === "message");
	if (issues.length > 0)
		reports.push({ message: issues[0].message, issues: issues.map((i) => i.reason) });
};

function setup(dev) {
	const reports = [];
	const onReport = (record) => {
		const issues = record.issues.filter((i) => i.check === "state");
		if (issues.length > 0) reports.push({ task: record.task ?? null, issues });
	};
	return { ...setupHost({ List, Item }, { dev, sync: true, onReport }), reports };
}

const summary = (issues) =>
	issues.map(({ path, component, reason }) => `${component} ${path.join(".")} ${reason}`);

test("findInvalid reports invalid and undeclared fields with their paths", () => {
	const { C } = setup(false);
	const list = C.List({ items: [C.Item(), C.Item()] });
	assert.deepEqual(findInvalid(list, null), []);
	const broken = Object.assign(
		C.List({ items: [C.Item(), Object.assign(C.Item(), { count: "x" })] }),
		{
			title: 1,
			extra: 2,
		},
	);
	assert.deepEqual(summary(findInvalid(broken, null)), [
		"List extra undeclared",
		"Item items.1.count invalid",
		"List title invalid",
	]);
});

test("findInvalid skips subtrees shared with the previous state", () => {
	const { C } = setup(false);
	const bad = Object.assign(C.Item(), { count: "x" });
	const prev = C.List({ items: [C.Item()] });
	prev.items.push(bad);
	const next = Object.assign(C.List(), { items: prev.items });
	assert.deepEqual(findInvalid(next, prev), []);
	assert.equal(findInvalid(next, null).length, 1);
});

test("dev mode checks the root on start and the state after each task", () => {
	const { host, rootNode, reports, C } = setup(true);
	host.start(C.List({ items: [C.Item(), C.Item()] }));
	assert.deepEqual(reports, []);
	const [first] = rootNode.querySelectorAll("button");
	first.click();
	assert.deepEqual(reports, []);
	first.click();
	assert.equal(reports.length, 1);
	assert.equal(reports[0].task.name, "inc");
	assert.deepEqual(summary(reports[0].issues), ["Item items.0.count invalid"]);
	// Only the changed item is walked, so the old issue isn't reported again with the new one.
	rootNode.querySelector("div").click();
	assert.equal(reports.length, 2);
	assert.equal(reports[1].task.name, "rename");
	assert.deepEqual(summary(reports[1].issues), ["List extra undeclared", "List title invalid"]);
	// Invalid states are reported, not rolled back.
	assert.equal(host.root.items[0].count, "many");
});

test("dev mode reports an invalid root on start, and nothing runs without dev", () => {
	const { C, ...on } = setup(true);
	const bad = Object.assign(C.Item(), { count: null });
	on.host.start(bad);
	assert.deepEqual(summary(on.reports[0].issues), ["Item count invalid"]);
	assert.equal(on.reports[0].task, null);
	const off = setup(false);
	off.host.start(bad);
	off.rootNode.querySelector("button").click();
	assert.deepEqual(off.reports, []);
});

const Picker = component({
	name: "Picker",
	fields: { items: t.array(t.component("Item"), { default: [] }), picked: t.number() },
	view: h(
		"div",
		{},
		h("p", { "on:click": send("pick", 1) }, "ok"),
		h("i", { "on:click": send("pick", "x") }, "bad arg"),
		h("b", { "on:click": send("pick", 99) }, "breaks post"),
		h("u", { "on:click": send("noisy") }, "emits"),
	),
	on: {
		pick: {
			args: [t.int()],
			pre: (prev) => prev.items.length > 0,
			post: (_prev, next, [n]) => next.picked === n && n < 10,
			run(next, [n]) {
				next.picked = n;
			},
		},
		noisy: {
			emits: { notify: ["picked"] },
			run(_next, _args, ctx) {
				ctx.notify("picked");
				ctx.notify("other");
				ctx.ask("load");
			},
		},
	},
});

test("dev mode reports messages that break their spec", () => {
	const reports = [];
	const onReport = (record) => messageReports(record, reports);
	const { host, rootNode, C } = setupHost({ Picker, Item }, { dev: true, sync: true, onReport });
	host.start(C.Picker({ items: [C.Item()] }));
	const click = (tag) => rootNode.querySelector(tag).click();
	click("p");
	assert.deepEqual(reports, []);
	click("i");
	click("b");
	click("u");
	assert.deepEqual(
		reports.map(({ message, issues }) => [message, issues]),
		[
			// Refused for its arg, it didn't run, so its post wasn't checked.
			["pick", ["arg:0"]],
			["pick", ["post"]],
			["noisy", ["emits:notify:other", "emits:ask:load"]],
		],
	);
	host.root = Object.assign(host.scope.components.Picker(), {});
	host.render();
	click("p");
	assert.deepEqual(reports.at(-1).issues, ["pre"]);
});

// A message whose args don't fit or whose pre doesn't hold isn't run, in dev mode or not: its
// task fails, nothing changes, and the reasons are on its record.
test("a message with a bad arg or a failing pre doesn't run", () => {
	for (const dev of [true, false]) {
		const reports = [];
		const onReport = (record) => messageReports(record, reports);
		const { host, rootNode, C } = setupHost({ Picker, Item }, { dev, sync: true, onReport });
		host.start(C.Picker({ items: [C.Item()], picked: 5 }));
		rootNode.querySelector("i").click();
		assert.equal(host.root.picked, 5);
		host.root = C.Picker({ picked: 5 });
		host.render();
		rootNode.querySelector("p").click();
		assert.equal(host.root.picked, 5);
		assert.deepEqual(
			reports.map(({ issues }) => issues),
			[["arg:0"], ["pre"]],
		);
	}
});

// An ask handler only answers: it reads the asker's context (its scope, to list the
// components it can make) but has nothing to send with, so a reply's contract counts what the
// reply's handler emits, and nothing else.
test("an ask handler reads the asker's context, can't send, and the reply's contract is its own", () => {
	const reports = [];
	const onReport = (record) => messageReports(record, reports);
	const Asker = component({
		name: "Asker",
		fields: { got: t.number() },
		view: h("p", { "on:click": send("go") }, "go"),
		on: {
			go: {
				emits: { ask: ["load"] },
				run(_next, _args, ctx) {
					ctx.ask("load", [6]);
				},
			},
		},
		answers: {
			load: {
				ok: {
					emits: {},
					run(next, [n]) {
						next.got = n;
					},
				},
			},
		},
	});
	const { host, rootNode, C } = setupHost({ Asker }, { dev: true, sync: true, onReport });
	const seen = [];
	host.scope.registerAskHandlers({
		load([n], ctx) {
			seen.push([
				ctx.scope === host.scope,
				ctx.path.isRootPath,
				typeof ctx.notify,
				Object.isFrozen(ctx),
			]);
			return n + 1;
		},
	});
	host.start(C.Asker());
	rootNode.querySelector("p").click();
	assert.deepEqual(seen, [[true, true, "undefined", true]]);
	assert.equal(host.root.got, 7);
	assert.deepEqual(reports, []);
});
