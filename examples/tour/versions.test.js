// The three ways each example of the tour is written: that every one listed has its three
// files, and that the one written with Effect is the one written with the extras but for its
// imports and for what holds a component (`Component(x)`, as Effect's `Schema` has none). The
// search differs besides in who answers its ask, which is what it is there to show.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { EXAMPLES } from "../playground/tour.js";

const here = dirname(fileURLToPath(import.meta.url));
const WAYS = ["js", "core.js", "effect.js"];
// Those whose Effect way says more than its imports.
const DIFFER = ["search"];

// A file after the comment it starts with and its imports.
const bodyOf = (file) => {
	const lines = readFileSync(join(here, file), "utf8").split("\n");
	let end = 0;
	let importing = false;
	for (const [at, line] of lines.entries()) {
		if (importing) importing = !line.startsWith("} from");
		else if (line.startsWith("import ")) importing = !line.endsWith(";");
		else if (!(line.startsWith("//") && end === at)) break;
		end = at + 1;
	}
	return lines.slice(end).join("\n");
};

for (const [name] of EXAMPLES) {
	test(`${name} is written the three ways`, () => {
		for (const way of WAYS) assert.ok(existsSync(join(here, `${name}.${way}`)), `${name}.${way}`);
	});
	if (DIFFER.includes(name)) continue;
	test(`${name}.effect.js is ${name}.js but for its imports`, () => {
		const full = bodyOf(`${name}.js`).replaceAll("Schema.Component(", "Component(");
		assert.equal(bodyOf(`${name}.effect.js`), full);
	});
}
