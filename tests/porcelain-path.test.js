import assert from "node:assert/strict";
import { test } from "node:test";
import {
	AbstractPath,
	FieldStep,
	IndexStep,
	KeyStep,
	Path,
	SelectedItemStep,
} from "../src/path.js";
import { abstractPath, index, key, path, selectedItem } from "../src/porcelain/path.js";

test("a path and an abstract path written short: a name is the step to that field", () => {
	assert.deepEqual(
		path("cart", index("lines", 2), key("byId", "a")),
		new Path([new FieldStep("cart"), new IndexStep("lines", 2), new KeyStep("byId", "a")]),
	);
	assert.deepEqual(path(), new Path());
	assert.deepEqual(
		abstractPath("tabs", selectedItem("tabs", "current")),
		new AbstractPath([new FieldStep("tabs"), new SelectedItemStep("tabs", "current")]),
	);
	const root = { cart: { lines: ["a", "b", "c"] }, tabs: { a: 1, b: 2 }, current: "b" };
	assert.equal(path("cart", index("lines", 2)).getIn(root), "c");
	assert.equal(String(abstractPath(selectedItem("tabs", "current")).resolve(root)), '.tabs{"b"}');
});
