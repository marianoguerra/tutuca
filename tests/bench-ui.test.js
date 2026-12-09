import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleOf } from "../src/bench/example.js";
import { Subject } from "../src/bench/subject.js";
import {
	BENCH_TABS,
	BenchAsk,
	benchScope,
	benchSpecs,
	benchStyles,
	placeStyles,
	storybookSpec,
} from "../src/bench/ui.js";
import { check } from "../src/extra/explore.js";
import { lint } from "../src/extra/lint.js";
import { TextTarget } from "../src/extra/to-html.js";
import { answer, registerAnswerers } from "../src/porcelain/app.js";
import { defineViews } from "../src/porcelain/component.js";
import {
	answers,
	asks,
	book,
	byAttr,
	byRole,
	byTag,
	byText,
	clicks,
	fires,
	has,
	holds,
	receives,
	sends,
	shows,
	showsNo,
	start,
	story,
} from "../src/porcelain/story.js";
import { jarModule } from "./bench-jar.js";

const target = () => defineViews(new TextTarget("dom"), benchSpecs);
// A bench with a jar on it: who answers what it asks is the jar's subject, in memory. It is
// told there is a subject as whoever has one tells it.
const benchWith =
	(options = {}) =>
	() => {
		const scope = benchScope();
		const root = scope.make("Bench");
		const subject = new Subject(exampleOf(jarModule(options))).start();
		registerAnswerers(root, [answer(BenchAsk, ({ op, args }) => subject.perform(op, args))]);
		return root;
	};
const onIt = sends("subject", { stage: 1 });

const benchBook = book("Bench", {
	target,
	stories: [
		story("nothing on it, there is no place and nothing to step through", {
			make: benchWith(),
			acts: [
				showsNo(byTag("tutuca-app")),
				showsNo(byAttr("class", "stepper")),
				showsNo(byRole("button", "Stories")),
			],
		}),
		story("what is on it is shown: the story, its acts, and how the book's stories went", {
			make: benchWith(),
			acts: [
				onIt,
				shows(byTag("tutuca-app"), { attrs: { name: "stage 1" } }),
				shows(byTag("option"), { count: 2 }),
				shows(byAttr("class", "at"), { text: "2 of 2" }),
				// With no page, what is shown is its text.
				shows(byAttr("class", "text")),
				shows(byRole("button", "Stories 2/2")),
				has({ shown: "a cookie is added", level: "tree", cursor: 2 }),
			],
		}),
		story("the acts are stepped back through and taken again", {
			make: benchWith(),
			acts: [
				onIt,
				clicks(byRole("button", "◀")),
				shows(byAttr("class", "at"), { text: "1 of 2" }),
				shows(byAttr("class", "pending"), { count: 1 }),
				clicks(byRole("button", "⏮")),
				has({ cursor: 0 }),
				clicks(byRole("button", "▶")),
				has({ cursor: 1 }),
				clicks(byRole("button", "⏭")),
				has({ cursor: 2 }),
			],
		}),
		story("another story is picked, in the list and among the stories as they ran", {
			make: benchWith(),
			acts: [
				onIt,
				fires(byTag("select"), "change", { value: "it starts with three" }),
				has({ shown: "it starts with three" }),
				clicks(byRole("button", "Stories 2/2")),
				has({ tab: "stories" }),
				shows(byAttr("class", "story ok"), { count: 2 }),
				clicks(byRole("button", "✓ a cookie is added")),
				has({ shown: "a cookie is added", tab: "stage" }),
				// One the book doesn't have is none.
				sends("showStory", { title: "no such story" }),
				has({ shown: "a cookie is added", failure: "" }),
			],
		}),
		story("the panels are hidden, not gone: the stage stays where it is", {
			make: benchWith(),
			acts: [
				onIt,
				clicks(byRole("button", "State")),
				shows(byAttr("class", "panel stage"), { attrs: { hidden: true } }),
				shows(byText("always holds: there are no fewer than none")),
				clicks(byRole("button", "Records")),
				clicks(byRole("button", "Lint")),
				shows(byText("Lint found nothing wrong.")),
				holds("every panel has a name", (root) => BENCH_TABS.includes(root.tab)),
			],
		}),
		story("exploring finds what breaks a rule, and what it found is kept as a story", {
			make: benchWith({ planted: true }),
			acts: [
				onIt,
				clicks(byRole("button", "Explore")),
				clicks(byRole("button", "Explore every way")),
				shows(byAttr("class", "story failed"), { count: 1 }),
				clicks(byRole("button", "Keep it as a story")),
				has({ tab: "stage", ok: false }),
				shows(byTag("option"), { count: 3 }),
				holds("it is the one on the stage", (root) => root.shown.startsWith("found 1: ")),
			],
		}),
		story("what the stories never did is said", {
			make: benchWith(),
			acts: [
				onIt,
				clicks(byRole("button", "Explore")),
				shows(byText("Never happened")),
				clicks(byRole("button", "Explore at random")),
				shows(byText("random: nothing wrong in 100 runs")),
			],
		}),
		story("why what was asked failed is said, until something is done", {
			make: benchWith(),
			acts: [
				onIt,
				sends("failed", { why: "SyntaxError: Unexpected token" }),
				shows(byRole("alert"), { text: "SyntaxError: Unexpected token" }),
				sends("look"),
				showsNo(byRole("alert")),
			],
		}),
	],
});
// With nobody answering, what a bench asks is seen and answered by the story itself.
const askedBook = book("Bench, asking", {
	target,
	stories: [
		story("each thing done is asked of whoever has the subject", {
			start: start("Bench"),
			acts: [
				sends("step"),
				asks(BenchAsk, { op: "step", args: {} }),
				answers(BenchAsk).error(new Error("Nothing is on the bench")),
				shows(byRole("alert"), { text: "Nothing is on the bench" }),
				sends("answer", { ask: "clock/Now", outcome: "ok" }),
				asks(BenchAsk, { op: "answer", args: { ask: "clock/Now", outcome: "ok", text: "" } }),
			],
		}),
	],
	scope: benchScope(),
	hold: [BenchAsk],
});

for (const told of [...benchBook.stories, ...askedBook.stories])
	test(told.fullTitle, () => void told.check());

test("the bench's book, checked in memory: every story, and nothing breaks", () => {
	const report = check(benchBook);
	assert.equal(report.verdict, "ok", String(report));
});

const BOOKS = [
	{ title: "Counters", src: "counters.js" },
	{ title: "Kanban", src: "kanban.js" },
];
const storybookBook = book("Storybook", {
	target,
	stories: [
		story("the books are listed, the first is open, and opening one asks for it", {
			make: () => {
				const scope = benchScope();
				return scope.make("Storybook", { bench: scope.make("Bench") });
			},
			acts: [
				sends("listed", { books: BOOKS }),
				receives({ name: "bookWanted", args: { src: "counters.js" } }),
				shows(byAttr("class", "book current"), { text: "Counters" }),
				clicks(byRole("button", "Kanban")),
				receives({ name: "bookWanted", args: { src: "kanban.js" } }),
				shows(byAttr("class", "book current"), { text: "Kanban" }),
				sends("open", { src: "no such book" }),
				has({ open: "kanban.js" }),
			],
		}),
	],
});
for (const told of storybookBook.stories) test(told.fullTitle, () => void told.check());

test("lint finds nothing wrong in the bench's own views", () => {
	assert.deepEqual(lint(target()).map(String), []);
});

test("its look is the text of stylesheets", () => {
	assert.match(benchStyles, /\.bench \{/);
	assert.match(placeStyles, /:host \{/);
	assert.equal(storybookSpec.name, "Storybook");
});
