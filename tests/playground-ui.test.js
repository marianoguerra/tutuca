import assert from "node:assert/strict";
import { test } from "node:test";
import { benchScope } from "../src/bench/ui.js";
import { lint } from "../src/extra/lint.js";
import { TextTarget } from "../src/extra/to-html.js";
import { playgroundSpecs, playgroundStyles } from "../src/playground/ui.js";
import { defineViews } from "../src/porcelain/component.js";
import {
	book,
	byAttr,
	byRole,
	byTag,
	clicks,
	has,
	receives,
	sends,
	shows,
	showsNo,
	story,
} from "../src/porcelain/story.js";

const target = () => defineViews(new TextTarget("dom"), playgroundSpecs);
// A playground with nothing on its bench: what the bench does with something on it is the
// bench's to say (tests/bench-ui.test.js).
const make = () => {
	const scope = benchScope(playgroundSpecs);
	return scope.make("Playground", { bench: scope.make("Bench") });
};

const playgroundBook = book("Playground", {
	target,
	stories: [
		story("the files of an example are its tabs, the first open", {
			make,
			acts: [
				sends("sourced", { files: ["counter.js", "parts/row.js"] }),
				shows(byAttr("class", "file open"), { text: "counter.js" }),
				shows(byAttr("class", "file"), { text: "parts/row.js" }),
				clicks(byRole("button", "parts/row.js")),
				shows(byAttr("class", "file open"), { text: "parts/row.js" }),
				receives({ name: "fileOpened", args: { name: "parts/row.js" } }),
			],
		}),
		story("running and resetting are the page's to do: it is told", {
			make,
			acts: [
				clicks(byRole("button", "Run")),
				receives({ name: "runWanted", args: {} }),
				clicks(byRole("button", "Reset")),
				receives({ name: "resetWanted", args: {} }),
			],
		}),
		story("beside the code is a bench, with nothing on it until the source ran", {
			make,
			acts: [
				shows(byAttr("class", "bench")),
				showsNo(byTag("tutuca-app")),
				sends("ran"),
				has({ runs: 1 }),
			],
		}),
		story("a source that fails says why, until one runs", {
			make,
			acts: [
				sends("failed", { why: "SyntaxError: Unexpected token" }),
				shows(byRole("alert"), { text: "SyntaxError: Unexpected token" }),
				sends("ran"),
				showsNo(byRole("alert")),
			],
		}),
		story("the code is hidden and shown", {
			make,
			acts: [
				clicks(byRole("button", "Hide code")),
				shows(byAttr("class", "code"), { attrs: { hidden: true } }),
				shows(byAttr("class", "playground collapsed")),
				clicks(byRole("button", "Show code")),
				shows(byAttr("class", "playground")),
			],
		}),
	],
});

for (const told of playgroundBook.stories) test(told.fullTitle, () => void told.check());

test("lint finds nothing wrong in the playground's own views", () => {
	assert.deepEqual(lint(target()).map(String), []);
});

test("its look is the text of a stylesheet", () => {
	assert.match(playgroundStyles, /:host \{/);
});
