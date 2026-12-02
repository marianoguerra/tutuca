import assert from "node:assert/strict";
import { test } from "node:test";
import { TextTarget } from "../src/extra/to-html.js";
import { component } from "../src/porcelain/component.js";
import { html } from "../src/porcelain/tags.js";
import { ClassNames, classNamesOf, MargauiStyles } from "../src/util/margaui.js";
import { Among } from "../src/util/walk.js";
import { Each, Field, If, Send } from "../src/view.js";

const { div, ul, li, button, label } = html.tags;

const classesOf = (view) => {
	const walker = new ClassNames();
	walker.visit(view);
	return { names: [...walker.classNames].sort(), dynamic: walker.dynamic };
};

test("the class names of a view are the constants in its class attrs", () => {
	const view = div(
		{ class: "flex  gap-2", title: "not-a-class" },
		"text is-not",
		ul({ class: "menu" }, new Each("items", li({ class: "menu-item" }, "x"))),
		label({ className: "label", htmlFor: "nor-this" }),
		button({ class: "btn", on: { click: new Send("go", { to: "nor-that" }) } }),
	);
	assert.deepEqual(classesOf(view).names, ["btn", "flex", "gap-2", "label", "menu", "menu-item"]);
});

test("an If in a class attr gives every branch, and not its test", () => {
	const view = div({
		class: new If(new Field("on"), "btn-primary", new If("test-text", "btn-ghost w-4", null)),
	});
	assert.deepEqual(classesOf(view).names, ["btn-ghost", "btn-primary", "w-4"]);
});

test("what works a class out when evaluated is noted as dynamic", () => {
	const computed = new Field("itemClass");
	const { names, dynamic } = classesOf(div({ class: computed }, div({ class: "card" })));
	assert.deepEqual(names, ["card"]);
	assert.deepEqual(dynamic, [computed]);
});

const makeTarget = () => {
	const target = new TextTarget();
	target.define(component({ name: "Card" }).make(), {
		main: div({ class: "card" }),
		edit: div({ class: "card card-bordered" }),
	});
	return target;
};

test("classNamesOf: every view of a target, and the extra ones", () => {
	assert.deepEqual(classNamesOf(makeTarget()).sort(), ["card", "card-bordered"]);
	assert.deepEqual(classNamesOf(makeTarget(), ["completed editing"]).sort(), [
		"card",
		"card-bordered",
		"completed",
		"editing",
	]);
});

const recordingCompile = () => {
	const compiled = [];
	const compile = (classNames) => {
		compiled.push([...classNames].sort());
		return Promise.resolve(classNames.map((name) => `.${name}{}`).join(""));
	};
	return { compiled, compile };
};

test("MargauiStyles compiles what a target uses into the style once ready", async () => {
	const { compiled, compile } = recordingCompile();
	const style = { textContent: "" };
	const styles = new MargauiStyles(compile, style, { extra: ["selected"] });
	styles.watch(makeTarget());
	await styles.ready;
	assert.deepEqual(compiled, [["card", "card-bordered", "selected"]]);
	assert.equal(style.textContent, ".selected{}.card{}.card-bordered{}");
});

test("MargauiStyles: views defined later are compiled too, a batch of them once", async () => {
	const { compiled, compile } = recordingCompile();
	const style = { textContent: "" };
	const styles = new MargauiStyles(compile, style);
	const target = new TextTarget();
	// Watched before anything is defined: the first views are defined later as any other.
	styles.watch(target);
	target.define(component({ name: "Card" }).make(), { main: div({ class: "card" }) });
	target.define(component({ name: "Badge" }).make(), { main: div({ class: "badge" }) });
	await styles.ready;
	assert.deepEqual(compiled, [["badge", "card"]]);
	// Nothing new: nothing compiled.
	target.define(component({ name: "Other" }).make(), { main: div({ class: "card" }) });
	await styles.ready;
	assert.equal(compiled.length, 1);
	target.define(component({ name: "Menu" }).make(), { main: ul({ class: "menu" }) });
	await styles.ready;
	assert.deepEqual(compiled[1], ["badge", "card", "menu"]);
	assert.equal(style.textContent, ".card{}.badge{}.menu{}");
});

test("MargauiStyles: later says when to compile; run more than once compiles once", async () => {
	const { compiled, compile } = recordingCompile();
	const runs = [];
	const styles = new MargauiStyles(
		compile,
		{ textContent: "" },
		{ later: (run) => runs.push(run) },
	);
	const target = new TextTarget();
	styles.watch(target);
	target.define(component({ name: "Card" }).make(), { main: div({ class: "card" }) });
	target.define(component({ name: "Badge" }).make(), { main: div({ class: "badge" }) });
	// One for watching, one for each define with new names.
	assert.equal(runs.length, 3);
	assert.equal(compiled.length, 0);
	// A debounce calls only the last; calling every one is the same.
	for (const run of runs) run();
	await styles.ready;
	assert.deepEqual(compiled, [["badge", "card"]]);
});

test("MargauiStyles: compiles one after the other, the last written last", async () => {
	const resolves = [];
	const compile = (classNames) =>
		new Promise((resolve) => resolves.push(() => resolve(classNames.join(" "))));
	const style = { textContent: "" };
	const styles = new MargauiStyles(compile, style, { later: (run) => run() });
	const target = new TextTarget();
	target.define(component({ name: "Card" }).make(), { main: div({ class: "card" }) });
	styles.watch(target);
	const first = styles.ready;
	target.define(component({ name: "Badge" }).make(), { main: div({ class: "badge" }) });
	await Promise.resolve();
	resolves[0]();
	await first;
	assert.equal(style.textContent, "card");
	await new Promise((resolve) => setImmediate(resolve));
	resolves[1]();
	await styles.ready;
	assert.equal(style.textContent, "card badge");
});

test("MargauiStyles: what watch returns stops it", async () => {
	const { compiled, compile } = recordingCompile();
	const styles = new MargauiStyles(compile, { textContent: "" });
	const target = makeTarget();
	const stop = styles.watch(target);
	await styles.ready;
	stop();
	target.define(component({ name: "Badge" }).make(), { main: div({ class: "badge" }) });
	await styles.ready;
	assert.equal(compiled.length, 1);
});

test("Target.onDefine: told of each define until what it returns is called", () => {
	const target = new TextTarget();
	const told = [];
	const stop = target.onDefine((spec, views) => told.push([spec.name, Object.keys(views)]));
	const card = component({ name: "Card" }).make();
	target.define(card, { main: div({}), edit: div({}) });
	stop();
	target.define(component({ name: "Badge" }).make(), { main: div({}) });
	assert.deepEqual(told, [["Card", ["main", "edit"]]]);
});

test("what a class may be, said with Among, is among the class names; what it reads isn't", () => {
	const { li, span } = html.tags;
	const spec = component({ name: "Todo" }).make();
	const target = new TextTarget();
	const unsaid = new Field("otherClass");
	target.define(spec, {
		main: li(
			{ class: new Among(new Field("itemClass"), ["", "done wide", "editing"]) },
			span({ class: unsaid, title: new Among(new Field("title"), ["not-a-class"]) }, "x"),
		),
	});
	assert.deepEqual(classNamesOf(target).sort(), ["done", "editing", "wide"]);
	// Only what says nothing of what it may give is left to be told of.
	const walker = new ClassNames();
	walker.visit(target.views.get(spec).main);
	assert.deepEqual(walker.dynamic, [unsaid]);
});
