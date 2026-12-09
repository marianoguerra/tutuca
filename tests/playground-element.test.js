import assert from "node:assert/strict";
import { test } from "node:test";
// biome-ignore lint/correctness/noUnresolvedImports: jsdom uses conditional exports that Node resolves.
import { JSDOM } from "jsdom";
import { definePlaygroundElement, TextareaEditor } from "../src/playground/element.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { book, byText, shows, story } from "../src/porcelain/story.js";
import { html } from "../src/porcelain/tags.js";
import { field, send } from "../src/porcelain/view.js";

const { div, span, button } = html.tags;

// What a source says is made here from its text: `count by N` is a counter that counts by N
// with a story that starts at zero and one that starts at seven, `count bad` one whose view
// names a field it doesn't have, and anything else is not a module at all. `with step` gives
// the counter a field more, and `as text` counts in text.
const TITLES = ["plus adds one", "starts at seven"];
const moduleOf = (text) => {
	const by = /count by (\d+)/.exec(text);
	if (by === null && !text.includes("count bad")) throw new SyntaxError("Unexpected token");
	const counter = component({
		name: "Counter",
		model: Schema.Struct({
			count: text.includes("as text") ? Schema.String.annotate({ default: "none" }) : Schema.Int,
			...(text.includes("with step") ? { step: Schema.Int.annotate({ default: 1 }) } : {}),
		}),
	}).make({
		on: {
			inc: (draft) => {
				draft.count += by === null ? 1 : Number(by[1]);
			},
		},
		view: div(
			span(field(by === null ? "cuont" : "count")),
			button({ "on:click": send("inc") }, "+"),
		),
	});
	const stories = [
		story("plus adds one", {
			make: () => counter.make(),
			acts: [shows(byText("0"))],
		}),
		story("starts at seven", {
			make: () => counter.make({ count: 7 }),
			acts: [shows(byText("7"))],
		}),
	];
	return {
		default: { root: counter.make(), specs: [counter], book: book("Counter", { stories }) },
	};
};

// A page with a playground defined in it, a site of one file, and what was made and dropped.
const pageWith = (text, given = {}) => {
	const { window } = new JSDOM("<body></body>", { url: "https://example.test/site/index.html" });
	const made = new Map();
	const dropped = [];
	definePlaygroundElement(window, {
		fetch: (url) =>
			Promise.resolve({
				ok: url.endsWith("counter.js"),
				status: url.endsWith("counter.js") ? 200 : 404,
				text: () => Promise.resolve(text),
			}),
		makeUrl: (source) => {
			made.set(`made:${made.size + 1}`, source);
			return `made:${made.size}`;
		},
		dropUrl: (url) => dropped.push(url),
		importModule: (url) => Promise.resolve().then(() => moduleOf(made.get(url))),
		...given,
	});
	return { window, document: window.document, made, dropped };
};
// What a click caused runs in a later turn, and what that started is waited for; then the
// playground's app is told, in another turn. A few rounds of both, and nothing is left.
const settled = async (element) => {
	for (let round = 0; round < 4; round++) {
		await new Promise((resolve) => setTimeout(resolve, 2));
		await element.ready;
	}
};
const playgroundIn = async (document, attrs = 'src="examples/counter.js"') => {
	document.body.innerHTML = `<tutuca-playground ${attrs}></tutuca-playground>`;
	const element = document.querySelector("tutuca-playground");
	await settled(element);
	return element;
};
const shownApp = (element) => element.shadowRoot.querySelector("tutuca-app");
const click = (window, node) =>
	node.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
const buttonCalled = (element, name) =>
	[...element.shadowRoot.querySelectorAll("button")].find((b) => b.textContent === name);

test("a playground fetches its example, puts it in the editor, and shows its app", async () => {
	const { window, document, made } = pageWith("count by 1");
	const element = await playgroundIn(document);
	assert.equal(element.sources.entry, "https://example.test/site/examples/counter.js");
	assert.equal(element.editor.textOf("counter.js"), "count by 1");
	// The editor is in the page, in the slot the playground's view has for it.
	assert.equal(element.firstChild, element.editor.element);
	assert.equal(element.editor.element.slot, "editor");
	assert.ok(element.shadowRoot.querySelector('slot[name="editor"]'));
	assert.equal(buttonCalled(element, "counter.js").className, "file open");
	const place = shownApp(element);
	assert.equal(place.getAttribute("name"), "stage 1");
	assert.equal(place.shadowRoot.querySelector("span").textContent, "0");
	click(window, place.shadowRoot.querySelector("button"));
	assert.equal(place.shadowRoot.querySelector("span").textContent, "1");
	assert.equal(made.get(element.linked.entry), "count by 1");
	// What is around it is the bench's: the stories as they ran, and what was done by hand.
	await settled(element);
	assert.ok(buttonCalled(element, "Stories 2/2"));
	const { bench } = element.ui.host.root;
	assert.deepEqual(bench.titles, TITLES);
	assert.equal(bench.level, "dom");
	assert.deepEqual(
		bench.acts.map((act) => act.text),
		['1. shows the text "0"', "2. sends inc at ·"],
	);
});

test("an edit is run: the app of the text as it is now, and the addresses of the run before given back", async () => {
	const { window, document, dropped } = pageWith("count by 1");
	const element = await playgroundIn(document);
	const first = element.linked.entry;
	element.editor.element.value = "count by 5";
	click(window, buttonCalled(element, "Run"));
	await settled(element);
	const place = shownApp(element);
	assert.equal(place.getAttribute("name"), "stage 2");
	click(window, place.shadowRoot.querySelector("button"));
	assert.equal(place.shadowRoot.querySelector("span").textContent, "5");
	assert.deepEqual(dropped, [first]);
});

test("a source that fails says why, what was shown stays, and the next good run clears it", async () => {
	const { window, document, dropped } = pageWith("count by 1");
	const element = await playgroundIn(document);
	const place = shownApp(element);
	click(window, place.shadowRoot.querySelector("button"));
	element.editor.element.value = "not a module";
	await element.run();
	await settled(element);
	const alert = element.shadowRoot.querySelector('[role="alert"]');
	assert.equal(alert.textContent, "SyntaxError: Unexpected token");
	assert.equal(shownApp(element), place);
	assert.equal(place.shadowRoot.querySelector("span").textContent, "1");
	// What was made for the run that failed is given back; the app shown keeps its own.
	assert.deepEqual(dropped, ["made:2"]);
	element.editor.element.value = "count by 2";
	await element.run();
	await settled(element);
	assert.equal(element.shadowRoot.querySelector('[role="alert"]'), null);
});

test("lint and the stories are said in the tabs", async () => {
	const { document } = pageWith("count bad");
	const element = await playgroundIn(document, 'src="examples/counter.js" tab="lint"');
	const { bench } = element.ui.host.root;
	assert.equal(bench.tab, "lint");
	assert.ok(bench.issues.length > 0);
	assert.ok(buttonCalled(element, `Lint ${bench.issues.length}`));
	assert.equal(element.shadowRoot.querySelector(".panel.stage").hidden, true);
	assert.equal(element.shadowRoot.querySelector(".panel.lint").hidden, false);
});

test("reset goes back to the files as they were fetched", async () => {
	const { window, document } = pageWith("count by 1");
	const element = await playgroundIn(document);
	element.editor.element.value = "count by 7";
	click(window, buttonCalled(element, "Reset"));
	await settled(element);
	assert.equal(element.editor.textOf("counter.js"), "count by 1");
	assert.equal(shownApp(element).getAttribute("name"), "stage 2");
});

const countShown = (element) => shownApp(element).shadowRoot.querySelector("span").textContent;
const plus = (window, element) =>
	click(window, shownApp(element).shadowRoot.querySelector("button"));
const carriedSaid = (element) =>
	[...element.shadowRoot.querySelectorAll(".carried li")].map((li) => li.textContent);
const runWith = async (element, text) => {
	element.editor.element.value = text;
	await element.run();
	await settled(element);
};
const pick = async (window, element, title) => {
	const select = element.shadowRoot.querySelector("select");
	select.value = title;
	select.dispatchEvent(new window.Event("change", { bubbles: true }));
	await settled(element);
};

test("a run goes on from where the app was left, with the components of the text as it is now", async () => {
	const { window, document } = pageWith("count by 1");
	const element = await playgroundIn(document);
	plus(window, element);
	plus(window, element);
	const before = shownApp(element).place.app;
	await runWith(element, "count by 5");
	assert.equal(before.host.isStopped, true);
	assert.equal(countShown(element), "2");
	plus(window, element);
	assert.equal(countShown(element), "7");
	assert.deepEqual(carriedSaid(element), []);
});

test("what didn't fit the components of the new run is said", async () => {
	const { window, document } = pageWith("count by 1");
	const element = await playgroundIn(document);
	plus(window, element);
	await runWith(element, "count by 1 with step");
	assert.equal(countShown(element), "1");
	assert.deepEqual(carriedSaid(element), ["step is new: it starts at its default"]);
	await runWith(element, "count by 1 as text");
	assert.equal(countShown(element), "none");
	assert.deepEqual(carriedSaid(element), [
		"step is gone",
		'count was 1, which it can\'t be now: it is "none"',
	]);
});

test("a run that failed carries nothing away: the next goes on from what is shown", async () => {
	const { window, document } = pageWith("count by 1");
	const element = await playgroundIn(document);
	plus(window, element);
	await runWith(element, "not a module");
	plus(window, element);
	await runWith(element, "count by 3");
	assert.equal(countShown(element), "2");
});

test("reset starts each story again", async () => {
	const { window, document } = pageWith("count by 1");
	const element = await playgroundIn(document);
	plus(window, element);
	click(window, buttonCalled(element, "Reset"));
	await settled(element);
	assert.equal(countShown(element), "0");
});

test("another story is picked and put on the bench, from its start", async () => {
	const { window, document } = pageWith("count by 1");
	const element = await playgroundIn(document);
	plus(window, element);
	const place = shownApp(element);
	const first = place.place.app;
	await pick(window, element, "starts at seven");
	// It is shown in the same place, by another run: the one before is over.
	assert.equal(shownApp(element), place);
	assert.equal(first.host.isStopped, true);
	assert.equal(countShown(element), "7");
	plus(window, element);
	assert.equal(countShown(element), "8");
	await pick(window, element, "plus adds one");
	assert.equal(countShown(element), "0");
	// A run keeps the story shown: untouched, it starts as the new source says.
	await pick(window, element, "starts at seven");
	await runWith(element, "count by 2");
	assert.equal(element.ui.host.root.bench.shown, "starts at seven");
	assert.equal(countShown(element), "7");
	plus(window, element);
	assert.equal(countShown(element), "9");
});

test("what was done is stepped back through, and forwards again", async () => {
	const { window, document } = pageWith("count by 1");
	const element = await playgroundIn(document);
	plus(window, element);
	plus(window, element);
	await settled(element);
	assert.equal(countShown(element), "2");
	click(window, buttonCalled(element, "◀"));
	await settled(element);
	assert.equal(countShown(element), "1");
	assert.equal(element.ui.host.root.bench.cursor, 2);
	click(window, buttonCalled(element, "⏮"));
	await settled(element);
	assert.equal(countShown(element), "0");
	click(window, buttonCalled(element, "⏭"));
	await settled(element);
	assert.equal(countShown(element), "2");
	// What is done after going back takes the place of what was after it.
	click(window, buttonCalled(element, "◀"));
	await settled(element);
	plus(window, element);
	await settled(element);
	assert.deepEqual(
		element.ui.host.root.bench.acts.map((act) => act.outcome),
		["ok", "ok", "ok"],
	);
	assert.equal(countShown(element), "2");
});

test("an example that can't be fetched says so", async () => {
	const { document } = pageWith("count by 1");
	const element = await playgroundIn(document, 'src="examples/missing.js"');
	assert.equal(
		element.shadowRoot.querySelector('[role="alert"]').textContent,
		"Error: https://example.test/site/examples/missing.js can't be fetched: 404",
	);
	assert.equal(shownApp(element), null);
});

test("collapsed, the code starts hidden", async () => {
	const { document } = pageWith("count by 1");
	const element = await playgroundIn(document, 'src="examples/counter.js" collapsed');
	assert.equal(element.shadowRoot.querySelector(".code").hidden, true);
});

test("leaving the page stops its app and the example's, and gives the addresses back", async () => {
	const { document, dropped } = pageWith("count by 1");
	const element = await playgroundIn(document);
	const { ui } = element;
	const shown = element.example;
	const inner = shownApp(element).place.app;
	assert.ok(shown !== null);
	element.remove();
	await settled(element);
	assert.equal(ui.host.isStopped, true);
	assert.equal(inner.host.isStopped, true);
	assert.equal(element.ui, null);
	assert.deepEqual(dropped, ["made:1"]);
});

test("the editor is given: its own is a textarea that keeps each file's text", () => {
	const { window } = new JSDOM("");
	const editor = new TextareaEditor(window.document);
	editor.setText("a.js", "a");
	editor.setText("b.js", "b");
	editor.show("a.js");
	editor.element.value = "a, edited";
	editor.show("b.js");
	assert.equal(editor.element.value, "b");
	assert.equal(editor.textOf("a.js"), "a, edited");
	assert.equal(editor.textOf("b.js"), "b");
	let runs = 0;
	editor.onRun = () => runs++;
	const key = (init) => new window.KeyboardEvent("keydown", { cancelable: true, ...init });
	editor.element.dispatchEvent(key({ key: "Enter" }));
	editor.element.dispatchEvent(key({ key: "Enter", ctrlKey: true }));
	assert.equal(runs, 1);
	editor.element.setSelectionRange(1, 1);
	const tab = key({ key: "Tab" });
	editor.element.dispatchEvent(tab);
	assert.equal(editor.element.value, "b\t");
	assert.equal(tab.defaultPrevented, true);
});

test("another editor is used when one is given", async () => {
	const shown = [];
	const given = (document) => ({
		element: document.createElement("div"),
		texts: new Map(),
		onRun: () => {},
		setText(name, text) {
			this.texts.set(name, text);
		},
		textOf(name) {
			return this.texts.get(name);
		},
		show: (name) => shown.push(name),
		clear() {
			this.texts.clear();
		},
		destroy() {
			this.element.remove();
		},
	});
	const { document } = pageWith("count by 3", { editor: given });
	const element = await playgroundIn(document);
	assert.equal(element.firstChild.tagName, "DIV");
	assert.deepEqual(shown, ["counter.js"]);
	element.editor.onRun();
	await settled(element);
	assert.equal(shownApp(element).getAttribute("name"), "stage 2");
});
