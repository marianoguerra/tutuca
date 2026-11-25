import assert from "node:assert/strict";
import test from "node:test";
import {
	$if,
	Address,
	component,
	DispatchPath,
	each,
	eventKey,
	eventProperty,
	Frame,
	field,
	HOST,
	Host,
	h,
	pushView,
	render,
	renderEach,
	renderIt,
	send,
	seqItem,
	Target,
	Task,
	t,
	targetValue,
	ViewNode,
	Walker,
	withBinds,
} from "../../src/tutuca.js";
import { dom, reportType, setupHost, unhandledNames } from "../helpers.js";

const setup = (specs) => setupHost(specs, { sync: true });

const actionNames = (spec, node) =>
	spec.eventBindings.get(node.eid).map((handler) => handler.action.name);

const recordVisits = (seen) =>
	new (class extends Walker {
		visit(node) {
			seen.push(node.constructor.name);
			super.visit(node);
		}
	})();

const Counter = component({
	name: "Counter",
	fields: { id: t.string(), count: t.number() },
	views: { main: h("button", { "on:click": send("inc") }, field("count")) },
	on: {
		inc(next) {
			next.count++;
		},
	},
});

test("the default walker walks parents first, attributes before children and handlers", () => {
	const v = h(
		"div",
		{ class: $if(field("on"), "a", "b"), "on:click": send("go", field("x")) },
		each(field("items"), withBinds("binds", pushView("compact", h("i", {}, field("t"))))),
	);
	const seen = [];
	recordVisits(seen).visit(v);
	assert.deepEqual(seen, [
		"ElementNode",
		"CondNode",
		"FieldNode",
		"ConstantNode",
		"ConstantNode",
		"EachNode",
		"FieldNode",
		"WithBindsNode",
		"PushViewNode",
		"ConstantNode",
		"ElementNode",
		"FieldNode",
		"SendNode",
		"FieldNode",
	]);
});

test("Walker reads children of custom nodes through childNodes", () => {
	class Listed extends ViewNode {
		constructor(child) {
			super();
			this.child = child;
		}
		childNodes() {
			return [this.child];
		}
	}
	class Opaque extends ViewNode {}
	const seen = [];
	recordVisits(seen).visit(h("p", {}, new Listed(new Opaque()), new Listed(field("name"))));
	assert.deepEqual(seen, ["ElementNode", "Listed", "Opaque", "Listed", "FieldNode"]);
});

test("elements with handlers get unique IDs, and the spec maps them without copying", () => {
	const source = h(
		"ul",
		{ "on:click": send("list") },
		h("li", { "on:click": send("a") }),
		h("li", {}),
		h("li", { "on:input": send("c"), "on:blur": send("d") }),
	);
	const [a, plain, cd] = source.children;
	assert.equal(plain.eid, null);
	assert.equal(new Set([source.eid, a.eid, cd.eid]).size, 3);
	const spec = component({ name: "C", view: source });
	assert.equal(spec.views.main, source);
	assert.deepEqual(actionNames(spec, source), ["list"]);
	assert.deepEqual(actionNames(spec, a), ["a"]);
	assert.deepEqual(actionNames(spec, cd), ["c", "d"]);
	assert.equal(spec.eventBindings.size, 3);
	assert.deepEqual(spec.eventTypes, new Set(["click", "input", "blur"]));
	assert.equal(spec.eventBindings.get(source.eid), source.bindings);
});

test("compilation collects handlers in attributes and children, not in action arguments", () => {
	const argument = h("b", { "on:click": send("argument") });
	const yes = h("i", { "on:click": send("yes") });
	const no = h("i", { "on:click": send("no") });
	const child = h("button", { "on:click": send("child") });
	const source = h(
		"div",
		{ "on:click": send("parent", argument), title: $if(true, yes, no) },
		child,
	);
	const spec = component({ name: "C", view: source });
	assert.deepEqual(
		[source, yes, no, child].map((node) => actionNames(spec, node)),
		[["parent"], ["yes"], ["no"], ["child"]],
	);
	assert.equal(spec.eventBindings.has(argument.eid), false);
});

test("shared templates keep one ID across views and components", () => {
	const shared = h("button", { "on:click": send("shared") });
	const spec = component({
		name: "A",
		views: {
			main: h("div", { "on:click": send("a") }, shared),
			compact: h("section", {}, shared),
		},
	});
	assert.deepEqual(actionNames(spec, shared), ["shared"]);
	assert.equal(spec.eventBindings.size, 2);
	const other = component({ name: "B", view: shared });
	assert.equal(other.eventBindings.size, 1);
});

test("rendering adds data-eid only to elements with handlers", () => {
	const view = h("div", {}, h("button", { "on:click": send("go") }), h("p", {}));
	const Root = component({ name: "Root", view });
	const { host, rootNode, C } = setup({ Root });
	host.start(C.Root());
	assert.equal(rootNode.querySelector("button").dataset.eid, String(view.children[0].eid));
	assert.equal(rootNode.querySelector("p").hasAttribute("data-eid"), false);
	assert.equal(rootNode.querySelector("div").hasAttribute("data-eid"), false);
});

test("a click runs the handler on a draft and re-renders the produced state", () => {
	const { host, rootNode, C } = setup({ Counter });
	const before = C.Counter();
	host.start(before);
	rootNode.querySelector("button").click();
	rootNode.querySelector("button").click();
	assert.equal(host.root.count, 2);
	assert.equal(before.count, 0);
	assert.ok(Object.isFrozen(host.root));
	assert.equal(rootNode.textContent, "2");
});

test("an element outside HTML and SVG routes its events too", () => {
	const Formula = component({
		name: "Formula",
		fields: { count: t.number() },
		views: { main: h("math", { "on:click": send("inc") }, h("mn", {}, field("count"))) },
		on: {
			inc(next) {
				next.count++;
			},
		},
	});
	const { host, rootNode, C, click } = setup({ Formula });
	host.start(C.Formula());
	click(rootNode.querySelector("mn"));
	assert.equal(host.root.count, 1);
});

test("eventProperty reads a property of the event: a custom event's detail", () => {
	const Stars = component({
		name: "Stars",
		fields: { stars: t.number() },
		views: { main: h("tw-stars", { "on:rated": send("rate", eventProperty("detail")) }) },
		on: {
			rate(next, [n]) {
				next.stars = n;
			},
		},
	});
	const { host, rootNode, C } = setup({ Stars });
	host.start(C.Stars());
	const el = rootNode.querySelector("tw-stars");
	el.dispatchEvent(
		new el.ownerDocument.defaultView.CustomEvent("rated", { detail: 4, bubbles: true }),
	);
	assert.equal(host.root.stars, 4);
});

test("a message with no handler, sent by an event or otherwise, is a no-op that's reported", () => {
	const Mute = component({
		name: "Mute",
		fields: { n: t.number() },
		views: { main: h("button", { "on:click": send("nope") }, "x") },
	});
	const reports = [];
	const { host, rootNode, C, click, failures, drain } = setupHost(
		{ Mute },
		{
			sync: true,
			onReport: (r) => reports.push(...unhandledNames(r).map((name) => ["unhandled", name])),
		},
	);
	host.start(C.Mute());
	const before = host.root;
	const warn = console.warn;
	console.warn = () => {};
	try {
		click(rootNode.querySelector("button"));
		const root = new DispatchPath();
		const task = new Task("missing", [], HOST, new Target(root), null);
		task.prepare(host.root);
		host.pushTask(task);
		drain();
	} finally {
		console.warn = warn;
	}
	assert.deepEqual(failures, []);
	assert.equal(host.root, before);
	assert.deepEqual(
		reports.filter(([type]) => type === "unhandled"),
		[
			["unhandled", "nope"],
			["unhandled", "missing"],
		],
	);
});

// A three-level tree: Leaf notifies "ping" through Middle (which has no handler) to Top.
const notifyTree = (topHandles) => {
	const Leaf = component({
		name: "Leaf",
		views: { main: h("button", { "on:click": send("go") }, "go") },
		on: {
			go(_next, _args, ctx) {
				ctx.notify("ping");
			},
		},
	});
	const Middle = component({
		name: "Middle",
		fields: { leaf: t.component("Leaf") },
		views: { main: render(field("leaf")) },
	});
	const Top = component({
		name: "Top",
		fields: { middle: t.component("Middle"), pings: t.number() },
		views: { main: render(field("middle")) },
		on: topHandles
			? {
					ping(next) {
						next.pings += 1;
					},
				}
			: {},
	});
	return { Leaf, Middle, Top };
};
const runNotify = (topHandles) => {
	const reports = [];
	const warnings = [];
	const { host, rootNode, C, click } = setupHost(notifyTree(topHandles), {
		sync: true,
		onReport: (r) => reports.push(...unhandledNames(r)),
	});
	host.start(C.Top());
	const warn = console.warn;
	console.warn = (...args) => warnings.push(args);
	try {
		click(rootNode.querySelector("button"));
	} finally {
		console.warn = warn;
	}
	return { host, reports, warnings };
};

test("a notification passes ancestors without a handler silently", () => {
	const { host, reports, warnings } = runNotify(true);
	assert.equal(host.root.pings, 1);
	assert.deepEqual(reports, []);
	assert.deepEqual(warnings, []);
});

test("a notification nobody handles is reported once, when it reaches the root", () => {
	const { reports, warnings } = runNotify(false);
	assert.deepEqual(reports, ["ping"]);
	assert.equal(warnings.length, 1);
});

test("a notification from the root goes nowhere, and is reported unhandled", () => {
	const Lonely = component({
		name: "Lonely",
		views: { main: h("button", { "on:click": send("go") }, "go") },
		on: {
			go(_next, _args, ctx) {
				ctx.notify("ping");
			},
		},
	});
	const reports = [];
	const { host, rootNode, C, click } = setupHost(
		{ Lonely },
		{ sync: true, onReport: (r) => reports.push(...unhandledNames(r)) },
	);
	host.start(C.Lonely());
	const warn = console.warn;
	console.warn = () => {};
	try {
		click(rootNode.querySelector("button"));
	} finally {
		console.warn = warn;
	}
	assert.deepEqual(reports, ["ping"]);
});

test("a notification's hops run back to back; what a hop sends waits until the bubble ends", () => {
	const seen = [];
	const Leaf = component({
		name: "Leaf",
		views: { main: h("button", { "on:click": send("go") }, "go") },
		on: {
			go(_next, _args, ctx) {
				ctx.notify("ping");
			},
		},
	});
	const Middle = component({
		name: "Middle",
		fields: { leaf: t.component("Leaf") },
		views: { main: render(field("leaf")) },
		on: {
			ping(_next, _args, ctx) {
				seen.push("middle");
				ctx.sendAt("echo", [], []);
			},
			echo() {
				seen.push("echo");
			},
		},
	});
	const Top = component({
		name: "Top",
		fields: { middle: t.component("Middle") },
		views: { main: render(field("middle")) },
		on: {
			ping() {
				seen.push("top");
			},
		},
	});
	const { host, rootNode, C, click } = setupHost({ Leaf, Middle, Top }, { sync: true });
	host.start(C.Top());
	click(rootNode.querySelector("button"));
	assert.deepEqual(seen, ["middle", "top", "echo"]);
});

test("a task whose address reaches no component is dropped and reported orphaned", () => {
	const { Leaf, Middle, Top } = notifyTree(true);
	const reports = [];
	const { host, C, failures, drain } = setupHost(
		{ Leaf, Middle, Top },
		{ sync: true, onReport: (r) => reports.push([reportType(r), String(r.to?.keyPath)]) },
	);
	host.start(C.Top());
	const gone = new Address(new DispatchPath([new Frame(["gone"], null, null, true)]), 1);
	const task = new Task("go", [], HOST, gone, null);
	host.pushTask(task);
	drain();
	assert.deepEqual(failures, []);
	assert.deepEqual(
		reports.filter(([type]) => type === "orphaned"),
		[["orphaned", ".gone"]],
	);
});

test("what went unhandled before a task failed is still reported", () => {
	const Boom = component({
		name: "Boom",
		views: { main: h("button", { "on:click": send("go") }, "go") },
		on: {
			go(_next, _args, ctx) {
				ctx.notify("ping");
				throw new Error("boom");
			},
		},
	});
	const reports = [];
	const { host, rootNode, C, click, failures } = setupHost(
		{ Boom },
		{
			sync: true,
			onReport: (r) => reports.push(...unhandledNames(r).map((name) => ["unhandled", name])),
		},
	);
	host.start(C.Boom());
	const warn = console.warn;
	console.warn = () => {};
	try {
		click(rootNode.querySelector("button"));
	} finally {
		console.warn = warn;
	}
	assert.equal(failures.length, 1);
	assert.deepEqual(
		reports.filter(([type]) => type === "unhandled"),
		[["unhandled", "ping"]],
	);
});

test("a stopped host drops the tasks that arrive after, such as an ask's late reply", () => {
	const { Leaf, Middle, Top } = notifyTree(true);
	const { host, C, failures, drain } = setupHost({ Leaf, Middle, Top }, { sync: true });
	host.start(C.Top());
	host.stop();
	const task = new Task("ping", [], HOST, new Address(new DispatchPath(), 1), null);
	host.pushTask(task);
	drain();
	assert.deepEqual(failures, []);
	assert.equal(host.tasks.length, 0);
});

test("an event the DOM can't route, as after a root replaced without rendering, is reported", () => {
	const { Leaf, Middle, Top } = notifyTree(true);
	const reports = [];
	const { host, rootNode, C } = setupHost(
		{ Leaf, Middle, Top },
		{ sync: true, onReport: (r) => reports.push(reportType(r)) },
	);
	host.start(C.Top());
	host.root = C.Leaf();
	rootNode
		.querySelector("button")
		.dispatchEvent(new rootNode.ownerDocument.defaultView.MouseEvent("click", { bubbles: true }));
	assert.ok(reports.includes("eventFailed"));
});

test("targetValue reads values and checkbox state", () => {
	const Form = component({
		name: "Form",
		fields: { name: t.string(), done: t.boolean() },
		view: h(
			"form",
			{},
			h("input", { value: field("name"), "on:input": send("setName", targetValue()) }),
			h("input", { type: "checkbox", "on:input": send("setDone", targetValue()) }),
		),
		on: {
			setName(next, [v]) {
				next.name = v;
			},
			setDone(next, [v]) {
				next.done = v;
			},
		},
	});
	const { host, rootNode, window, C } = setup({ Form });
	host.start(C.Form());
	const [text, check] = rootNode.querySelectorAll("input");
	text.value = "Ada";
	text.dispatchEvent(new window.Event("input", { bubbles: true }));
	check.checked = true;
	check.dispatchEvent(new window.Event("input", { bubbles: true }));
	assert.equal(host.root.name, "Ada");
	assert.equal(host.root.done, true);
});

test("a swap's return value replaces the component, root or not, its draft written or not", () => {
	const Reset = component({
		name: "Reset",
		fields: { count: t.number({ default: 5 }), keep: t.boolean() },
		view: h("button", { "on:click": send("reset") }),
		on: {
			reset: {
				swap: true,
				run(next) {
					next.count = 99;
					if (this.keep) return undefined;
					return Reset.make({ count: 0, keep: true });
				},
			},
			sneaky() {
				return Reset.make({ count: 1 });
			},
			junk: {
				swap: true,
				run() {
					return 42;
				},
			},
		},
	});
	const { host, rootNode, C, failures } = setup({ Reset });
	host.start(C.Reset());
	rootNode.querySelector("button").click();
	assert.equal(host.root.count, 0, "the root is replaced, what next had dropped");
	rootNode.querySelector("button").click();
	assert.equal(host.root.count, 99, "nothing returned keeps it, with what next has");
	assert.deepEqual(failures, []);
	host.send("sneaky", [], { now: true });
	host.send("junk", [], { now: true });
	assert.equal(host.root.count, 99, "a failed task changes nothing");
	assert.deepEqual(
		failures.map((e) => e.message),
		[
			"sneaky returned a value: a message that replaces its component says swap: true",
			"junk is a swap: it returns the component its own becomes, or nothing, not 42",
		],
	);
});

test("a throwing handler keeps the state and reports taskFailed", () => {
	const Bad = component({
		name: "Bad",
		fields: { count: t.number() },
		view: h("button", { "on:click": send("boom") }),
		on: {
			boom(next) {
				next.count = 10;
				throw new Error("boom");
			},
		},
	});
	const { host, rootNode, failures, C } = setup({ Bad });
	const root = C.Bad();
	host.start(root);
	rootNode.querySelector("button").click();
	assert.equal(host.root, root);
	assert.deepEqual(
		failures.map((e) => e.message),
		["boom"],
	);
});

test("only own message handlers run: an inherited name is unhandled", () => {
	const Root = component({ name: "Root", view: h("button", { "on:click": send("toString") }) });
	const unhandled = [];
	const onReport = (r) => unhandled.push(...unhandledNames(r));
	const { host, rootNode, failures, C } = setupHost({ Root }, { sync: true, onReport });
	const root = C.Root();
	host.start(root);
	const warn = console.warn;
	console.warn = () => {};
	try {
		rootNode.querySelector("button").click();
	} finally {
		console.warn = warn;
	}
	assert.equal(host.root, root);
	assert.deepEqual(failures, []);
	assert.deepEqual(unhandled, ["toString"]);
});

test("events on the host, unmanaged children and unknown IDs are ignored", () => {
	const { host, rootNode, C } = setup({ Counter });
	const root = C.Counter();
	host.start(root);
	rootNode.click();
	const unmanaged = rootNode.ownerDocument.createElement("button");
	rootNode.append(unmanaged);
	unmanaged.click();
	const button = rootNode.querySelector("button");
	for (const eid of ["-1", "1e9", String(Number.MAX_SAFE_INTEGER)]) {
		button.dataset.eid = eid;
		assert.doesNotThrow(() => host.handleEvent({ type: "click", target: button }));
	}
	assert.equal(host.root, root);
	assert.equal(host.tasks.length, 0);
});

test("look-alike meta comments from unmanaged DOM are skipped", () => {
	const { host, rootNode, C } = setup({ Counter });
	host.start(C.Counter());
	const button = rootNode.querySelector("button");
	const foreign = rootNode.ownerDocument.createComment('§{"t":"other"}§');
	button.before(foreign);
	button.click();
	assert.equal(host.root.count, 1);
	// The re-render matches past the foreign comment and leaves it in place.
	assert.equal(rootNode.querySelector("button").textContent, "1");
	assert.equal(foreign.parentNode, button.parentNode);
});

test("all views of one instance render together and route to it", () => {
	const Child = component({
		name: "Child",
		fields: { seen: t.array() },
		views: {
			compact: h("button", { "on:click": send("record", "compact") }, "compact"),
			main: h(
				"section",
				{ "on:click": send("record", "outer") },
				h(
					"button",
					{ "on:click": send("record", "main"), "on:input": send("record", "input") },
					"main",
				),
				h("i", { "on:input": send("record", "inner-input") }),
			),
		},
		on: {
			record(next, [name]) {
				next.seen.push(name);
			},
		},
	});
	const Root = component({
		name: "Root",
		fields: { child: t.component("Child") },
		view: h("div", {}, render(field("child")), render(field("child"), "compact")),
	});
	const { host, rootNode, window, C } = setup({ Root, Child });
	host.start(C.Root());
	const [main, compact] = rootNode.querySelectorAll("button");
	main.click();
	main.dispatchEvent(new window.Event("input", { bubbles: true }));
	compact.click();
	// Skip a nonmatching inner group, but still select the nearest matching group.
	rootNode.querySelector("i").click();
	assert.deepEqual(host.root.child.seen, ["main", "input", "compact", "outer"]);
});

for (const source of ["field", "seqItem"]) {
	test(`nested components route through ${source} with a pushed view`, () => {
		const Child = component({
			name: "Child",
			fields: { count: t.number() },
			views: {
				main: h("i", {}),
				compact: h("button", { "on:click": send("inc") }, h("span", {}, "increment")),
			},
			on: {
				inc(next) {
					next.count++;
				},
			},
		});
		const Panel = component({
			name: "Panel",
			fields: {
				child: t.component("Child"),
				items: t.array(),
				selected: t.number({ default: 1 }),
			},
			view: pushView(
				"compact",
				render(source === "field" ? field("child") : seqItem("items", "selected")),
			),
		});
		const Root = component({
			name: "Root",
			fields: { panel: t.component("Panel") },
			view: render(field("panel")),
		});
		const { host, rootNode, C } = setup({ Root, Panel, Child });
		const child = C.Child();
		host.start(C.Root({ panel: C.Panel({ child, items: [null, child] }) }));
		rootNode.querySelector("span").click();
		const panel = host.root.panel;
		assert.equal((source === "seqItem" ? panel.items[1] : panel.child).count, 1);
		assert.equal((source === "seqItem" ? panel.child : panel.items[1]).count, 0);
	});
}

for (const mode of ["renderEach", "renderIt", "deep renderIt"]) {
	test(`top-level ${mode} routes every item after keyed reorder`, () => {
		const child = mode === "renderIt" ? renderIt() : h("section", {}, h("article", {}, renderIt()));
		const Root = component({
			name: "Root",
			fields: { items: t.array() },
			loops: { byId: { key: (_key, item) => item.id } },
			view:
				mode === "renderEach"
					? renderEach(field("items"), "byId")
					: each(field("items"), child, "byId"),
		});
		const { host, rootNode, C } = setup({ Root, Counter });
		host.start(C.Root({ items: [C.Counter({ id: "a" }), C.Counter({ id: "b" })] }));
		const [a, b] = rootNode.querySelectorAll("button");
		a.click();
		b.click();
		host.root = C.Root({ items: [...host.root.items].reverse() });
		host.render();
		assert.deepEqual([...rootNode.querySelectorAll("button")], [b, a]);
		b.click();
		a.click();
		assert.deepEqual(
			host.root.items.map((item) => [item.id, item.count]),
			[
				["b", 2],
				["a", 2],
			],
		);
	});
}

test("renderIt stops event lookup at its view", () => {
	const Item = component({
		name: "Item",
		fields: { count: t.number() },
		view: h("div", {}, h("button", { "on:click": send("inc") }), h("i", {})),
		on: {
			inc(next) {
				next.count++;
			},
		},
	});
	const Root = component({
		name: "Root",
		fields: { items: t.array(), picked: t.number() },
		view: each(
			field("items"),
			h(
				"section",
				{ "on:click": send("pick") },
				renderIt(),
				h("button", { "on:click": send("pick") }),
			),
		),
		on: {
			pick(next) {
				next.picked++;
			},
		},
	});
	const { host, rootNode, C } = setup({ Root, Item });
	host.start(C.Root({ items: [C.Item()] }));
	const [child, sibling] = rootNode.querySelectorAll("button");
	child.click();
	rootNode.querySelector("i").click();
	assert.equal(host.root.items[0].count, 1);
	assert.equal(host.root.picked, 0);
	sibling.click();
	rootNode.querySelector("section").click();
	assert.equal(host.root.picked, 2);
});

test("a child-scope registration after startup adds only its event listeners", (ctx) => {
	const window = dom("");
	const rootNode = window.document.createElement("main");
	const host = new Host({ document: window.document, rootNode });
	const listeners = ctx.mock.method(rootNode, "addEventListener");
	const names = () => listeners.mock.calls.map(({ arguments: [name] }) => name);
	host.scope.register({
		Root: component({ name: "Root", view: h("i", { "on:click": send("x") }) }),
	});
	assert.deepEqual(names(), ["click"]);
	host.start(host.scope.components.Root());
	const Late = component({
		name: "Late",
		fields: { count: t.number() },
		view: h("button", { "on:dblclick": send("changed"), "on:click": send("changed") }),
		on: {
			changed(next) {
				next.count++;
			},
		},
	});
	const local = host.scope.enter("local");
	local.register({ Late });
	local.register({ Alias: Late });
	assert.deepEqual(names(), ["click", "dblclick"]);
	host.root = local.components.Late();
	host.render();
	rootNode.querySelector("button").dispatchEvent(new window.Event("dblclick", { bubbles: true }));
	assert.equal(host.root.count, 1);
});

test("targetValue reads the element with the handler, not the child that was clicked", () => {
	const Tabs = component({
		name: "Tabs",
		fields: { tab: t.string({ default: "a" }) },
		view: h(
			"button",
			{ value: "b", "on:click": send("setTab", targetValue()) },
			h("span", {}, "icon"),
			"label",
		),
		on: {
			setTab(next, [tab]) {
				next.tab = tab;
			},
		},
	});
	const { host, rootNode, window, failures, C } = setup({ Tabs });
	host.start(C.Tabs());
	rootNode.querySelector("span").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	assert.equal(host.root.tab, "b");
	assert.deepEqual(failures, []);
});

test("a render that throws is reported, and the host goes on", () => {
	const Boom = component({
		name: "Boom",
		fields: { n: t.number() },
		views: {
			main: h("button", { "on:click": send("inc") }, $if(field("n"), render(field("n")), "ok")),
		},
		on: {
			inc(next) {
				next.n++;
			},
		},
	});
	const reports = [];
	const { host, rootNode, C, click } = setupHost(
		{ Boom },
		{ sync: true, onReport: (r) => reports.push(reportType(r)) },
	);
	host.start(C.Boom());
	click(rootNode.querySelector("button"));
	assert.equal(host.root.n, 1);
	assert.ok(reports.includes("renderFailed"), reports.join());
});

test("an unknown event modifier throws as the view is built", () => {
	assert.throws(
		() => h("input", { "on:keydown+s": send("x") }),
		/Unknown event modifier s in on:keydown\+s \(one of enter, escape/,
	);
});

test("event modifiers match what tutuca-wasm's do", () => {
	const KeyBox = component({
		name: "KeyBox",
		fields: { log: t.array(t.string()) },
		view: h("input", {
			"on:keydown+enter+prevent": send("enter"),
			"on:keyup+ctrl+stop": send("ctrlUp"),
		}),
		on: {
			enter(next) {
				next.log.push("enter");
			},
			ctrlUp(next) {
				next.log.push("ctrlUp");
			},
		},
	});
	const { host, rootNode, C } = setup({ KeyBox });
	host.start(C.KeyBox());
	const input = rootNode.querySelector("input");
	const fire = (type, init) => {
		const e = new input.ownerDocument.defaultView.KeyboardEvent(type, {
			bubbles: true,
			cancelable: true,
			...init,
		});
		input.dispatchEvent(e);
		return e;
	};
	assert.equal(
		fire("keydown", { key: "a" }).defaultPrevented,
		false,
		"another key: not taken, not prevented",
	);
	assert.equal(fire("keydown", { key: "Enter" }).defaultPrevented, true);
	fire("keyup", { key: "x" });
	fire("keyup", { key: "x", ctrlKey: true });
	assert.deepEqual(host.root.log, ["enter", "ctrlUp"]);
});

test("ctx.preventDefault() prevents the event's default once the run is done, as it decides", () => {
	const Digits = component({
		name: "Digits",
		fields: { typed: t.string() },
		view: h("input", { "on:keydown": send("key", eventKey()) }),
		on: {
			key(next, [key], ctx) {
				if (!"0123456789".includes(key)) return;
				ctx.preventDefault();
				next.typed += key;
			},
		},
	});
	const { host, rootNode, C } = setup({ Digits });
	host.start(C.Digits());
	const input = rootNode.querySelector("input");
	const fire = (key) => {
		const e = new input.ownerDocument.defaultView.KeyboardEvent("keydown", {
			key,
			bubbles: true,
			cancelable: true,
		});
		input.dispatchEvent(e);
		return e.defaultPrevented;
	};
	assert.equal(fire("4"), true);
	assert.equal(fire("a"), false);
	assert.equal(host.root.typed, "4");
});
