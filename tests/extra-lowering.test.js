import assert from "node:assert/strict";
import { test } from "node:test";
// biome-ignore lint/correctness/noUnresolvedImports: jsdom uses conditional exports that Node resolves.
import { JSDOM } from "jsdom";
import { CheckCache } from "../src/extra/check-cache.js";
import { MemoLowering } from "../src/extra/lowering.js";
import { IdentityCache } from "../src/extra/tree-cache.js";
import { Host } from "../src/host.js";
import { PathNode } from "../src/node.js";
import { IndexStep } from "../src/path.js";
import { component, defineViews } from "../src/porcelain/component.js";
import { message } from "../src/porcelain/message.js";
import { abstractPath, index, path } from "../src/porcelain/path.js";
import { Schema } from "../src/porcelain/schema.js";
import { html } from "../src/porcelain/tags.js";
import { eventValue, field, provided, render, renderEach, send } from "../src/porcelain/view.js";
import { DomTarget, Lowering } from "../src/target/dom.js";
import { VElement } from "../src/target/vdom.js";

const { div, ul, li, span, button, input, section } = html.tags;

const noteSpec = component({
	name: "Note",
	model: Schema.Struct({ text: Schema.String, count: Schema.Number }),
}).make({
	on: {
		type: (draft, args) => {
			draft.text = args.text;
		},
		inc: (draft) => {
			draft.count += 1;
		},
		remove: (_draft, _args, context) => {
			context.notify(message("removeNote"));
		},
	},
	view: li(
		{ class: "note" },
		input({ value: field("text"), "on:input": send("type", { text: eventValue() }) }),
		span({ class: "count" }, field("count")),
		button({ class: "inc", "on:click": send("inc") }, "+"),
		button({ class: "remove", "on:click": send("remove") }, "x"),
	),
});
// It shows again, apart, the note its holder provides as the first.
const asideSpec = component({ name: "Aside" }).make({
	view: section({ class: "aside" }, ul(render(provided("first")))),
});
const notesSpec = component({
	name: "Notes",
	model: Schema.Struct({
		title: Schema.String,
		notes: Schema.Array(Schema.Component(noteSpec)),
		aside: Schema.Component(asideSpec),
	}),
	provides: { first: abstractPath(index("notes", 0)) },
}).make({
	on: {
		retitle: (draft, args) => {
			draft.title = args.title;
		},
		add: (draft, args) => {
			draft.notes.push(noteSpec.make({ text: args.text }));
		},
		removeNote: (draft, _args, context) => {
			draft.notes.splice(context.sourceStep.index, 1);
			context.stopNotification();
		},
	},
	view: div(
		span({ class: "title" }, field("title")),
		ul({ class: "notes" }, renderEach("notes")),
		render(abstractPath("aside")),
	),
});

const makeRoot = () =>
	notesSpec.make({
		title: "Notes",
		notes: [
			noteSpec.make({ text: "a" }),
			noteSpec.make({ text: "b" }),
			noteSpec.make({ text: "c" }),
		],
	});

const specs = [noteSpec, asideSpec, notesSpec];

const makeContainer = (document) => document.body.appendChild(document.createElement("div"));

// A page that keeps trees and vnodes, checked at every render, and beside it one that keeps
// nothing and is shown the same roots: the two must hold the same.
const start = () => {
	const { document } = new JSDOM("<body></body>").window;
	const container = makeContainer(document);
	const host = new Host(makeRoot());
	const target = defineViews(new DomTarget(container), specs);
	const cache = new IdentityCache();
	target.cache = new CheckCache(cache);
	target.lowering = new MemoLowering();
	const plain = defineViews(new DomTarget(makeContainer(document)), specs);
	const show = (root) => {
		target.render(root);
		plain.render(root);
		assert.equal(container.innerHTML, plain.container.innerHTML);
	};
	show(host.root);
	host.afterTurn(show);
	const arrived = [];
	target.onMessage = (path, sent) => {
		arrived.push(`${path} ${sent.name}`);
		host.arrive(path, sent);
		host.turn();
	};
	const click = (domElement) =>
		domElement.dispatchEvent(new document.defaultView.MouseEvent("click", { bubbles: true }));
	const notes = () => [...container.querySelectorAll(".notes .note")];
	return { document, container, host, target, cache, arrived, click, notes };
};

test("MemoLowering gives a tree node the vnode it gave it before, and lowers as Lowering does", () => {
	const lowering = new MemoLowering();
	const inner = li({ class: "a", focused: true }, "hi");
	const tree = ul(new PathNode([new IndexStep("xs", 0)], [inner], 7));
	const vnode = lowering.lower(tree);
	assert.deepEqual(vnode, new Lowering().lower(tree));
	assert.equal(lowering.lower(tree), vnode);
	// What is inside was lowered with it: in another tree, it is the vnode it was.
	const [, innerVnode] = vnode.children[0].children;
	assert.ok(innerVnode instanceof VElement);
	assert.equal(lowering.lower(div(inner)).children[0], innerVnode);
	assert.throws(() => lowering.lower({}), TypeError);
});

test("what didn't change has the vnodes it had, and the page is as one that keeps nothing", () => {
	const { container, target, cache, click, notes } = start();
	const vnodesBefore = target.vnodes;
	const [first, second, third] = notes();
	const before = { hits: cache.hits, misses: cache.misses };
	click(second.querySelector(".inc"));
	// The root and the second note are made again; the aside, the other notes and the first
	// note shown in the aside are the trees they were.
	assert.deepEqual(
		{ hits: cache.hits - before.hits, misses: cache.misses - before.misses },
		{ hits: 3, misses: 2 },
	);
	assert.deepEqual(notes(), [first, second, third]);
	assert.equal(second.querySelector(".count").textContent, "1");
	// div > ul.notes > the notes' fragments > [comment, li, comment].
	const liVnode = (vnodes, at) => vnodes[0].children[1].children[at].children[1];
	assert.equal(liVnode(target.vnodes, 0), liVnode(vnodesBefore, 0));
	assert.equal(liVnode(target.vnodes, 2), liVnode(vnodesBefore, 2));
	assert.notEqual(liVnode(target.vnodes, 1), liVnode(vnodesBefore, 1));
	assert.equal(container.querySelector(".aside .count").textContent, "0");
});

test("events still reach what wasn't made again, at the path it is at now", () => {
	const { container, host, arrived, click, notes } = start();
	click(notes()[0].querySelector(".remove"));
	assert.equal(notes().length, 2);
	// What was third is second: its tree is the one it was, its path the one it has now.
	click(notes()[1].querySelector(".inc"));
	assert.equal(arrived.at(-1), ".notes[1] inc");
	assert.equal(host.root.notes[1].count, 1);
	// The first note is shown twice, by one vnode: each of its two buttons is its own.
	click(container.querySelector(".aside .inc"));
	assert.equal(arrived.at(-1), ".aside⟨first⟩ inc");
	assert.equal(host.root.notes[0].count, 1);
	assert.equal(notes()[0].querySelector(".count").textContent, "1");
	click(notes()[0].querySelector(".inc"));
	assert.equal(container.querySelector(".aside .count").textContent, "2");
});

test("what the user typed where nothing changed is left as it is, with the focus", () => {
	const { document, container, host, notes } = start();
	const typedIn = notes()[2].querySelector("input");
	typedIn.focus();
	typedIn.value = "typed, not said";
	// Something else changes: a page that keeps nothing would write "c" back.
	host.send(path(), message("retitle", { title: "Renamed" }));
	host.turn();
	assert.equal(container.querySelector(".title").textContent, "Renamed");
	assert.equal(typedIn.value, "typed, not said");
	assert.equal(document.activeElement, typedIn);
});

test("many changes in a row: the page stays as one that keeps nothing", () => {
	const { container, host, click, notes } = start();
	let state = 7;
	const next = (n) => {
		state = (state * 1103515245 + 12345) % 2147483648;
		return state % n;
	};
	for (let step = 0; step < 60; step++) {
		const all = container.querySelectorAll(".note");
		const kind = all.length === 0 ? 2 : next(4);
		// start() compares the two pages after every one of them.
		if (kind === 0) click(all[next(all.length)].querySelector(".inc"));
		else if (kind === 1 && notes().length > 1)
			click(notes()[next(notes().length)].querySelector(".remove"));
		else if (kind === 2) {
			host.send(path(), message("add", { text: `n${step}` }));
			host.turn();
		} else {
			host.send(path(), message("retitle", { title: `t${step}` }));
			host.turn();
		}
	}
	assert.ok(host.root.notes.length > 0);
});
