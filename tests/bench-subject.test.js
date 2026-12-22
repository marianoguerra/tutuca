import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleOf } from "../src/bench/example.js";
import { Subject } from "../src/bench/subject.js";
import { ComponentScope } from "../src/component.js";
import { answer } from "../src/porcelain/app.js";
import { infoOf } from "../src/record.js";
import { jarModule, WhatTime } from "./bench-jar.js";

const subjectOf = (options = {}, given = {}) => {
	const subject = new Subject(exampleOf(jarModule(options)), given);
	return subject.start();
};
const shown = (subject) => subject.said().text;

test("a subject is the first story of its book, every act taken, shown as text", () => {
	const subject = subjectOf();
	const said = subject.said();
	assert.deepEqual(said.titles, ["a cookie is added", "it starts with three"]);
	assert.equal(said.shown, "a cookie is added");
	assert.equal(said.level, "tree");
	assert.equal(said.cursor, 2);
	assert.deepEqual(
		said.acts.map((act) => act.outcome),
		["ok", "ok"],
	);
	assert.equal(said.ok, true);
	assert.match(said.text, /<span class="cookies">1<\/span>/);
	assert.deepEqual(JSON.parse(said.state), { $: "Jar", cookies: 1, time: "no time" });
	assert.deepEqual(
		said.stories.map((story) => [story.title, story.ok]),
		[
			["a cookie is added", true],
			["it starts with three", true],
		],
	);
	assert.deepEqual(said.issues, []);
	// All of it is data: what a bench holds, and what goes over a wire.
	assert.deepEqual(JSON.parse(JSON.stringify(said)), said);
	subject.leave();
});

test("it is stepped back and forwards, and what is done by hand is the next act", () => {
	const subject = subjectOf();
	assert.equal(subject.perform("back").cursor, 1);
	assert.equal(subject.perform("back").cursor, 0);
	assert.match(shown(subject), /"cookies">0</);
	assert.equal(subject.said().acts[0].outcome, "pending");
	assert.equal(subject.perform("step").cursor, 1);
	assert.match(shown(subject), /"cookies">1</);
	// What is done now takes the place of what was after it.
	subject.perform("send", { name: "add", args: {} });
	const said = subject.said();
	assert.equal(said.cursor, 2);
	assert.match(said.acts[1].text, /sends add/);
	assert.match(said.text, /"cookies">2</);
	assert.match(said.source, /sends\("add"/);
	assert.equal(subject.isTouched, true);
	assert.equal(subject.perform("restart").cursor, 0);
	assert.equal(subject.perform("play").cursor, 2);
	subject.leave();
});

test("another story is started, and one the book doesn't have is refused", () => {
	const subject = subjectOf();
	const said = subject.perform("start", { title: "it starts with three" });
	assert.equal(said.shown, "it starts with three");
	assert.match(said.text, /"cookies">3</);
	assert.throws(() => subject.perform("start", { title: "no such story" }), /no such story/);
	assert.throws(() => subject.perform("juggle"), /juggle/);
	subject.leave();
});

test("what it asks waits to be answered by hand, and time is let pass", () => {
	const subject = subjectOf();
	let said = subject.perform("send", { name: "tell", args: {} });
	assert.deepEqual(
		said.asked.map((one) => one.ask),
		["clock/Now"],
	);
	assert.deepEqual(said.timers, [500]);
	said = subject.perform("answer", { ask: "clock/Now", outcome: "ok", text: '"noon"' });
	assert.deepEqual(said.asked, []);
	assert.match(said.text, /"time">noon</);
	assert.match(said.acts.at(-1).text, /answers clock\/Now/);
	// Unanswered, it is too late once the time it waits passed.
	subject.perform("send", { name: "tell", args: {} });
	said = subject.perform("letPass");
	assert.match(said.text, /"time">too late</);
	assert.match(said.acts.at(-1).text, /500/);
	subject.leave();
});

test("live, time passes by itself once something waits for it, and is an act", () => {
	const subject = subjectOf({}, { live: true });
	assert.equal(subject.isWaiting, false);
	assert.equal(subject.tick(50), false);
	subject.perform("holding", { on: true });
	subject.perform("send", { name: "tell", args: {} });
	assert.equal(subject.isWaiting, true);
	assert.equal(subject.tick(200), false);
	assert.equal(subject.tick(300), true);
	const said = subject.said();
	assert.match(said.text, /"time">too late</);
	assert.match(said.acts.at(-1).text, /500/);
	assert.equal(subject.isWaiting, false);
	subject.leave();
});

test("live, an ask somebody answers is theirs once the acts are done; held, it waits", async () => {
	// With no book, what is on the bench is the example's own root, made in its scope.
	const module = jarModule({ withBook: false });
	const scope = new ComponentScope("jar");
	scope.registerComponent(module.default.specs[0]);
	scope.registerAskHandler(WhatTime, () => Promise.resolve("noon"));
	const example = exampleOf({ default: { ...module.default, root: scope.make("Jar") } });
	const turns = [];
	const subject = new Subject(example, { live: true, requestTurn: (run) => turns.push(run) });
	subject.start();
	let changed = 0;
	subject.onChange = () => changed++;
	assert.deepEqual(subject.perform("send", { name: "tell", args: {} }).asked, []);
	// The answer comes later, and takes its turn when it is given one.
	await new Promise((resolve) => setTimeout(resolve, 5));
	while (turns.length > 0) turns.shift()();
	assert.match(subject.said().text, /"time">noon</);
	assert.equal(changed, 1);
	subject.perform("holding", { on: true });
	assert.equal(subject.perform("send", { name: "tell", args: {} }).asked.length, 1);
	subject.leave();
});

test("the rules of the book are held to what is done by hand", () => {
	const subject = subjectOf({ planted: true });
	subject.perform("restart");
	const said = subject.perform("send", { name: "take", args: {} });
	assert.equal(said.ok, false);
	assert.equal(said.rules[0].broken, true);
	assert.match(said.acts.at(-1).why, /no fewer than none/);
	subject.leave();
});

test("exploring finds what the stories don't, and what it found is kept as a story", () => {
	const subject = subjectOf({ planted: true });
	let said = subject.perform("explore", { mode: "exhaustive" });
	const [found] = said.explorations;
	assert.equal(found.ok, false);
	assert.match(found.text, /no fewer than none/);
	assert.match(found.source, /story\(/);
	said = subject.perform("keep", { mode: "exhaustive" });
	assert.equal(said.titles.length, 3);
	assert.match(said.shown, /^found 1: /);
	assert.equal(said.ok, false);
	// With nothing planted, nothing is found, and what the stories never did is said.
	const sound = subjectOf();
	said = sound.perform("explore", { mode: "random" });
	assert.equal(said.explorations[0].ok, true);
	assert.ok(said.covered.length > 0);
	assert.match(said.missing.join("\n"), /take/);
	subject.leave();
	sound.leave();
});

test("an example with no book is one story: its root, as it is", () => {
	const subject = subjectOf({ withBook: false });
	const said = subject.said();
	assert.deepEqual(said.titles, ["App"]);
	assert.deepEqual(said.acts, []);
	assert.deepEqual(said.rules, []);
	assert.match(said.text, /"cookies">0</);
	subject.leave();
});

test("it goes on from a root it is given, with no acts of its own", () => {
	const before = subjectOf();
	before.perform("send", { name: "add", args: {} });
	// Another example of the same source: what was left is carried to its components.
	const example = exampleOf(jarModule());
	const subject = new Subject(example);
	const from = { root: before.driver.root, example: before.example };
	subject.start("a cookie is added", example.start("a cookie is added", from));
	const said = subject.said();
	assert.equal(said.carried, true);
	assert.deepEqual(said.changes, []);
	assert.deepEqual(said.acts, []);
	assert.match(said.text, /"cookies">2</);
	before.leave();
	subject.leave();
});

test("nothing on it, nothing is done", () => {
	const subject = new Subject(exampleOf(jarModule()));
	assert.throws(() => subject.perform("step"), /Nothing is on the bench/);
});

// The jar in a scope of its own, with who answers it said by the example.
const askingExample = () => {
	const module = jarModule({ withBook: false });
	const scope = new ComponentScope("jar");
	scope.registerComponent(module.default.specs[0]);
	const asks = [answer(WhatTime, () => "noon")];
	return exampleOf({ default: { ...module.default, root: scope.make("Jar"), asks } });
};

test("an example's own answerers answer it at every run of it, and are gone after", () => {
	const example = askingExample();
	const subject = new Subject(example, { live: true }).start();
	subject.perform("send", { name: "tell", args: {} });
	subject.perform("back");
	subject.perform("restart");
	subject.perform("send", { name: "tell", args: {} });
	assert.match(subject.said().text, /"time">noon</);
	subject.leave();
	const { scope } = infoOf(example.root);
	assert.equal(scope.askHandlerFor(WhatTime), null);
});

test("let pass, time goes to the first thing that waits, whatever passed already", () => {
	const subject = subjectOf({}, { live: true });
	subject.perform("holding", { on: true });
	subject.perform("send", { name: "tell", args: {} });
	subject.tick(200);
	assert.equal(subject.perform("letPass").now, 500);
	subject.leave();
});
