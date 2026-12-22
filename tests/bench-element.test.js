import assert from "node:assert/strict";
import { test } from "node:test";
// biome-ignore lint/correctness/noUnresolvedImports: jsdom uses conditional exports that Node resolves.
import { JSDOM } from "jsdom";
import { defineBenchElements, pageTheme } from "../src/bench/element.js";
import { ComponentScope } from "../src/component.js";
import { answer } from "../src/porcelain/app.js";
import { jarModule, WhatTime } from "./bench-jar.js";

// A page with the bench's elements defined in it, and a site of two modules: a jar, and one
// with a mistake planted in it. Anything else is no module.
const page = (options = {}) => {
	const { window } = new JSDOM("<body></body>", { url: "https://example.test/site/index.html" });
	defineBenchElements(window, {
		...options,
		importModule: (url) =>
			Promise.resolve().then(() => {
				if (url.endsWith("/jar.js")) return jarModule();
				if (url.endsWith("/planted.js")) return jarModule({ planted: true, tone: "red" });
				throw new Error(`${url} can't be imported`);
			}),
	});
	return { window, document: window.document };
};
// What a click caused runs in a later turn, and what that asked is answered in another.
const settled = async (element) => {
	for (let round = 0; round < 4; round++) {
		await new Promise((resolve) => setTimeout(resolve, 2));
		await element.ready;
	}
};
const put = async (document, markup) => {
	document.body.innerHTML = markup;
	const element = document.body.firstElementChild;
	await settled(element);
	return element;
};
const click = (window, node) =>
	node.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
const buttonCalled = (root, name) =>
	[...root.querySelectorAll("button")].find((button) => button.textContent === name);
const place = (element) => element.shadowRoot.querySelector("tutuca-app");
const cookies = (element) => place(element).shadowRoot.querySelector(".cookies").textContent;

test("a bench shows the example a module says, live, and what is done to it is an act", async () => {
	const { window, document } = page();
	const element = await put(document, '<tutuca-bench src="jar.js"></tutuca-bench>');
	const bench = () => element.ui.host.root;
	assert.equal(place(element).getAttribute("name"), "stage 1");
	assert.equal(bench().level, "dom");
	assert.equal(cookies(element), "1");
	click(window, buttonCalled(place(element).shadowRoot, "Add"));
	assert.equal(cookies(element), "2");
	await settled(element);
	assert.equal(bench().cursor, 3);
	assert.match(bench().acts.at(-1).text, /sends add/);
	// On a page what is shown is the page: its text is not said twice.
	assert.equal(bench().text, "");
	click(window, buttonCalled(element.shadowRoot, "◀"));
	await settled(element);
	assert.equal(cookies(element), "1");
	// Leaving the page is the end of it, once it didn't come back in the same turn.
	element.remove();
	await settled(element);
	assert.ok(element.ui === null);
});

test("what it asks waits to be answered by hand, and time passes by itself", async () => {
	const { window, document } = page();
	const element = await put(document, '<tutuca-bench src="jar.js"></tutuca-bench>');
	const time = () => place(element).shadowRoot.querySelector(".time").textContent;
	click(window, buttonCalled(place(element).shadowRoot, "Time"));
	await settled(element);
	assert.equal(element.ui.host.root.asked.length, 1);
	const input = element.shadowRoot.querySelector(".asked input");
	input.value = '"noon"';
	input.dispatchEvent(new window.Event("input", { bubbles: true }));
	click(window, buttonCalled(element.shadowRoot, "Answer"));
	await settled(element);
	assert.equal(time(), "noon");
	// Unanswered, the time it waits passes with the world's.
	click(window, buttonCalled(place(element).shadowRoot, "Time"));
	await settled(element);
	assert.equal(element.stage.subject.isWaiting, true);
	await new Promise((resolve) => setTimeout(resolve, 700));
	await settled(element);
	assert.equal(time(), "too late");
	assert.match(element.ui.host.root.acts.at(-1).text, /ms pass/);
	element.remove();
});

test("paused, time waits to be let pass", async () => {
	const { window, document } = page();
	const element = await put(document, '<tutuca-bench src="jar.js" paused></tutuca-bench>');
	click(window, buttonCalled(place(element).shadowRoot, "Time"));
	await settled(element);
	assert.equal(element.stage.subject.isWaiting, false);
	click(window, buttonCalled(element.shadowRoot, "Let it pass"));
	await settled(element);
	assert.equal(place(element).shadowRoot.querySelector(".time").textContent, "too late");
	element.remove();
});

test("a module that can't be imported says so", async () => {
	const { document } = page();
	const element = await put(document, '<tutuca-bench src="missing.js"></tutuca-bench>');
	assert.match(
		element.shadowRoot.querySelector('[role="alert"]').textContent,
		/missing\.js can't be imported/,
	);
	assert.equal(place(element), null);
	element.remove();
});

test("a storybook lists the books its links say, and has the one open on its bench", async () => {
	const { window, document } = page();
	const element = await put(
		document,
		`<tutuca-storybook>
			<a href="jar.js">Jar</a>
			<a href="planted.js">Planted</a>
		</tutuca-storybook>`,
	);
	const root = () => element.ui.host.root;
	assert.deepEqual(
		root().books.map((book) => book.title),
		["Jar", "Planted"],
	);
	assert.equal(root().open, "jar.js");
	assert.equal(place(element).getAttribute("name"), "stage 1");
	assert.equal(cookies(element), "1");
	click(window, buttonCalled(element.shadowRoot, "Planted"));
	await settled(element);
	assert.equal(root().open, "planted.js");
	assert.equal(place(element).getAttribute("name"), "stage 2");
	// The book of the one open is the one explored.
	click(window, buttonCalled(element.shadowRoot, "Explore every way"));
	await settled(element);
	assert.equal(root().bench.explorations[0].ok, false);
	element.remove();
});

test("the class names of every book's views are compiled once, one sheet every place has", async () => {
	const compiled = [];
	const { window, document } = page({
		compileClasses: (names) => {
			compiled.push([...names].sort());
			return names.map((name) => `.${name} { order: 1; }`).join("\n");
		},
	});
	const element = await put(
		document,
		`<tutuca-storybook>
			<a href="jar.js">Jar</a>
			<a href="planted.js">Planted</a>
			<a href="missing.js">Missing</a>
		</tutuca-storybook>`,
	);
	await element.collected;
	await settled(element);
	// Every book's, at once: the one that can't be imported is said when it is opened.
	assert.deepEqual(compiled, [["cookies", "jar", "plain", "red", "time"]]);
	const sheetOf = () => place(element).shadowRoot.adoptedStyleSheets;
	assert.equal(sheetOf().length, 1);
	const [sheet] = sheetOf();
	assert.match([...sheet.cssRules].map((rule) => rule.cssText).join(" "), /\.red/);
	assert.equal(cookies(element), "1");
	click(window, buttonCalled(element.shadowRoot, "Planted"));
	await settled(element);
	assert.equal(place(element).getAttribute("name"), "stage 2");
	// The same sheet, and nothing compiled again.
	assert.equal(sheetOf()[0], sheet);
	assert.equal(compiled.length, 1);
	element.remove();
});

test("a bench alone compiles the class names of its example's views", async () => {
	const compiled = [];
	const { document } = page({
		compileClasses: (names) => {
			compiled.push([...names].sort());
			return "";
		},
	});
	const element = await put(document, '<tutuca-bench src="planted.js"></tutuca-bench>');
	assert.deepEqual(compiled, [["cookies", "jar", "red", "time"]]);
	assert.equal(place(element).shadowRoot.adoptedStyleSheets.length, 1);
	element.remove();
});

test("the elements are defined once in a window", () => {
	const { window } = page();
	const again = defineBenchElements(window);
	assert.equal(again.BenchElement, window.customElements.get("tutuca-bench"));
	assert.equal(again.StorybookElement, window.customElements.get("tutuca-storybook"));
});

// margaui's css gives each shadow root its default theme on `:host`: what the page says of it
// is inherited over that, and what it doesn't is left to margaui.
test("a place has the page's theme over the default the css gives it", () => {
	const page = { "--color-base-100": "#0a0a0a", "--radius-box": " 0.5rem" };
	const window = {
		document: { documentElement: {} },
		getComputedStyle: () => ({ getPropertyValue: (name) => page[name] ?? "" }),
	};
	const css = `@layer theme { :root, :host { --color-base-100: oklch(100% 0 0); --spacing: 0.25rem;
	--radius-box: 0.25rem; } } .p-2 { padding: calc(var(--spacing) * 2); }`;
	assert.equal(
		pageTheme(window, css),
		":host { --color-base-100: inherit; --radius-box: inherit; }",
	);
	assert.equal(pageTheme(window, ".p-2 { padding: 0.5rem; }"), "");
});

test("an example that says who answers it is shown, and shown again when it is loaded again", async () => {
	const { window } = new JSDOM("<body></body>", { url: "https://example.test/site/index.html" });
	const made = jarModule({ withBook: false });
	const scope = new ComponentScope("jar");
	scope.registerComponent(made.default.specs[0]);
	const asks = [answer(WhatTime, () => "noon")];
	const module = { default: { ...made.default, root: scope.make("Jar"), asks } };
	defineBenchElements(window, { importModule: () => Promise.resolve(module) });
	const element = await put(window.document, '<tutuca-bench src="jar.js"></tutuca-bench>');
	for (let load = 0; load < 2; load++) {
		assert.equal(cookies(element), "0");
		click(window, buttonCalled(place(element).shadowRoot, "Time"));
		await settled(element);
		assert.equal(place(element).shadowRoot.querySelector(".time").textContent, "noon");
		await element.load("jar.js");
		await settled(element);
	}
	element.remove();
	await settled(element);
	assert.equal(scope.askHandlerFor(WhatTime), null);
});

test("what a bench shows has its target, and a tab of no panel is the stage", async () => {
	const { document } = page();
	const element = await put(document, '<tutuca-bench src="jar.js" tab="nowhere"></tutuca-bench>');
	assert.equal(element.ui.host.root.tab, "stage");
	const { app } = place(element).place;
	assert.equal(app.target, element.stage.subject.driver.target);
	assert.equal(app.host, element.stage.subject.driver.host);
});
