import assert from "node:assert/strict";
import { test } from "node:test";
import { CheckCache, differenceOf } from "../src/extra/check-cache.js";
import { TextTarget } from "../src/extra/to-html.js";
import { IdentityCache } from "../src/extra/tree-cache.js";
import { Message } from "../src/message.js";
import { FieldStep, IndexStep } from "../src/path.js";
import { component, defineViews } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { html } from "../src/porcelain/tags.js";
import { field, provided, renderEach, send } from "../src/porcelain/view.js";
import { update } from "../src/record.js";
import { TreeCache } from "../src/target.js";

const { div, span, button } = html.tags;

const itemSpec = component({ name: "Item", model: Schema.Struct({ text: Schema.String }) }).make({
	renders: {
		text: span(field("text"), provided("unit"), button({ "on:click": send("pick") }, "+")),
	},
});
const listSpec = component({
	name: "List",
	model: Schema.Struct({ unit: Schema.String, items: Schema.Array(Schema.Component(itemSpec)) }),
	provides: { unit: "unit" },
}).make({
	renders: { text: div(renderEach("items")) },
});

const makeList = () =>
	listSpec.make({ unit: "m", items: [itemSpec.make({ text: "a" }), itemSpec.make({ text: "b" })] });

const makeTarget = (inner) => {
	const target = defineViews(new TextTarget(), [itemSpec, listSpec]);
	target.cache = new CheckCache(inner);
	return target;
};

// A cache that is wrong: it keeps the first tree of each component, whatever it reads.
class StaleCache extends TreeCache {
	constructor() {
		super();
		this.trees = new Map();
	}
	treeOf(instance, _view, inherited, evaluate) {
		if (!this.trees.has(instance)) this.trees.set(instance, evaluate(inherited));
		return this.trees.get(instance);
	}
}

test("a cache that keeps what holds is checked at every render, once", () => {
	const target = makeTarget(new IdentityCache());
	let root = makeList();
	target.render(root);
	root = update(root, (draft) => {
		draft.items[1].text = "B";
	});
	target.render(root);
	root = update(root, (draft) => {
		draft.unit = "ft";
		draft.items.push(itemSpec.make({ text: "c" }));
	});
	target.render(root);
	assert.equal(target.cache.checked, 3);
	assert.equal(target.cache.depth, 0);
	assert.match(target.text, /Bft/);
});

test("a cache that keeps what doesn't hold is found out, and where", () => {
	const target = makeTarget(new StaleCache());
	const root = makeList();
	target.render(root);
	const inFeet = update(root, (draft) => {
		draft.unit = "ft";
	});
	// The list's div, the first item's PathNode, its span, the unit's text.
	assert.throws(
		() => target.render(inFeet),
		/A kept tree differs from the tree made again, at tree\.children\.0\.children\.0\.children\.1\.value/,
	);
	assert.equal(target.cache.isMakingAgain, false);
});

test("differenceOf: where two values differ, by the keys that lead there", () => {
	assert.equal(differenceOf(1, 1), null);
	assert.equal(differenceOf(1, 2), "");
	assert.equal(differenceOf(null, {}), "");
	assert.equal(differenceOf([1, [2, 3]], [1, [2, 3]]), null);
	assert.equal(differenceOf([1, [2, 3]], [1, [2, 4]]), ".1.1");
	assert.equal(differenceOf([1], [1, 2]), "");
	assert.equal(differenceOf({ a: 1 }, { b: 1 }, "it"), "it");
	// Two of one class with the same in them are the same; of two classes, they aren't.
	assert.equal(differenceOf(new FieldStep("a"), new FieldStep("a")), null);
	assert.equal(differenceOf(new FieldStep("a"), new IndexStep("a", 0)), "");
	assert.equal(differenceOf(new Message("a", { n: 1 }), new Message("a", { n: 2 })), ".args.n");
	const fn = () => {};
	assert.equal(differenceOf({ fn }, { fn }), null);
	assert.equal(differenceOf({ fn }, { fn: () => {} }), ".fn");
});

test("NaN is the same as NaN", () => {
	assert.equal(differenceOf({ n: Number.NaN }, { n: Number.NaN }), null);
});
