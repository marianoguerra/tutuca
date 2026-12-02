// How long an update takes on a page, keeping nothing, keeping trees (extra/tree-cache) and
// keeping trees and vnodes (extra/lowering too).
// It touches no DOM of its own: scripts/bench-cache.js runs it on jsdom, cache.html in a browser.
import { MemoLowering } from "../../src/extra/lowering.js";
import { IdentityCache } from "../../src/extra/tree-cache.js";
import { component, defineViews } from "../../src/porcelain/component.js";
import { abstractPath } from "../../src/porcelain/path.js";
import { Schema } from "../../src/porcelain/schema.js";
import { html } from "../../src/porcelain/tags.js";
import { $if, field, provided, render, renderEach } from "../../src/porcelain/view.js";
import { update } from "../../src/record.js";
import { DomTarget } from "../../src/target/dom.js";

const { div, ul, li, span, b } = html.tags;

const itemSpec = component({ name: "Item", model: Schema.Struct({ n: Schema.Number }) }).make({
	view: li({ class: "item" }, span(field("n")), b("item")),
});
const readerSpec = component({ name: "Reader", model: Schema.Struct({ n: Schema.Number }) }).make({
	view: li({ class: "item" }, span(field("n")), b(provided("unit"))),
});
const listSpec = component({
	name: "List",
	model: Schema.Struct({ items: Schema.Array(Schema.Component(itemSpec)) }),
}).make({
	view: ul(renderEach("items")),
});
const providerSpec = component({
	name: "Provider",
	model: Schema.Struct({ unit: Schema.Number, items: Schema.Array(Schema.Component(readerSpec)) }),
	provides: { unit: "unit" },
}).make({
	view: ul(renderEach("items")),
});
const branchSpec = component({
	name: "Branch",
	model: Schema.Struct({ n: Schema.Number, kids: Schema.Array(Schema.Component()) }),
}).make({
	view: div(span(field("n")), renderEach("kids")),
});
const tabsSpec = component({
	name: "Tabs",
	model: Schema.Struct({
		showsFirst: Schema.Boolean,
		first: Schema.Component(listSpec),
		second: Schema.Component(listSpec),
	}),
}).make({
	view: div(
		$if(field("showsFirst"), render(abstractPath("first")), render(abstractPath("second"))),
	),
});
const specs = [itemSpec, readerSpec, listSpec, providerSpec, branchSpec, tabsSpec];

const items = (spec, count) => Array.from({ length: count }, (_, n) => spec.make({ n }));
const makeList = (size) => listSpec.make({ items: items(itemSpec, size) });
// A tree of two kids at each of its levels, with about as many components as a list has.
const makeBranch = (levels) =>
	branchSpec.make({ kids: levels === 0 ? [] : [makeBranch(levels - 1), makeBranch(levels - 1)] });

// Each shape: where it starts, and the root after its update number `turn`.
const shapesOf = (size) => {
	const levels = Math.max(1, Math.round(Math.log2(size + 1)) - 1);
	return [
		{
			name: "list, one item edited",
			make: () => makeList(size),
			next: (root, turn) =>
				update(root, (draft) => {
					draft.items[(turn * 7) % size].n += 1;
				}),
		},
		{
			name: `tree of ${2 ** (levels + 1) - 1}, one leaf edited`,
			make: () => makeBranch(levels),
			next: (root, turn) =>
				update(root, (draft) => {
					let branch = draft;
					for (let level = 0; level < levels; level++) branch = branch.kids[(turn >> level) & 1];
					branch.n += 1;
				}),
		},
		{
			name: "list reading a provided value, one item edited",
			make: () => providerSpec.make({ items: items(readerSpec, size) }),
			next: (root, turn) =>
				update(root, (draft) => {
					draft.items[(turn * 7) % size].n += 1;
				}),
		},
		{
			name: "two tabs, switched every update",
			make: () =>
				tabsSpec.make({ showsFirst: true, first: makeList(size), second: makeList(size) }),
			next: (root) =>
				update(root, (draft) => {
					draft.showsFirst = !draft.showsFirst;
				}),
		},
		{
			name: "worst case: every item reads a provided value that changes",
			make: () => providerSpec.make({ items: items(readerSpec, size) }),
			next: (root) =>
				update(root, (draft) => {
					draft.unit += 1;
				}),
		},
	];
};

const WAYS = [
	{ name: "nothing kept", set: () => {} },
	{
		name: "trees",
		set: (target) => {
			target.cache = new IdentityCache();
		},
	},
	{
		name: "trees and vnodes",
		set: (target) => {
			target.cache = new IdentityCache();
			target.lowering = new MemoLowering();
		},
	},
];

// The mean time of an update, in milliseconds, and of the making of its tree alone: what
// `target.render(root)` does, in its two steps. `container` is an empty element to show it in.
const measure = (shape, way, container, updates) => {
	const target = defineViews(new DomTarget(container), specs);
	way.set(target);
	let root = shape.make();
	target.render(root);
	let whole = 0;
	let making = 0;
	for (let turn = 0; turn < updates; turn++) {
		root = shape.next(root, turn);
		const start = performance.now();
		const tree = target.treeOf(root);
		const made = performance.now();
		target.display(tree);
		whole += performance.now() - start;
		making += made - start;
	}
	container.replaceChildren();
	return { whole: whole / updates, tree: making / updates };
};

const ms = (value) => (value < 1 ? value.toFixed(3) : value.toFixed(1));

// Every shape measured every way, as the lines of a table. makeContainer() gives an empty
// element to show a shape in.
export const benchLines = ({ items, updates, makeContainer }) => {
	const lines = [
		`${items} items, mean of ${updates} updates, ms: an update (making its tree)`,
		"",
		`| shape | ${WAYS.map((way) => way.name).join(" | ")} |`,
		`| --- | ${WAYS.map(() => "---").join(" | ")} |`,
	];
	for (const shape of shapesOf(items)) {
		// Once unmeasured, so that no way pays for what the first one compiled.
		for (const way of WAYS) measure(shape, way, makeContainer(), Math.min(updates, 5));
		const [none, ...kept] = WAYS.map((way) => measure(shape, way, makeContainer(), updates));
		const cells = [
			`${ms(none.whole)} (${ms(none.tree)})`,
			...kept.map(
				({ whole, tree }) => `${ms(whole)} (${ms(tree)}), ${(none.whole / whole).toFixed(1)}x`,
			),
		];
		lines.push(`| ${shape.name} | ${cells.join(" | ")} |`);
	}
	return lines;
};
