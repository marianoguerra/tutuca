import assert from "node:assert/strict";
import { test } from "node:test";
import { PathTree, pathTree } from "../src/extra/path-tree.js";
import { TextTarget } from "../src/extra/to-html.js";
import { FieldStep, IndexStep, Path } from "../src/path.js";
import { component, defineViews } from "../src/porcelain/component.js";
import { abstractPath } from "../src/porcelain/path.js";
import { Schema } from "../src/porcelain/schema.js";
import { html } from "../src/porcelain/tags.js";
import {
	each,
	field,
	local,
	provided,
	render,
	renderEach,
	renderItem,
} from "../src/porcelain/view.js";

const { div, ul, li, span } = html.tags;

const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: Schema.Number }),
}).make({
	renders: { text: span(field("count")) },
});
// It shows what whoever is above it provides.
const panelSpec = component({ name: "Panel" }).make({
	renders: { text: div(render(provided("main"))) },
});
const boardSpec = component({
	name: "Board",
	model: Schema.Struct({
		main: Schema.Component(counterSpec),
		counters: Schema.Array(Schema.Component(counterSpec)),
		byName: Schema.Record(Schema.String, Schema.Component(counterSpec)),
		tags: Schema.Array(Schema.String),
		panel: Schema.Component(panelSpec),
	}),
	provides: { main: "main" },
}).make({
	renders: {
		text: div(
			render(abstractPath("main")),
			ul(renderEach("counters")),
			ul(each("byName", li(renderItem()))),
			ul(each("tags", li(local("value")))),
			render(abstractPath("panel")),
		),
	},
});

const shown = () => {
	const root = boardSpec.make({
		main: counterSpec.make({ count: 1 }),
		counters: [counterSpec.make(), counterSpec.make()],
		byName: { ana: counterSpec.make() },
		tags: ["a"],
	});
	const target = defineViews(new TextTarget(), [counterSpec, panelSpec, boardSpec]);
	target.render(root);
	return { root, tree: pathTree(target.tree, root) };
};

test("the places a tree shows, each under the one it is shown from", () => {
	const { tree } = shown();
	assert.equal(
		String(tree),
		[
			"· Board",
			"  .main Counter",
			"  .counters[0] Counter",
			"  .counters[1] Counter",
			'  .byName{"ana"} Counter',
			"  .tags[0]",
			"  .panel Panel",
			"    .panel⟨main⟩ Counter",
		].join("\n"),
	);
});

test("a place has its path, what is there, and its spec's name when it is a component", () => {
	const { root, tree } = shown();
	assert.ok(tree instanceof PathTree);
	assert.equal(tree.value, root);
	assert.equal(tree.component, "Board");
	assert.equal(tree.all().length, 8);
	// What is shown from what is provided is where it really is.
	assert.equal(tree.children[5].children[0].value, root.main);
	const second = tree.at(new Path([new IndexStep("counters", 1)]));
	assert.equal(second.value, root.counters[1]);
	assert.equal(second.component, "Counter");
	assert.deepEqual(second.children, []);
	const tag = tree.children[4];
	assert.equal(tag.value, "a");
	assert.equal(tag.component, null);
	assert.equal(tree.at(new Path([new FieldStep("gone")])), null);
});
