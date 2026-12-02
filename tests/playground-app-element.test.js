import assert from "node:assert/strict";
import { test } from "node:test";
// biome-ignore lint/correctness/noUnresolvedImports: jsdom uses conditional exports that Node resolves.
import { JSDOM } from "jsdom";
import { APP_WANTED, AppPlace, defineAppElement } from "../src/playground/app-element.js";
import { app } from "../src/porcelain/app.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { html } from "../src/porcelain/tags.js";
import { field, send } from "../src/porcelain/view.js";

const { div, span, button, input } = html.tags;

const counter = component({ name: "Counter", model: Schema.Struct({ count: Schema.Int }) }).make({
	on: {
		inc: (draft) => {
			draft.count += 1;
		},
	},
	view: div(span(field("count")), button({ "on:click": send("inc") }, "+")),
});

// A page whose body answers for the names it is given, and what it showed.
const pageAnswering = (names) => {
	const { window } = new JSDOM("<body></body>");
	defineAppElement(window);
	const shown = [];
	window.document.body.addEventListener(APP_WANTED, ({ detail: place }) => {
		if (!names.includes(place.name)) return;
		const options = { root: counter.make(), container: place.container, specs: [counter] };
		shown.push(place.show(app({ ...options, requestTurn: () => {} })));
	});
	return { window, document: window.document, shown };
};
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test("a place asks for the app of its name when it joins a page, and shows the answer", () => {
	const { document, shown, window } = pageAnswering(["counter"]);
	document.body.innerHTML = '<tutuca-app name="counter"></tutuca-app>';
	const element = document.querySelector("tutuca-app");
	assert.equal(shown.length, 1);
	assert.ok(element.place instanceof AppPlace);
	assert.equal(element.place.app, shown[0]);
	const { container } = element.place;
	assert.equal(container.getRootNode(), element.shadowRoot);
	assert.equal(container.querySelector("span").textContent, "0");
	// What happens in the shadow root arrives as it does on any page.
	container
		.querySelector("button")
		.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	assert.equal(container.querySelector("span").textContent, "1");
	// The page's own tree has nothing of the app in it.
	assert.equal(document.querySelector("span"), null);
});

test("with no answer it says so", () => {
	const { document, shown } = pageAnswering([]);
	document.body.innerHTML = '<tutuca-app name="nobody"></tutuca-app>';
	const element = document.querySelector("tutuca-app");
	assert.equal(shown.length, 0);
	assert.equal(element.place.app, null);
	assert.equal(element.shadowRoot.textContent, 'No app for "nobody"');
});

test("defining it again gives the class that is there", () => {
	const { window } = new JSDOM("");
	assert.equal(defineAppElement(window), defineAppElement(window));
});

test("the ask goes out of a shadow root the place is in", () => {
	const { document, shown } = pageAnswering(["counter"]);
	const outer = document.body.appendChild(document.createElement("div"));
	outer.attachShadow({ mode: "open" }).innerHTML = '<tutuca-app name="counter"></tutuca-app>';
	assert.equal(shown.length, 1);
});

test("a new name asks again, and the app of the old one is stopped and detached", () => {
	const { document, shown, window } = pageAnswering(["counter", "other"]);
	document.body.innerHTML = '<tutuca-app name="counter"></tutuca-app>';
	const element = document.querySelector("tutuca-app");
	const old = element.place.container;
	element.setAttribute("name", "other");
	assert.equal(shown.length, 2);
	assert.equal(shown[0].host.isStopped, true);
	assert.equal(shown[0].target.listenedTypes.size, 0);
	assert.equal(old.isConnected, false);
	const button = element.place.container.querySelector("button");
	button.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	assert.equal(shown[1].host.root.count, 1);
});

test("leaving the page stops the app; being moved in it keeps it", async () => {
	const { document, shown } = pageAnswering(["counter"]);
	document.body.innerHTML = '<tutuca-app name="counter"></tutuca-app><section></section>';
	const element = document.querySelector("tutuca-app");
	document.querySelector("section").append(element);
	await tick();
	assert.equal(shown.length, 1);
	assert.equal(element.place.app, shown[0]);
	assert.equal(shown[0].host.isStopped, false);
	element.remove();
	await tick();
	assert.equal(element.place, null);
	assert.equal(shown[0].host.isStopped, true);
	// Joining again asks again.
	document.body.append(element);
	assert.equal(shown.length, 2);
});

test("an app is stopped as whoever made it says: one with more to stop stops that too", async () => {
	const { window } = new JSDOM("<body></body>");
	defineAppElement(window);
	const stopped = [];
	window.document.body.addEventListener(APP_WANTED, ({ detail: place }) => {
		const options = { root: counter.make(), container: place.container, specs: [counter] };
		const made = app({ ...options, requestTurn: () => {} });
		// As `effect/app` does: its own stop, and then what it holds besides.
		const stop = async () => {
			made.stop();
			await tick();
			stopped.push("disposed");
		};
		place.show({ ...made, stop });
	});
	window.document.body.innerHTML = '<tutuca-app name="counter"></tutuca-app>';
	const element = window.document.querySelector("tutuca-app");
	const shown = element.place.app;
	element.remove();
	await tick();
	assert.equal(shown.host.isStopped, true);
	assert.equal(shown.target.listenedTypes.size, 0);
	await tick();
	assert.deepEqual(stopped, ["disposed"]);
});

test("a place's styles are its own, before what it shows", () => {
	const { document } = pageAnswering(["counter"]);
	document.body.innerHTML = '<tutuca-app name="counter"></tutuca-app>';
	const { place, shadowRoot } = document.querySelector("tutuca-app");
	const style = place.addStyles("span { color: red }");
	assert.equal(shadowRoot.firstChild, style);
	assert.equal(style.nextSibling, place.container);
	assert.equal(document.querySelector("style"), null);
});

test("the focused attr gives the focus in a shadow root, once", () => {
	const { window } = new JSDOM("<body></body>");
	defineAppElement(window);
	const form = component({ name: "Form", model: Schema.Struct({ count: Schema.Int }) }).make({
		on: {
			inc: (draft) => {
				draft.count += 1;
			},
		},
		view: div(input({ focused: true, "on:input": send("inc") }), span(field("count"))),
	});
	let shown = null;
	window.document.body.addEventListener(APP_WANTED, ({ detail: place }) => {
		const options = { root: form.make(), container: place.container, specs: [form] };
		shown = place.show(app({ ...options, cache: false, requestTurn: () => {} }));
	});
	window.document.body.innerHTML = "<tutuca-app></tutuca-app>";
	const element = window.document.querySelector("tutuca-app");
	const box = element.shadowRoot.querySelector("input");
	assert.equal(element.shadowRoot.activeElement, box);
	let focuses = 0;
	box.addEventListener("focus", () => focuses++);
	box.dispatchEvent(new window.Event("input", { bubbles: true }));
	assert.equal(shown.host.root.count, 1);
	assert.equal(focuses, 0);
});
