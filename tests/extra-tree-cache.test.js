import assert from "node:assert/strict";
import { test } from "node:test";
import { TextTarget } from "../src/extra/to-html.js";
import { IdentityCache, KeptTree, TrackingInherited } from "../src/extra/tree-cache.js";
import { nodeAt } from "../src/node.js";
import { component, defineViews } from "../src/porcelain/component.js";
import { abstractPath } from "../src/porcelain/path.js";
import { Schema } from "../src/porcelain/schema.js";
import { html } from "../src/porcelain/tags.js";
import { $if, field, provided, pushView, render, renderEach } from "../src/porcelain/view.js";
import { update } from "../src/record.js";
import { Inherited } from "../src/target.js";

const { div, span, b, i } = html.tags;

const itemSpec = component({ name: "Item", model: Schema.Struct({ text: Schema.String }) }).make({
	renders: { text: { main: span(field("text")), edit: b(field("text")) } },
});
// It shows the unit whoever is above it provides, and says so when nobody does.
const readerSpec = component({
	name: "Reader",
	model: Schema.Struct({ label: Schema.String }),
}).make({
	renders: { text: i(field("label"), ":", provided("unit", "none")) },
});
const strictSpec = component({ name: "Strict" }).make({
	renders: { text: i(provided("unit")) },
});
const groupSpec = component({
	name: "Group",
	model: Schema.Struct({
		unit: Schema.String,
		color: Schema.String,
		items: Schema.Array(Schema.Component(itemSpec)),
		readers: Schema.Array(Schema.Component(readerSpec)),
	}),
	provides: { unit: "unit", color: "color" },
}).make({
	renders: { text: div(renderEach("items"), renderEach("readers")) },
});
const outerSpec = component({
	name: "Outer",
	model: Schema.Struct({ unit: Schema.String, inner: Schema.Component(groupSpec) }),
	provides: { unit: "unit" },
}).make({
	renders: { text: div(render(abstractPath("inner"))) },
});
const tabsSpec = component({
	name: "Tabs",
	model: Schema.Struct({
		showsFirst: Schema.Boolean,
		first: Schema.Component(groupSpec),
		second: Schema.Component(groupSpec),
	}),
}).make({
	renders: {
		text: div(
			$if(field("showsFirst"), render(abstractPath("first")), render(abstractPath("second"))),
		),
	},
});
const folderSpec = component({
	name: "Folder",
	model: Schema.Struct({ mode: Schema.String, items: Schema.Array(Schema.Component(itemSpec)) }),
}).make({
	renders: { text: div(pushView(field("mode"), renderEach("items"))) },
});
const specs = [itemSpec, readerSpec, strictSpec, groupSpec, outerSpec, tabsSpec, folderSpec];

const makeGroup = (unit = "m") =>
	groupSpec.make({
		unit,
		color: "red",
		items: [itemSpec.make({ text: "a" }), itemSpec.make({ text: "b" })],
		readers: [readerSpec.make({ label: "x" }), readerSpec.make({ label: "y" })],
	});

// A target that keeps trees, and one that doesn't, to say what the first should show.
const makeTargets = () => {
	const target = defineViews(new TextTarget(), specs);
	target.cache = new IdentityCache();
	return { target, cache: target.cache, plain: defineViews(new TextTarget(), specs) };
};

// What a render of root asked the cache: how many trees it had, how many it made.
const renderCounting = ({ target, cache, plain }, root) => {
	const before = { hits: cache.hits, misses: cache.misses };
	target.render(root);
	plain.render(root);
	assert.equal(target.text, plain.text);
	return { hits: cache.hits - before.hits, misses: cache.misses - before.misses };
};

test("the first render makes every tree; what it shows is what no cache shows", () => {
	const targets = makeTargets();
	assert.deepEqual(renderCounting(targets, makeGroup()), { hits: 0, misses: 5 });
	assert.equal(targets.target.text, "<div><span>a</span><span>b</span><i>x:m</i><i>y:m</i></div>");
});

test("after a change, only what changed and what holds it are made again", () => {
	const targets = makeTargets();
	const first = makeGroup();
	renderCounting(targets, first);
	const before = targets.target.tree;
	const second = update(first, (draft) => {
		draft.items[0].text = "A";
	});
	assert.deepEqual(renderCounting(targets, second), { hits: 3, misses: 2 });
	const after = targets.target.tree;
	// The group's div, an item's PathNode, the item's own tree: the second item's is the one before.
	assert.equal(nodeAt(after, [1, 0]), nodeAt(before, [1, 0]));
	assert.notEqual(nodeAt(after, [0, 0]), nodeAt(before, [0, 0]));
	assert.notEqual(nodeAt(after, [1]), nodeAt(before, [1]));
});

test("a provided value that changed makes again those that read it, and no others", () => {
	const targets = makeTargets();
	const first = makeGroup();
	renderCounting(targets, first);
	const recolored = update(first, (draft) => {
		draft.color = "blue";
	});
	// Nobody reads the color: only the group, which changed, is made again.
	assert.deepEqual(renderCounting(targets, recolored), { hits: 4, misses: 1 });
	const inFeet = update(recolored, (draft) => {
		draft.unit = "ft";
	});
	assert.deepEqual(renderCounting(targets, inFeet), { hits: 2, misses: 3 });
	assert.equal(
		targets.target.text,
		"<div><span>a</span><span>b</span><i>x:ft</i><i>y:ft</i></div>",
	);
});

test("what a component provides itself hides what is provided above it", () => {
	const targets = makeTargets();
	const first = outerSpec.make({ unit: "km", inner: makeGroup("m") });
	renderCounting(targets, first);
	const second = update(first, (draft) => {
		draft.unit = "mi";
	});
	// The readers read the group's unit, not the outer's: the group's tree holds.
	assert.deepEqual(renderCounting(targets, second), { hits: 1, misses: 1 });
});

test("a provider in between with the very value above costs a tree made again, never a wrong one", () => {
	const targets = makeTargets();
	const first = outerSpec.make({ unit: "m", inner: makeGroup("m") });
	renderCounting(targets, first);
	const second = update(first, (draft) => {
		draft.unit = "mi";
	});
	// The group's tree is taken to have read the outer's "m": it is made again, its own kept.
	assert.deepEqual(renderCounting(targets, second), { hits: 4, misses: 2 });
	assert.match(targets.target.text, /x:m/);
});

test("nothing provided is read too: the same instance under a provider is made again", () => {
	const { target, cache } = makeTargets();
	const reader = readerSpec.make({ label: "x" });
	const alone = target.treeOf(reader);
	assert.equal(target.treeOf(reader), alone);
	const under = target.treeOf(reader, null, new Inherited([], { unit: "m" }));
	assert.notEqual(under, alone);
	assert.equal(under.children.at(-1).value, "m");
	assert.equal(target.treeOf(reader, null, new Inherited([], { unit: "m", other: 1 })), under);
	assert.equal(target.treeOf(reader).children.at(-1).value, "none");
	assert.deepEqual({ hits: cache.hits, misses: cache.misses }, { hits: 2, misses: 3 });
});

test("a tree is kept for each place: a view, under a view stack", () => {
	const targets = makeTargets();
	const first = folderSpec.make({
		mode: "main",
		items: [itemSpec.make({ text: "a" }), itemSpec.make({ text: "b" })],
	});
	renderCounting(targets, first);
	const editing = update(first, (draft) => {
		draft.mode = "edit";
	});
	assert.deepEqual(renderCounting(targets, editing), { hits: 0, misses: 3 });
	assert.equal(targets.target.text, "<div><b>a</b><b>b</b></div>");
	// Back: the folder changed, the items' trees for that place are still kept.
	const back = update(editing, (draft) => {
		draft.mode = "main";
	});
	assert.deepEqual(renderCounting(targets, back), { hits: 2, misses: 1 });
});

test("only so many places are kept of one component: the oldest goes", () => {
	const target = defineViews(new TextTarget(), specs);
	target.cache = new IdentityCache({ places: 2 });
	const item = itemSpec.make({ text: "a" });
	const inPlace = (name) => target.treeOf(item, null, new Inherited([name]));
	const first = inPlace("one");
	const second = inPlace("two");
	inPlace("three");
	assert.equal(inPlace("two"), second);
	assert.notEqual(inPlace("one"), first);
});

test("a tab shown again, unchanged meanwhile, is not made again", () => {
	const targets = makeTargets();
	const first = tabsSpec.make({ showsFirst: true, first: makeGroup("m"), second: makeGroup("s") });
	renderCounting(targets, first);
	const other = update(first, (draft) => {
		draft.showsFirst = false;
	});
	assert.deepEqual(renderCounting(targets, other), { hits: 0, misses: 6 });
	assert.deepEqual(renderCounting(targets, first), { hits: 1, misses: 1 });
});

test("a state from before shows what it showed: what changed since is made again", () => {
	const targets = makeTargets();
	const first = makeGroup();
	renderCounting(targets, first);
	const second = update(first, (draft) => {
		draft.items[1].text = "B";
		draft.readers.pop();
	});
	renderCounting(targets, second);
	assert.deepEqual(renderCounting(targets, first), { hits: 3, misses: 2 });
});

test("another component in its place is another thing: its tree is made", () => {
	const targets = makeTargets();
	const first = makeGroup();
	renderCounting(targets, first);
	const second = update(first, (draft) => {
		draft.items[0] = itemSpec.make({ text: "a" });
	});
	assert.deepEqual(renderCounting(targets, second), { hits: 3, misses: 2 });
});

test("a view that throws leaves the cache as it was between renders", () => {
	const { target, cache } = makeTargets();
	assert.throws(() => target.treeOf(strictSpec.make()), /No component above provides unit/);
	assert.equal(cache.making, null);
	assert.equal(target.treeOf(strictSpec.make(), null, new Inherited([], { unit: "m" })).tag, "i");
});

test("TrackingInherited notes what is read, through a pushed view too", () => {
	const reads = new Map();
	const inherited = new TrackingInherited(["a"], { unit: "m" }, reads);
	const pushed = inherited.pushView("b");
	assert.ok(pushed instanceof TrackingInherited);
	assert.deepEqual(pushed.viewStack, ["b", "a"]);
	assert.deepEqual(pushed.lookupProvided("unit"), { value: "m" });
	assert.equal(inherited.lookupProvided("nope"), null);
	assert.deepEqual([...reads.keys()], ["unit", "nope"]);
	assert.equal(reads.get("unit"), "m");
	assert.equal(typeof reads.get("nope"), "symbol");
});

test("KeptTree: where it was made, and whether it still holds", () => {
	const item = itemSpec.make({ text: "a" });
	const view = span();
	const kept = new KeptTree(item, view, ["edit"], new Map([["unit", "m"]]), span());
	assert.equal(kept.isAt(view, ["edit"]), true);
	assert.equal(kept.isAt(view, []), false);
	assert.equal(kept.isAt(span(), ["edit"]), false);
	assert.equal(kept.holds(item, { unit: "m", color: "red" }), true);
	assert.equal(kept.holds(item, { unit: "ft" }), false);
	assert.equal(kept.holds(item, {}), false);
	const later = update(item, (draft) => {
		draft.text = "b";
	});
	assert.equal(kept.holds(later, { unit: "m" }), false);
});

test("a view defined again is shown wherever it is, whatever was kept of what is around", () => {
	const inner = component({ name: "Inner", model: Schema.Struct({}) }).make();
	const middle = component({
		name: "Middle",
		model: Schema.Struct({ inner: Schema.Component(inner) }),
	}).make();
	const outer = component({
		name: "Outer",
		model: Schema.Struct({ middle: Schema.Component(middle), n: Schema.Number }),
	}).make();
	const { b, i, p } = html.tags;
	const target = new TextTarget();
	target.cache = new IdentityCache();
	target.define(inner, { main: i("old") });
	target.define(middle, { main: p(render(abstractPath("inner"))) });
	target.define(outer, { main: p(field("n"), render(abstractPath("middle"))) });
	const root = outer.make({ n: 0 });
	target.render(root);
	target.define(inner, { main: b("new") });
	target.render(
		update(root, (draft) => {
			draft.n = 1;
		}),
	);
	assert.match(target.text, /<b>new<\/b>/);
});
