// The same pure-tutuca modules in tutuca (JavaScript) and in tutuca-wasm: the same messages,
// sent to both, leave the same states and report the same problems (a failure, a broken pre or
// post, an invalid field, a broken invariant), and show the same page.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { componentModule } from "../../src/pure/module.js";
import { Driver, testEnv } from "../../src/testing/driver.js";
import { Scope, withEnv } from "../../src/tutuca.js";
import { dom } from "../../test/helpers.js";
import { createRuntime } from "../js/tutuca-wasm.js";

const corpus = new URL("../../spec/pure-tutuca/conformance/accept/", import.meta.url);
// A module by its name in the corpus, or by its path from the repository's root.
const urlOf = (name) =>
	name.includes("/")
		? new URL(`../../${name}.tutuca.ts`, import.meta.url)
		: new URL(`${name}.tutuca.ts`, corpus);
const read = (name) => readFileSync(urlOf(name), "utf8");
// The modules a module imports types from, beside it.
const resolverOf = (name) => (spec) => {
	try {
		return readFileSync(new URL(spec.endsWith(".ts") ? spec : `${spec}.ts`, urlOf(name)), "utf8");
	} catch {
		return null;
	}
};

// The page's host modules the corpus imports, with the implementations both sides get.
const PAGE = {
	words: {
		split: (text) => text.split(" "),
		count: (text, word) => text.split(" ").filter((w) => w === word).length,
		stats: (text) => {
			const words = text.split(" ").filter((w) => w !== "");
			const longest = words.reduce((a, w) => (w.length > a.length ? w : a), "");
			return words.length > 0
				? { words: words.length, longest, first: words[0] }
				: { words: 0, longest };
		},
		lie: () => 42,
		boom: () => {
			throw new Error("boom");
		},
	},
};
const hostModules = Object.entries(PAGE).map(([name, impls]) => ({
	...JSON.parse(readFileSync(new URL(`../../host/${name}.json`, corpus), "utf8")),
	impls,
}));

// What went wrong, in words both say: "failed", a message's issues, a state's "<field or
// component>: <reason>".
const jsIssues = (records) =>
	records.flatMap((r) => [
		...(r.error === undefined || r.error === null ? [] : ["failed"]),
		...r.issues.map((i) =>
			i.check === "state" ? `${i.field ?? i.component}: ${i.reason}` : i.reason,
		),
	]);
const wasmIssues = (reports) =>
	reports.flatMap((r) => [
		...(r.outcome === "failed" ? ["failed"] : []),
		...(r.issues ?? []).map((i) =>
			i.check === "state" ? `${i.field ?? i.component}: ${i.reason}` : i.reason,
		),
	]);

// What a page shows, with each element's event id renumbered by where it first appears: the
// ids only have to tell elements apart, and each runtime counts its own.
const shown = (node) => {
	const seen = new Map();
	return node.innerHTML.replace(/data-eid="(\d+)"/g, (_, id) => {
		if (!seen.has(id)) seen.set(id, seen.size);
		return `data-eid="${seen.get(id)}"`;
	});
};

async function sides(modules, type, fields, { asks = {} } = {}) {
	const scope = new Scope();
	const page = dom().document;
	const wasmNode = page.createElement("main");
	const wasm = await createRuntime({ env: testEnv(), document: page, rootNode: wasmNode, asks });
	scope.registerAskHandlers(asks);
	for (const name of modules) {
		const resolve = resolverOf(name);
		const r = componentModule(read(name), { hostModules, resolve });
		assert.deepEqual(
			r.diagnostics.map((d) => d.code),
			[],
			name,
		);
		scope.registerInterfaces(r.interfaces);
		scope.registerAskHandlers(r.askHandlers);
		scope.registerMetaSchemas(r.metaSchemas);
		scope.register(r.components);
		const loaded = await wasm.load(read(name), { hostModules, resolve, register: {} });
		assert.deepEqual(loaded.diagnostics, [], `${name} in tutuca-wasm`);
		assert.deepEqual(loaded.model, r.model, `${name}: one model`);
	}
	// The root is made with the env the Driver runs with, as tutuca-wasm makes it with its own.
	const env = testEnv();
	const root = withEnv(env, () => scope.make(type, fields));
	const js = new Driver({ root, env, document: dom().document });
	wasm.start(type, fields);
	wasm.mount();
	return {
		send(name, args = [], options = {}) {
			const jsBefore = js.reports.length;
			const wasmBefore = wasm.reports().length;
			js.send(name, args, options);
			wasm.send(name, args, options);
			return {
				js: jsIssues(js.problems.filter((r) => js.reports.indexOf(r) >= jsBefore)).sort(),
				wasm: wasmIssues(wasm.reports().slice(wasmBefore)).sort(),
				// What each failed task's error says, in order.
				errors: {
					js: js.reports
						.slice(jsBefore)
						.filter((r) => r.error != null)
						.map((r) => r.error?.message ?? String(r.error)),
					wasm: wasm
						.reports()
						.slice(wasmBefore)
						.filter((r) => r.error != null)
						.map((r) => r.error),
				},
			};
		},
		// An event on the nth element that has event bindings, in each page: with a value or a
		// checked when given, as typing or ticking leaves the element before the event.
		fire(n, type, { value, checked, ...init } = {}) {
			const jsBefore = js.reports.length;
			const wasmBefore = wasm.reports().length;
			for (const root of [js.rootNode, wasmNode]) {
				const node = root.querySelectorAll("[data-eid]")[n];
				assert.ok(node, `there is no element ${n} with event bindings`);
				if (value !== undefined) node.value = value;
				if (checked !== undefined) node.checked = checked;
				const { Event, KeyboardEvent } = node.ownerDocument.defaultView;
				const Kind = "key" in init ? KeyboardEvent : Event;
				node.dispatchEvent(new Kind(type, { bubbles: true, cancelable: true, ...init }));
			}
			return {
				js: jsIssues(js.problems.filter((r) => js.reports.indexOf(r) >= jsBefore)).sort(),
				wasm: wasmIssues(wasm.reports().slice(wasmBefore)).sort(),
			};
		},
		// Drags the nth element matching a selector onto the mth matching another, in each page,
		// firing the events a browser does.
		drag([from, n], [onto, m]) {
			const jsBefore = js.reports.length;
			const wasmBefore = wasm.reports().length;
			for (const root of [js.rootNode, wasmNode]) {
				const source = root.querySelectorAll(from)[n];
				const target = root.querySelectorAll(onto)[m];
				assert.ok(source && target, `there is ${from} ${n} and ${onto} ${m}`);
				const { Event } = root.ownerDocument.defaultView;
				const fire = (type, node) =>
					node.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
				fire("dragstart", source);
				for (const type of ["dragenter", "dragover", "drop"]) fire(type, target);
				fire("dragend", source);
			}
			return {
				js: jsIssues(js.problems.filter((r) => js.reports.indexOf(r) >= jsBefore)).sort(),
				wasm: wasmIssues(wasm.reports().slice(wasmBefore)).sort(),
			};
		},
		// Lets what was asked of the page be answered, in both.
		async idle() {
			await new Promise((done) => setTimeout(done, 0));
			js.drain();
			await wasm.idle();
		},
		roots: () => ({ js: js.rootNode, wasm: wasmNode }),
		js: () => JSON.parse(JSON.stringify(js.state)),
		wasm: () => wasm.state(),
		html: () => ({ js: shown(js.rootNode), wasm: shown(wasmNode) }),
		// The elements each page shows, in order: which a morph kept is what's still connected.
		elements: () => ({
			js: [...js.rootNode.querySelectorAll("*")],
			wasm: [...wasmNode.querySelectorAll("*")],
		}),
	};
}

// Sends each step to both sides, comparing after each.
async function walk(modules, type, fields, steps, options) {
	const s = await sides(modules, type, fields, options);
	assert.deepEqual(s.wasm(), s.js(), "made");
	assert.equal(s.html().wasm, s.html().js, "made: what the page shows");
	for (const [name, args, init] of steps) {
		const before = s.elements();
		// A step is a message (to the root, or where its { to } says), an event on an element (its
		// name a number), or a drag of one element onto another.
		const issues =
			typeof name === "number"
				? s.fire(name, args, init)
				: name === "drag"
					? s.drag(args, init)
					: s.send(name, args, init);
		await s.idle();
		const at = `after ${name}(${JSON.stringify(args ?? [])}${init ? ` ${JSON.stringify(init)}` : ""})`;
		assert.deepEqual(issues.wasm, issues.js, `${at}: what went wrong`);
		assert.deepEqual(s.wasm(), s.js(), at);
		assert.equal(s.html().wasm, s.html().js, `${at}: what the page shows`);
		const kept = (nodes) => nodes.map((n) => n.isConnected);
		assert.deepEqual(kept(before.wasm), kept(before.js), `${at}: the elements the page kept`);
	}
	return s;
}

describe("tutuca-wasm does what tutuca does", () => {
	test("counter: a pure message with Math.min, an argument, a notify, and a non-whole count", () =>
		walk(["counter"], "Counter", { count: 98 }, [
			["inc"],
			["inc"],
			["inc"],
			["bump", [-50]],
			["bump", [0]],
			["bump", [80]],
			["bump", [-60]],
			["bump", [0.5]],
		]));
	test("todo-list: trimming, an alias of a list item, splice from the end, a helper with for-of", () =>
		walk(["todo-list"], "PureTodoList", {}, [
			["setText", ["  milk "]],
			["add"],
			["setText", ["eggs"]],
			["add"],
			["setText", ["   "]],
			["add"],
			["toggle", [1]],
			["toggle", [7]],
			["toggle", [-1]],
			["remove", [-1]],
			["remove", [0]],
			["remove", [0]],
		]));
	test("gauge: a pre, a post and an invariant entry, each broken alone", () =>
		walk(["gauge"], "Gauge", {}, [
			["raise", [12]],
			["raise", [-12]],
			["drop"],
			["raise", [5]],
			["setMax", [3]],
			["setMax", [20]],
		]));
	test("bag: tutuca/data's range, without and kindOf, and Object, Number and Array", () =>
		walk(["bag"], "Bag", {}, [
			["label", [3]],
			["label", [0]],
			["tag", ["a"]],
			["tag", ["b"]],
			["tag", ["a"]],
			["double"],
			["untag", ["a"]],
			["untag", ["zzz"]],
			["copyTags"],
			["kind", [null]],
			["kind", [1]],
			["kind", [1.5]],
			["kind", ["x"]],
			["kind", [[1]]],
			["kind", [{ a: 1 }]],
			["kind", [true]],
			["label", [2000000]],
		]));
	test("data-more: tutuca/data's text, dates, parsing, trigonometry and what a held component is", () =>
		walk(["data-more"], "Lab", {}, [
			["text", ["  Ça Va  Très\tBien\n "]],
			["text", ["Ünïcödé ő ǅ x%20y"]],
			["text", ["%E0%A4%A"]],
			["sort", [["b", "B", "a", "A", "é", "e", "E", " z", "ab", "Ab", "", "ő", "o"]]],
			["json", ['{"a": [1, 2, {"b": null}]}']],
			["json", ["{nope"]],
			["date", [0]],
			["date", [1764072000123]],
			["date", [-1]],
			["date", [-62198755200000]],
			["date", [253402300799999.5]],
			["civil", [2024, 2, 30]],
			["civil", [2023, 13, 1]],
			["civil", [50, 1, 1]],
			["civil", [-1, 3, 0]],
			["url", ["https://user:pw@example.com:8080/a/b%20c?x=1&y=%C3%A9&x=2#frag"]],
			["url", ["not a url"]],
			["url", ["HTTP://EXAMPLE.com/../q?"]],
			[
				"check",
				[
					{
						type: "object",
						required: ["a"],
						properties: { a: { type: "integer", minimum: 2 } },
						additionalProperties: false,
					},
					{ a: 1.5, b: 2 },
				],
			],
			[
				"check",
				[
					{
						$ref: "#/$defs/n",
						$defs: { n: { anyOf: [{ type: "string", pattern: "^x" }, { const: 3 }] } },
					},
					"y",
				],
			],
			["check", [{ items: { enum: [1, 2] } }, [1, 3]]],
			["trig", [80, 200]],
			["trig", [0, -1]],
			["trig", [0.1, 1e300]],
			["held"],
			["held"],
		]));
	test("words: a page's host module, its results checked against their declared types", () =>
		walk(["words"], "Words", {}, [
			["read", ["the cat and the hat"]],
			["read", [""]],
			["read", ["hello"]],
			["lie"],
			["boom"],
			["read", ["a b"]],
		]));
	test("scope-make: ctx.componentNames and ctx.tryMake, a name that isn't one failing as a result", () =>
		walk(["scope-make"], "Picker", {}, [
			["pick", ["Leaf"]],
			["pick", ["Nope"]],
			["pick", ["Picker"]],
			["become", ["Nope"]],
			["become", ["Leaf"]],
		]));
	test("todo-items: ctx.make of a TodoItem, tutuca.apply of its pure message, filter", () =>
		walk(["todo-item", "todo-items"], "TodoItems", {}, [
			["add"],
			["add"],
			["completeAll"],
			["add"],
		]));
});

describe("tutuca-wasm hears what tutuca hears", () => {
	test("todo-list: typing, a click, and events inside a loop's items with their sourceKey", () =>
		walk(["todo-list"], "PureTodoList", {}, [
			[0, "input", { value: "milk" }],
			[1, "click"],
			[0, "input", { value: "eggs" }],
			[1, "click"],
			[0, "input", { value: "tea" }],
			[1, "click"],
			[4, "change", { checked: true }],
			[3, "click"],
			[2, "change", { checked: true }],
			[5, "click"],
			[3, "click"],
		]));
	test("todo-items: events on child components, and a notification going up from one", () =>
		walk(["todo-item", "todo-items"], "TodoItems", {}, [
			["add"],
			["add"],
			["add"],
			[2, "change", { checked: true }],
			[4, "change", { checked: true }],
			[2, "change", { checked: false }],
			[3, "click"],
			[5, "click"],
		]));
});

describe("tutuca-wasm asks, answers and addresses what tutuca does", () => {
	// A Board of counters: each a child that notifies, asks, and may swap itself for a Label.
	const board = (steps, options) =>
		walk(["tutuca-wasm/components/counter/counter"], "Board", {}, steps, options);
	test("counter: a child's notification handled by its parent, by the key it came through", () =>
		board([
			[0, "click"],
			[0, "click"],
			[0, "click"],
			[2, "click"],
			[2, "click"],
			[7, "click"],
			[3, "click"],
			[4, "input", { value: "41" }],
			[4, "input", { value: "4x" }],
			[5, "click"],
			[2, "click"],
		]));
	test("counter: sendAt to each child, and a child that swaps itself for another component", () =>
		board([
			["addCounter"],
			["addCounter"],
			[2, "click"],
			[6, "click"],
			["toLabel", [], { to: { item: "counters", key: 0 } }],
			["resetAll"],
			["addCounter"],
			["inc", [], { to: { item: "counters", key: 2 } }],
		]));
	test("counter: an ask its module answers now, one the page answers, now and later, and one nobody does", async () => {
		const at = { to: { item: "counters", key: 0 } };
		const steps = [
			["addCounter"],
			["load", [], at],
			["inc", [], at],
			["fetch", [], at],
			["inc", [], at],
		];
		await board(steps, { asks: { fetchCount: () => 7 } });
		await board(steps, { asks: { fetchCount: () => Promise.resolve(9) } });
		await board(steps, {
			asks: {
				fetchCount: () => {
					throw new Error("no network");
				},
			},
		});
		await board(steps);
	});
});

describe("tutuca-wasm drags and drops what tutuca does", () => {
	test("kanban: lanes made by init, a card typed and added with Enter, dragged to a lane and onto a card", () =>
		walk(["tutuca-wasm/components/kanban/kanban"], "Kanban", {}, [
			[0, "input", { value: "A new idea" }],
			[0, "keydown", { key: "a" }],
			[0, "keydown", { key: "Enter" }],
			["drag", [".kanban-card", 0], [".kanban-lane h3", 1]],
			["drag", [".kanban-card", 2], [".kanban-card", 3]],
			["drag", [".kanban-card", 1], [".kanban-lane h3", 2]],
		]));
});

// Each element's box, the same in both pages: 20 high, 100 wide, below its previous siblings.
const stubBoxes = (root) => {
	const { Element } = root.ownerDocument.defaultView;
	Element.prototype.getBoundingClientRect = function () {
		const i = this.parentNode ? [...this.parentNode.children].indexOf(this) : 0;
		return { top: 20 * i, left: 0, width: 100, height: 20, bottom: 20 * i + 20, right: 100 };
	};
};
describe("tutuca-wasm reads where the pointer is as tutuca does", () => {
	test("pointer: pure messages make what they hold, dropHalf, dropIndex and svgPoint", async () => {
		const s = await sides(["pointer"], "Board", {});
		const { js, wasm } = s.roots();
		stubBoxes(js);
		stubBoxes(wasm);
		const click = (selector, n, type, init) => {
			for (const root of [js, wasm]) {
				const node = root.querySelectorAll(selector)[n];
				const { MouseEvent } = node.ownerDocument.defaultView;
				node.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
			}
		};
		const same = async (at) => {
			await s.idle();
			assert.deepEqual(s.wasm(), s.js(), at);
			assert.equal(s.html().wasm, s.html().js, `${at}: what the page shows`);
		};
		for (let i = 0; i < 3; i++) click("button", 0, "click", {});
		await same("three notes, made by a pure message");
		assert.equal(s.js().notes.length, 3);
		click("li", 1, "click", { clientX: 10, clientY: 25 });
		click("li", 1, "click", { clientX: 10, clientY: 35 });
		click("li", 2, "dblclick", { clientX: 80, clientY: 45 });
		click("ul", 0, "click", { clientX: 10, clientY: 31 });
		click("ul", 0, "click", { clientX: 10, clientY: 0 });
		await same("halves and indexes");
		assert.deepEqual(s.js().log, ["1 before", "1 after", "2 after", "at 2", "at 0"]);
		click("rect", 0, "pointerdown", { clientX: 12.34, clientY: 56.78 });
		await same("a point in the svg");
		assert.deepEqual(s.js().point, [12.3, 16.8]);
	});
	test("pointer: a holder applies a pure message that makes, in the child's scope", () =>
		walk(["pointer"], "Holder", {}, [
			[0, "click"],
			[0, "click"],
			["fill", ["sent"]],
		]));
});

describe("tutuca-wasm reports who writes what as tutuca does", () => {
	test("foreign: a handler writing a descendant's fields, applying, replacing, moving and undoing", async () => {
		const s = await sides(["foreign"], "Root", {});
		const reasons = {};
		for (const name of [
			"addMid",
			"writeLeaf",
			"applyLeaf",
			"applyMid",
			"applyMidDirect",
			"ownFields",
			"replaceChild",
			"snapshot",
			"snapshot",
			"undo",
			"writeKept",
		]) {
			const issues = s.send(name);
			assert.deepEqual(issues.wasm, issues.js, `after ${name}: what went wrong`);
			assert.deepEqual(s.wasm(), s.js(), `after ${name}`);
			reasons[name] = [...(reasons[name] ?? []), ...issues.js];
		}
		assert.deepEqual(reasons, {
			addMid: [],
			writeLeaf: ["foreign-write:Leaf.n", "foreign-write:Leaf.tags"],
			applyLeaf: [],
			applyMid: [],
			applyMidDirect: ["foreign-write:Leaf.n"],
			ownFields: [],
			replaceChild: [],
			snapshot: [],
			undo: [],
			writeKept: ["foreign-write:Leaf.n"],
		});
	});
});

describe("tutuca-wasm starts from what tutuca makes from", () => {
	test("start takes components tutuca made, at any depth, as scope.make does, and keeps renders", async () => {
		const scope = new Scope();
		const r = componentModule(read("foreign"), {});
		scope.register(r.components);
		const C = scope.components;
		const leaf = (n) => C.Leaf({ n, tags: [`t${n}`] });
		const fields = {
			mids: [C.Mid({ leaf: leaf(2) }), C.Mid({ leaf: leaf(3) })],
			keep: leaf(4),
			count: 1,
		};
		const js = scope.make("Root", fields);
		const wasm = await createRuntime({ env: testEnv() });
		await wasm.load(read("foreign"), { register: {} });
		wasm.start("Root", fields);
		assert.deepEqual(wasm.state(), JSON.parse(JSON.stringify(js)));
		wasm.start("Root", js);
		assert.deepEqual(wasm.state(), JSON.parse(JSON.stringify(js)), "the root itself");
		assert.deepEqual(wasm.fits("Root", js), { ok: true, error: "", issues: [] });
		const renders = await wasm.load(
			readFileSync(
				new URL("../../demos/renders/examples/counter.tutuca.ts", import.meta.url),
				"utf8",
			),
		);
		assert.deepEqual(renders.renders.Counter, [
			"tui",
			"js",
			"md",
			"ps",
			"docx",
			"llmContext",
			"llmTools",
		]);
	});
});

describe("tutuca-wasm hands files to asks as tutuca does", () => {
	test("files: targetFiles and droppedFiles give FileRefs, read and passed on, and the ask's handler gets the File", async () => {
		const seen = [];
		const asks = {
			readText: (args) => {
				seen.push(args.map((f) => f.constructor.name));
				return Promise.all(args.map((f) => f.text())).then((texts) => texts.join("+"));
			},
		};
		const s = await sides(["files"], "Reader", {}, { asks });
		const { js, wasm } = s.roots();
		const same = async (at) => {
			await s.idle();
			await new Promise((done) => setTimeout(done, 10));
			await s.idle();
			assert.deepEqual(s.wasm(), s.js(), at);
			assert.equal(s.html().wasm, s.html().js, `${at}: what the page shows`);
		};
		const filesFor = (root) => {
			const { File } = root.ownerDocument.defaultView;
			return [
				new File(["hello"], "a.txt", { type: "text/plain" }),
				new File(['{"x":1}'], "b.json", { type: "application/json" }),
			];
		};
		for (const root of [js, wasm]) {
			const node = root.querySelector("input");
			Object.defineProperty(node, "files", { value: filesFor(root), configurable: true });
			const { Event } = root.ownerDocument.defaultView;
			node.dispatchEvent(new Event("change", { bubbles: true }));
		}
		await same("two files picked");
		assert.deepEqual(s.js().names, [
			"a.txt (5 bytes, text/plain)",
			"b.json (7 bytes, application/json)",
		]);
		assert.deepEqual(s.js().texts.sort(), ["hello", '{"x":1}']);
		for (const root of [js, wasm]) {
			const { Event } = root.ownerDocument.defaultView;
			const drop = new Event("drop", { bubbles: true, cancelable: true });
			Object.defineProperty(drop, "dataTransfer", { value: { files: filesFor(root) } });
			root.querySelector("div").dispatchEvent(drop);
		}
		await same("two files dropped");
		assert.ok(s.js().texts.includes('hello+{"x":1}'));
		assert.ok(
			seen.every((names) => names.every((n) => n === "File")),
			JSON.stringify(seen),
		);
		// Kept in a field, a file is reported, the same in both.
		for (const root of [js, wasm]) {
			const node = root.querySelectorAll("input")[1];
			Object.defineProperty(node, "files", { value: filesFor(root), configurable: true });
		}
		const issues = s.fire(2, "input");
		assert.deepEqual(issues.wasm, issues.js);
		assert.deepEqual(issues.js, ["kept: holds-file"]);
	});
});

describe("tutuca-wasm holds another module's components as tutuca does", () => {
	test("holder: imported components made and applied, a union applied, enums, an option index, constant constraints", () =>
		walk(["parts", "holder"], "Holder", { width: 3, pick: 7, total: 5000 }, [
			["bump"],
			["grow"],
			["sum"],
			["setWidth", [8]],
			["setWidth", [3]],
			["choose", [1]],
			["choose", [null]],
			["choose", [9]],
		]));
});

describe("tutuca-wasm reads another module's helpers and constants as tutuca does", () => {
	test("framed: value imports of helpers, a view constant and constants, with their own imports", () =>
		walk(["framed"], "Framed", {}, [
			["retitle", ["b"]],
			["retitle", [""]],
		]));
});

// Sends each step to both sides, comparing what each failed task's error says too.
async function walkSaying(modules, type, fields, steps) {
	const s = await sides(modules, type, fields);
	for (const [name, args, init] of steps) {
		const said = s.send(name, args, init);
		const at = `after ${name}(${JSON.stringify(args ?? [])})`;
		assert.deepEqual(said.wasm, said.js, `${at}: what went wrong`);
		assert.deepEqual(said.errors.wasm, said.errors.js, `${at}: what the errors say`);
		assert.deepEqual(s.wasm(), s.js(), at);
	}
	return s;
}

describe("tutuca-wasm says why a message is refused as tutuca does", () => {
	test("why: an entry's words, a string's, empty ones, and tutuca.apply's ContractError", async () => {
		await walkSaying(["why"], "Gate", {}, [
			["raise", [4]],
			["raise", [9]],
			["lower"],
			["lower"],
			["reset"],
			["lower"],
			["lower"],
			["reset"],
		]);
		const s = await walkSaying(["why"], "Panel", {}, [
			["push", [6]],
			["push", [6]],
			["pull"],
			["pull"],
		]);
		assert.deepEqual(s.send("push", [20]).errors.js, ["Gate.raise: pre (4 + 20 is over 10)"]);
	});
});

describe("tutuca-wasm checks named checks and items as tutuca does", () => {
	test("checks: a field's, an option's, a list's and a map's items, and an argument's", async () => {
		const steps = [
			["setDue", ["2026-02-03"]],
			["setDue", ["nope"]],
			["setNext", ["2026-1-1"]],
			["setNext", ["2026-12-31"]],
			["setNext", [null]],
			["tag", ["ab"]],
			["tag", ["a b"]],
			["tag", ["x"]],
			["setTags", [["ab", "c d"]]],
			["setTags", [["ab", "cd"]]],
			["score", [4]],
			["score", [3]],
			["mark", ["a", 1]],
			["mark", ["b", -1]],
		];
		await walk(["checks"], "Note", {}, steps);
		await walkSaying(["checks"], "Note", {}, steps);
		await walk(
			["checks"],
			"Note",
			{ due: "bad", tags: ["ab", "c"], scores: [2, 4], next: "2026-05-05" },
			[],
		);
	});
});

describe("tutuca-wasm applies a message by a computed name as tutuca does", () => {
	test("named: ok and err of applyNamed, on a committed child, on a draft, and on each of a list", () =>
		walk(["named"], "Desk", {}, [
			["act", ["turn", [2]]],
			["act", ["turn", [9]]],
			["act", ["zero", []]],
			["act", ["nope", []]],
			["act", ["ring", []]],
			["act", ["turn", ["x"]]],
			["act", ["turn", []]],
			["act", ["jam", []]],
			["bumpThen", ["turn"]],
			["bumpThen", ["nope"]],
			["actAll", ["turn", [2]]],
			["actAll", ["turn", [1]]],
		]));
});

describe("tutuca-wasm gives a handler the paths tutuca does", () => {
	test("paths: ctx.path and ctx.drag.path, a drop into its own subtree refused, a drop of its own child", async () => {
		const s = await walk(["paths"], "Tree", {}, [
			["drag", [".box", 0], [".box", 2]],
			["drag", [".box", 2], [".box", 3]],
			["drag", [".box", 1], [".box", 0]],
			["drag", [".box", 3], [".box", 1]],
		]);
		const said = (box) => [box.said, ...box.kids.flatMap(said)];
		assert.deepEqual(said(s.js().root), [
			"already mine: root/kids/0",
			"root/kids/1 -> root/kids/0",
			"not into itself: root/kids/0/kids/0",
			"root/kids/0/kids/0 -> root/kids/1",
		]);
	});
});

describe("tutuca-wasm extends a component as tutuca does", () => {
	const steps = [
		["send", ["x"]],
		["send", [""]],
		[0, "click"],
		["check", ["abcd"]],
		["reset"],
		["look", ["k"]],
		["send", ["a"]],
		["send", ["b"]],
		["send", ["c"]],
		["send", ["d"]],
	];
	test("extends: a base's messages, answers, queries, invariants and view, with its own over them", async () => {
		await walk(["extends"], "CheckingProbe", {}, steps);
		await walk(["extends"], "CheckingProbe", {}, steps, { asks: { lookup: ([key]) => `${key}!` } });
		await walkSaying(
			["extends"],
			"CheckingProbe",
			{},
			steps.filter(([n]) => typeof n === "string"),
		);
	});
	test("extends: a chain, with a view and constraints of its own", () =>
		walk(
			["extends"],
			"LoudProbe",
			{},
			steps.filter(([n]) => typeof n === "string"),
		));
});

describe("tutuca-wasm gives handlers and views what tutuca does", () => {
	test("handles: a helper changing a draft, init's now, foreignObject and marker", async () => {
		const s = await walk(["handles"], "Room", {}, [
			["add", [1], { to: "shelf" }],
			["add", [2], { to: "shelf" }],
		]);
		assert.equal(s.js().shelf.made, testEnv().now());
		assert.deepEqual(s.js().shelf.log, ["stocked 1", "stocked 2"]);
		assert.match(s.html().js, /<foreignObject[^>]*><div class="note">2<\/div><\/foreignObject>/);
		assert.match(s.html().js, /<marker id="tip"/);
	});
	test("handles: ctx.preventDefault() once a run decides, from the key", async () => {
		const s = await sides(["handles"], "Shelf", {});
		const roots = s.roots();
		const press = (key) =>
			Object.fromEntries(
				Object.entries(roots).map(([side, root]) => {
					const node = root.querySelector("input");
					const { KeyboardEvent } = node.ownerDocument.defaultView;
					const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
					node.dispatchEvent(event);
					return [side, event.defaultPrevented];
				}),
			);
		assert.deepEqual(press("5"), { js: true, wasm: true });
		assert.deepEqual(press("x"), { js: false, wasm: false });
		assert.deepEqual(press("7"), { js: true, wasm: true });
		assert.deepEqual(s.wasm(), s.js());
		assert.equal(s.js().typed, "57");
	});
});
describe("tutuca-wasm runs pure-js's recursion and optional args as tutuca does", () => {
	test("json-walk: a helper recursing on parts of a JSON value, an optional argument left out", () =>
		walk(["json-walk"], "JsonWalk", {}, [
			["load", [[[[1]], [2, [3, [4]]]], "deep"]],
			["load", [{ k: "v" }]],
			["load", ["plain", "x", "extra"]],
			["load", []],
			["load", [[], 4]],
		]));
});
