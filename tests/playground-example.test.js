import assert from "node:assert/strict";
import { test } from "node:test";
// biome-ignore lint/correctness/noUnresolvedImports: jsdom uses conditional exports that Node resolves.
import { JSDOM } from "jsdom";
import { ComponentScope, ComponentSpec } from "../src/component.js";
import { TextTarget } from "../src/extra/to-html.js";
import { MessageHandler } from "../src/handler.js";
import { AppPlace } from "../src/playground/app-element.js";
import { APP_TITLE, Example, exampleOf } from "../src/playground/example.js";
import { component, defineViews } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { book, byRole, byText, clicks, shows, story } from "../src/porcelain/story.js";
import { html } from "../src/porcelain/tags.js";
import { field, send } from "../src/porcelain/view.js";
import { infoOf } from "../src/record.js";
import { NumberType } from "../src/schema.js";

const { div, span, button } = html.tags;

const counter = component({ name: "Counter", model: Schema.Struct({ count: Schema.Int }) }).make({
	on: {
		inc: (draft) => {
			draft.count += 1;
		},
	},
	view: div(span(field("count")), button({ "on:click": send("inc") }, "+")),
});
const counterBook = () =>
	book("Counter", {
		stories: [
			story("plus adds one", {
				make: () => counter.make(),
				acts: [clicks(byRole("button", "+")), shows(byText("1"))],
			}),
			story("plus adds two", {
				make: () => counter.make(),
				acts: [clicks(byRole("button", "+")), shows(byText("2")), shows(byText("3"))],
			}),
		],
	});

const sevenBook = (said = {}) =>
	book("Counter", {
		...said,
		stories: [
			story("starts at zero", { make: () => counter.make() }),
			story("starts at seven", { make: () => counter.make({ count: 7 }) }),
		],
	});

test("a module's default export is its example", () => {
	const example = exampleOf({ default: { root: counter.make(), specs: [counter], budget: 8 } });
	assert.ok(example instanceof Example);
	assert.deepEqual(example.specs, [counter]);
	assert.equal(example.book, null);
	assert.deepEqual(example.hostOptions, { budget: 8 });
});

test("a module that says none throws, and says how one is said", () => {
	const none = new Error("The module says no example: export default { root, specs }");
	assert.throws(() => exampleOf({}), none);
	assert.throws(() => exampleOf({ default: () => {} }), none);
	assert.throws(() => exampleOf({ default: { specs: [counter] } }), none);
	assert.throws(() => exampleOf({ default: { specs: [counter], book: book("Counter") } }), none);
});

test("what is shown of an example is one of its stories, and its root when it has none", () => {
	const told = exampleOf({ default: { specs: [counter], book: sevenBook() } });
	assert.equal(told.root, null);
	assert.deepEqual(told.titles, ["starts at zero", "starts at seven"]);
	assert.equal(told.make().count, 0);
	assert.equal(told.make("starts at seven").count, 7);
	assert.throws(() => told.make("App"), new Error("No story named App"));
	const root = counter.make({ count: 3 });
	const untold = new Example({ root, specs: [counter] });
	assert.deepEqual(untold.titles, [APP_TITLE]);
	assert.equal(untold.make(), root);
	// A story is where its acts leave it, and where it failed when it did.
	const acted = new Example({ specs: [counter], book: counterBook() });
	assert.equal(acted.make("plus adds one").count, 1);
	assert.equal(acted.make("plus adds two").count, 1);
	assert.equal(acted.runStories()[0].driver.host.root, acted.make("plus adds one"));
	// With stories, the root is not what a page shows.
	const both = new Example({ root, specs: [counter], book: sevenBook() });
	assert.deepEqual(both.titles, ["starts at zero", "starts at seven"]);
	assert.equal(both.make().count, 0);
});

test("a story is shown in a place, from what it makes or from a root given, with its handlers", () => {
	const { window } = new JSDOM("<div></div><div></div>");
	const [one, two] = window.document.querySelectorAll("div");
	const example = new Example({
		specs: [counter],
		book: sevenBook({ on: { told: () => {} } }),
		requestTurn: () => {},
		on: { other: () => {} },
	});
	const shown = example.show(new AppPlace("a", one), { title: "starts at seven" });
	assert.equal(one.querySelector("span").textContent, "7");
	assert.deepEqual(Object.keys(shown.host.on).sort(), ["other", "told"]);
	const root = counter.make({ count: 9 });
	example.show(new AppPlace("b", two), { title: "starts at seven", root });
	assert.equal(two.querySelector("span").textContent, "9");
});

test("a story starts as it makes it, and where this example left it", () => {
	const example = new Example({ specs: [counter], book: sevenBook() });
	assert.equal(example.start("starts at seven").root.count, 7);
	const root = counter.make({ count: 4 });
	assert.deepEqual(example.start("starts at seven", { root, example }), { root, changes: [] });
});

// The counter after an edit: another spec of the same name, which counts by two and has a step.
const editedCounter = (fields = { count: Schema.Int, step: Schema.Int.annotate({ default: 2 }) }) =>
	component({ name: "Counter", model: Schema.Struct(fields) }).make({
		on: {
			inc: (draft) => {
				draft.count += 2;
			},
		},
		view: div(span(field("count")), button({ "on:click": send("inc") }, "+")),
	});
const sevenBookOf = (spec) =>
	book("Counter", {
		stories: [story("starts at seven", { make: () => spec.make({ count: 7 }) })],
	});
const NOT_CARRIED = "Started again, as it couldn't be carried: ";

test("what another example left is made again with this one's components", () => {
	const before = new Example({ specs: [counter], book: sevenBook() });
	const edited = editedCounter();
	const example = new Example({ specs: [edited], book: sevenBookOf(edited) });
	const from = { root: counter.make({ count: 4 }), example: before };
	const { root, changes } = example.start("starts at seven", from);
	assert.ok(infoOf(root).isOf(edited));
	assert.equal(root.count, 4);
	assert.equal(root.step, 2);
	assert.deepEqual(changes, ["step is new: it starts at its default"]);
	// And again by the one after: what it was made in finds it now.
	const again = editedCounter({ count: Schema.String.annotate({ default: "none" }) });
	const after = new Example({ specs: [again], book: sevenBookOf(again) });
	const next = after.start("starts at seven", { root, example });
	assert.equal(next.root.count, "none");
	assert.deepEqual(next.changes, [
		"step is gone",
		'count was 4, which it can\'t be now: it is "none"',
	]);
});

test("components in components are carried, each to the one of its name", () => {
	const pairOf = (item) =>
		component({
			name: "Pair",
			model: Schema.Struct({ items: Schema.Array(Schema.Component(item)) }),
		}).make({ view: div() });
	const pair = pairOf(counter);
	const before = new Example({ specs: [counter, pair], root: pair.make() });
	const edited = editedCounter();
	const editedPair = pairOf(edited);
	const example = new Example({ specs: [edited, editedPair], root: editedPair.make() });
	const left = pair.make({ items: [counter.make({ count: 1 }), counter.make({ count: 2 })] });
	const { root, changes } = example.start(APP_TITLE, { root: left, example: before });
	assert.ok(infoOf(root).isOf(editedPair));
	assert.deepEqual(
		root.items.map((item) => [infoOf(item).isOf(edited), item.count, item.step]),
		[
			[true, 1, 2],
			[true, 2, 2],
		],
	);
	assert.deepEqual(changes, [
		"items.0.step is new: it starts at its default",
		"items.1.step is new: it starts at its default",
	]);
});

test("what was made in a scope is made again in the scope the story makes it in now", () => {
	const scopedOf = (spec) => {
		const scope = new ComponentScope("counters");
		scope.registerComponent(spec);
		return scope;
	};
	const scopedBook = (spec) =>
		book("Counter", { stories: [story("scoped", { make: () => scopedOf(spec).make(spec) })] });
	const before = new Example({ specs: [counter], book: scopedBook(counter) });
	const edited = editedCounter();
	const example = new Example({ specs: [edited], book: scopedBook(edited) });
	const left = scopedOf(counter).make(counter, { count: 5 });
	const { root } = example.start("scoped", { root: left, example: before });
	assert.equal(root.count, 5);
	assert.equal(infoOf(root).scope.name, "counters");
	assert.equal(infoOf(root).scope.find("components", "Counter"), edited);
});

test("what can't be made again is started again, and why is said", () => {
	const before = new Example({ specs: [counter], book: sevenBook() });
	const left = { root: counter.make({ count: 4 }), example: before };
	// The story makes another component now.
	const jar = component({ name: "Jar", model: Schema.Struct({ cookies: Schema.Int }) }).make({
		view: div(),
	});
	const edited = editedCounter();
	const other = new Example({
		specs: [edited, jar],
		book: book("Jar", { stories: [story("starts at seven", { make: () => jar.make() })] }),
	});
	const started = other.start("starts at seven", left);
	assert.ok(infoOf(started.root).isOf(jar));
	assert.deepEqual(started.changes, [`${NOT_CARRIED}it was a Counter, and starts as a Jar now`]);
	// Its component is gone.
	const gone = new Example({ specs: [jar], root: jar.make() });
	assert.deepEqual(gone.start(APP_TITLE, left).changes, [
		`${NOT_CARRIED}it was a Counter, and starts as a Jar now`,
	]);
	// It holds a component the example before didn't say among its specs.
	const unsaid = new Example({ specs: [], book: sevenBook() });
	const from = { root: left.root, example: unsaid };
	const fresh = new Example({ specs: [edited], book: sevenBookOf(edited) });
	const { root, changes } = fresh.start("starts at seven", from);
	assert.equal(root.count, 7);
	assert.ok(changes[0].startsWith(`${NOT_CARRIED}The root is a Counter made in no scope`));
});

test("an example is shown in a place as an app", () => {
	const { window } = new JSDOM("<div></div>");
	const place = new AppPlace("counter", window.document.querySelector("div"));
	const example = new Example({ root: counter.make(), specs: [counter], requestTurn: () => {} });
	const shown = example.show(place);
	assert.equal(place.app, shown);
	assert.equal(place.container.querySelector("span").textContent, "0");
	place.container
		.querySelector("button")
		.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	assert.equal(shown.host.root.count, 1);
});

test("its stories are run with its views, each to what became of its acts", () => {
	const example = new Example({ root: counter.make(), specs: [counter], book: counterBook() });
	const [first, second] = example.runStories();
	assert.equal(first.ok, true);
	assert.equal(second.ok, false);
	assert.deepEqual(
		second.results.map((result) => result.outcome),
		["ok", "failed", "skipped"],
	);
	assert.equal(first.driver.host.isStopped, true);
	assert.deepEqual(new Example({ root: counter.make() }).runStories(), []);
});

test("specs written without views are given them by views: shown, run and linted with them", () => {
	const plain = new ComponentSpec("Plain", {
		fields: { count: new NumberType() },
		on: {
			inc: new MessageHandler((draft) => {
				draft.count += 1;
			}),
		},
	});
	const view = div(span(field("count")), button({ "on:click": send("inc") }, "+"));
	const example = new Example({
		root: plain.make(),
		specs: [plain],
		views: (target) => target.define(plain, { main: view }),
		book: book("Plain", {
			stories: [
				story("plus adds one", {
					make: () => plain.make(),
					acts: [clicks(byRole("button", "+")), shows(byText("1"))],
				}),
			],
		}),
		requestTurn: () => {},
	});
	assert.equal(example.target().views.get(plain).main, view);
	assert.deepEqual(example.lint().map(String), []);
	assert.equal(example.runStories()[0].ok, true);
	const { window } = new JSDOM("<div></div>");
	const place = new AppPlace("plain", window.document.querySelector("div"));
	// Shown as its first story leaves it.
	example.show(place);
	assert.equal(place.container.querySelector("span").textContent, "1");
});

test("a book that says what shows it is run with that", () => {
	let made = 0;
	const target = () => {
		made += 1;
		return defineViews(new TextTarget("dom"), counter);
	};
	const staged = book("Counter", {
		target,
		stories: [story("starts at zero", { make: () => counter.make(), acts: [shows(byText("0"))] })],
	});
	const [run] = new Example({ root: counter.make(), specs: [counter], book: staged }).runStories();
	assert.equal(made, 1);
	assert.equal(run.ok, true);
});

test("lint finds what is wrong in its views without running them", () => {
	const broken = component({ name: "Broken", model: Schema.Struct({ count: Schema.Int }) }).make({
		view: div(span(field("cuont")), button({ "on:click": send("inc") }, "+")),
	});
	const issues = new Example({ root: broken.make(), specs: [broken] }).lint();
	assert.ok(issues.length >= 2);
	assert.ok(issues.every((issue) => issue.component === "Broken"));
	assert.deepEqual(new Example({ root: counter.make(), specs: [counter] }).lint(), []);
});
