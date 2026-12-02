import assert from "node:assert/strict";
import { test } from "node:test";
import { lint } from "../src/extra/lint.js";
import { TextTarget } from "../src/extra/to-html.js";
import { Example } from "../src/playground/example.js";
import {
	issueSaid,
	playgroundSpec,
	playgroundSpecs,
	playgroundStyles,
	storyRunSpec,
	storySaid,
} from "../src/playground/ui.js";
import { component, defineViews } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import {
	book,
	byAttr,
	byRole,
	byTag,
	byText,
	clicks,
	fires,
	holds,
	receives,
	sends,
	shows,
	showsNo,
	story,
} from "../src/porcelain/story.js";
import { html } from "../src/porcelain/tags.js";
import { field, send } from "../src/porcelain/view.js";

const target = () => defineViews(new TextTarget("dom"), playgroundSpecs);
const PASSED = {
	title: "plus adds one",
	ok: true,
	acts: [{ text: '1. fires click on the button "+"', outcome: "ok", why: "" }],
};
const BROKE = {
	title: "minus takes one",
	ok: false,
	acts: [
		{ text: '1. shows the text "-1"', outcome: "failed", why: "Nothing shown is the text" },
		{ text: "2. holds: it is negative", outcome: "skipped", why: "" },
	],
};
const ISSUE = { level: "error", place: "Counter.main > div", message: "no field named cuont" };
const TITLES = ["plus adds one", "minus takes one"];
const RAN = { stories: [PASSED, BROKE], issues: [ISSUE], titles: TITLES };
const RAN_APP = { stories: [], issues: [], titles: ["App"] };

const playgroundBook = book("Playground", {
	target,
	stories: [
		story("the files of an example are its tabs, the first open", {
			make: () => playgroundSpec.make(),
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
			make: () => playgroundSpec.make(),
			acts: [
				clicks(byRole("button", "Run")),
				receives({ name: "runWanted", args: {} }),
				clicks(byRole("button", "Reset")),
				receives({ name: "resetWanted", args: {} }),
			],
		}),
		story("nothing is asked for until the source ran, then a place of another name each run", {
			make: () => playgroundSpec.make(),
			acts: [
				showsNo(byTag("tutuca-app")),
				sends("ran", RAN_APP),
				shows(byTag("tutuca-app"), { attrs: { name: "run 1: App" } }),
				sends("ran", RAN_APP),
				shows(byTag("tutuca-app"), { attrs: { name: "run 2: App" } }),
				// One alone is shown without a list to pick it from.
				showsNo(byTag("select")),
			],
		}),
		story("the story shown is the first, picked among them, and kept by a run that has it", {
			make: () => playgroundSpec.make(),
			acts: [
				sends("ran", RAN),
				shows(byTag("option"), { count: 2 }),
				shows(byTag("tutuca-app"), { attrs: { name: "run 1: plus adds one" } }),
				fires(byTag("select"), "change", { value: "minus takes one" }),
				shows(byTag("tutuca-app"), { attrs: { name: "run 1: minus takes one" } }),
				holds("it is the one picked", (root) => root.isShown("minus takes one")),
				sends("ran", RAN),
				shows(byTag("tutuca-app"), { attrs: { name: "run 2: minus takes one" } }),
				// One the source has no more gives way to the first, and one it never had is none.
				sends("ran", { ...RAN, titles: ["plus adds one", "starts at zero"] }),
				shows(byTag("tutuca-app"), { attrs: { name: "run 3: plus adds one" } }),
				sends("showStory", { title: "no such story" }),
				shows(byTag("tutuca-app"), { attrs: { name: "run 3: plus adds one" } }),
			],
		}),
		story("what carrying the state did is said, until another run or another story", {
			make: () => playgroundSpec.make(),
			acts: [
				sends("ran", RAN),
				showsNo(byAttr("class", "carried")),
				sends("carried", { changes: ["step is new: it starts at its default"] }),
				shows(byText("step is new: it starts at its default")),
				sends("ran", RAN),
				showsNo(byAttr("class", "carried")),
				sends("carried", { changes: ["count is gone"] }),
				sends("showStory", { title: "minus takes one" }),
				showsNo(byAttr("class", "carried")),
			],
		}),
		story("the tabs say how the stories went and what lint found, and show them", {
			make: () => playgroundSpec.make(),
			acts: [
				shows(byText("No stories: the example says no book."), { count: 1 }),
				shows(byText("Lint found nothing wrong."), { count: 1 }),
				sends("ran", RAN),
				clicks(byRole("button", "Stories 1/2")),
				holds("the stories are looked at", (root) => root.tab === "stories"),
				shows(byAttr("class", "story ok"), { count: 1 }),
				shows(byAttr("class", "story failed"), { count: 1 }),
				shows(byAttr("class", "skipped"), { text: "2. holds: it is negative" }),
				shows(byText("Nothing shown is the text")),
				clicks(byRole("button", "Lint 1")),
				shows(byAttr("class", "error"), { count: 1 }),
				shows(byText("no field named cuont")),
				shows(byAttr("class", "panel app"), { attrs: { hidden: true } }),
				holds("the app is still there", (root) => root.appName === "run 1: plus adds one"),
			],
		}),
		story("a source that fails says why, and what ran before stays", {
			make: () => playgroundSpec.make(),
			acts: [
				sends("ran", RAN),
				sends("failed", { why: "SyntaxError: Unexpected token" }),
				shows(byRole("alert"), { text: "SyntaxError: Unexpected token" }),
				shows(byTag("tutuca-app"), { attrs: { name: "run 1: plus adds one" } }),
				shows(byRole("button", "Stories 1/2")),
				sends("ran", RAN_APP),
				showsNo(byRole("alert")),
				shows(byTag("tutuca-app"), { attrs: { name: "run 2: App" } }),
			],
		}),
		story("the code is hidden and shown", {
			make: () => playgroundSpec.make(),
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

test("a story's run and a lint issue are said as values", () => {
	const broken = component({ name: "Broken", model: Schema.Struct({ count: Schema.Int }) }).make({
		view: html.tags.button({ "on:click": send("inc") }, field("cuont")),
	});
	const stories = book("Broken", {
		stories: [
			story("shows zero", {
				make: () => broken.make(),
				acts: [shows(byRole("button")), shows(byText("0"))],
			}),
		],
	});
	const example = new Example({ root: broken.make(), specs: [broken], book: stories });
	const [said] = example.runStories().map(storySaid);
	assert.equal(said.title, "shows zero");
	assert.equal(said.ok, false);
	assert.equal(said.acts.at(-1).outcome, "skipped");
	assert.ok(said.acts.some((act) => act.outcome === "failed" && act.why !== ""));
	const issues = example.lint().map(issueSaid);
	assert.ok(issues.length > 0);
	for (const issue of issues) {
		assert.deepEqual(Object.keys(issue), ["level", "place", "message"]);
		assert.match(issue.place, /^Broken/);
	}
	// What is said is what the component holds.
	const run = storyRunSpec.make(said);
	assert.deepEqual(run.acts, said.acts);
});

test("its look is the text of a stylesheet", () => {
	assert.match(playgroundStyles, /:host \{/);
});
