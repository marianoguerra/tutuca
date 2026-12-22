import assert from "node:assert/strict";
import { test } from "node:test";
import { Ask } from "../src/ask.js";
import {
	Answering,
	Events,
	Messages,
	MOVE_KINDS,
	NamedMove,
	Time,
	Weighted,
	When,
} from "../src/extra/moves.js";
import { Book, STORY_KINDS, Story } from "../src/extra/story.js";
import {
	Answers,
	Applies,
	Arrives,
	Asks,
	Changes,
	Elapses,
	Fires,
	Has,
	Holds,
	Inside,
	Makes,
	NamedStart,
	Names,
	Queries,
	Receives,
	Sends,
	Shows,
	ShowsNo,
} from "../src/extra/story-acts.js";
import {
	Agrees,
	Always,
	CanAlways,
	EndsClean,
	Handled,
	LeadsTo,
	Never,
	OnlyAfter,
} from "../src/extra/story-rules.js";
import { Vocabulary } from "../src/extra/vocabulary.js";
import { Message } from "../src/message.js";
import { FieldStep, Path } from "../src/path.js";
import { index, key, path } from "../src/porcelain/path.js";
import * as porcelain from "../src/porcelain/story.js";

const {
	agrees,
	always,
	answers,
	anyAnswer,
	anyEvent,
	anyMessage,
	anyTimer,
	applies,
	arrives,
	asks,
	book,
	byAttr,
	byLabel,
	byPlaceholder,
	byRole,
	byTag,
	byText,
	canAlways,
	changes,
	checks,
	clicks,
	elapses,
	endsClean,
	fires,
	handled,
	has,
	holds,
	inside,
	leadsTo,
	move,
	never,
	nth,
	onlyAfter,
	presses,
	queries,
	receives,
	sends,
	shows,
	showsNo,
	sourceOf,
	start,
	story,
	types,
	weighted,
	when,
	within,
} = porcelain;

import {
	ByAttr,
	ByLabel,
	ByPlaceholder,
	ByRole,
	ByTag,
	ByText,
	Nth,
	Within,
} from "../src/util/find.js";

test("locators written short", () => {
	assert.deepEqual(byRole("button", "Add"), new ByRole("button", { name: "Add" }));
	assert.deepEqual(byRole("list"), new ByRole("list"));
	assert.deepEqual(byLabel("Email"), new ByLabel("Email"));
	assert.deepEqual(byText(/left$/), new ByText(/left$/));
	assert.deepEqual(byPlaceholder("Search"), new ByPlaceholder("Search"));
	assert.deepEqual(byAttr("data-id", "3"), new ByAttr("data-id", "3"));
	assert.deepEqual(byAttr("checked"), new ByAttr("checked"));
	assert.deepEqual(byTag("li"), new ByTag("li"));
	assert.deepEqual(
		within(byTag("li"), byRole("checkbox")),
		new Within(new ByTag("li"), new ByRole("checkbox")),
	);
	assert.deepEqual(nth(byTag("li"), 1), new Nth(new ByTag("li"), 1));
});

test("acts written short", () => {
	const box = byPlaceholder("Add one");
	const at = new Path([new FieldStep("main")]);
	const now = new Ask("now");
	assert.deepEqual(sends("add", { text: "a" }), new Sends(new Message("add", { text: "a" })));
	assert.deepEqual(sends("inc", {}, at), new Sends(new Message("inc"), at));
	assert.deepEqual(sends(new Message("inc")), new Sends(new Message("inc")));
	assert.deepEqual(sends(new Message("inc"), at), new Sends(new Message("inc"), at));
	assert.deepEqual(applies(at, "add", { by: 2 }), new Applies(at, "add", { by: 2 }));
	assert.deepEqual(fires(box, "blur"), new Fires(box, "blur"));
	assert.deepEqual(clicks(box), new Fires(box, "click"));
	assert.deepEqual(types(box, "milk"), new Fires(box, "input", { value: "milk" }));
	assert.deepEqual(presses(box, "Enter"), new Fires(box, "keydown", { key: "Enter" }));
	assert.deepEqual(
		presses(box, "s", { ctrl: true, value: "milk" }),
		new Fires(box, "keydown", { key: "s", ctrl: true, value: "milk" }),
	);
	assert.deepEqual(checks(box), new Fires(box, "change", { checked: true }));
	assert.deepEqual(checks(box, false), new Fires(box, "change", { checked: false }));
	assert.deepEqual(elapses(300), new Elapses(300));
	assert.deepEqual(answers(now).ok("12:00"), new Answers(now, "ok", "12:00"));
	const error = new Error("No");
	assert.deepEqual(answers(now).error(error), new Answers(now, "error", error));
	assert.deepEqual(answers("now").unhandled(), new Answers("now", "unhandled"));
	assert.deepEqual(
		inside(byTag("li"), clicks(box), [shows(box)]),
		new Inside(new ByTag("li"), [clicks(box), shows(box)]),
	);
});

test("what is expected written short", () => {
	const box = byPlaceholder("Add one");
	const at = new Path([new FieldStep("main")]);
	assert.deepEqual(shows(box, { value: "milk" }), new Shows(box, { value: "milk" }));
	assert.deepEqual(shows(box), new Shows(box));
	assert.deepEqual(showsNo(box), new ShowsNo(box));
	assert.deepEqual(has({ count: 1 }), new Has({ count: 1 }));
	assert.deepEqual(has({ count: 1 }, at), new Has({ count: 1 }, at));
	assert.deepEqual(queries("total", 3), new Queries("total", 3));
	assert.deepEqual(
		queries("priceOf", 3, { path: at, args: ["tea"] }),
		new Queries("priceOf", 3, { path: at, args: ["tea"] }),
	);
	assert.deepEqual(holds("it is empty"), new Holds("it is empty"));
	assert.deepEqual(changes("it only grows"), new Changes("it only grows"));
	assert.deepEqual(receives("saved", { id: 3 }), new Receives(new Message("saved", { id: 3 })));
	assert.deepEqual(receives(new Message("saved")), new Receives(new Message("saved")));
	assert.deepEqual(asks("now", { zone: "utc" }), new Asks("now", { zone: "utc" }));
	assert.deepEqual(asks("now"), new Asks("now"));
	assert.deepEqual(arrives("add"), new Arrives("add"));
	assert.deepEqual(arrives("add", at), new Arrives("add", at));
});

test("rules and moves written short", () => {
	const empty = has({ items: [] });
	const full = has({ full: true });
	assert.deepEqual(always(empty), new Always(empty));
	assert.deepEqual(never(empty), new Never(empty));
	assert.deepEqual(leadsTo(empty, full), new LeadsTo(empty, full));
	assert.deepEqual(leadsTo(empty, full, { steps: 3 }), new LeadsTo(empty, full, { steps: 3 }));
	assert.deepEqual(onlyAfter(full, empty), new OnlyAfter(full, empty));
	assert.deepEqual(canAlways(empty), new CanAlways(empty));
	assert.deepEqual(agrees(), new Agrees());
	assert.deepEqual(agrees(start("Cart"), "titles"), new Agrees(new Makes("Cart"), "titles"));
	assert.deepEqual(handled(), new Handled());
	assert.deepEqual(endsClean(), new EndsClean());
	assert.deepEqual(start("Cart", { status: "new" }), new Makes("Cart", { status: "new" }));
	assert.deepEqual(start({ name: "Cart" }), new Makes("Cart"));
	assert.deepEqual(anyMessage(), new Messages());
	assert.deepEqual(anyMessage("Cart", "Item"), new Messages(["Cart", "Item"]));
	assert.deepEqual(anyEvent("click"), new Events(["click"]));
	assert.deepEqual(anyAnswer(), new Answering());
	assert.deepEqual(anyTimer(), new Time());
	assert.deepEqual(
		weighted([3, anyEvent()], [1, anyTimer()]),
		new Weighted([new Events(), new Time()], [3, 1]),
	);
	assert.deepEqual(when(empty, anyEvent()), new When(empty, new Events()));
	assert.deepEqual(move("adds tea"), new NamedMove("adds tea"));
});

test("a story and a book hold only data: what was written with a function is named", () => {
	const make = () => ({ items: [] });
	const isEmpty = (root) => root.items.length === 0;
	const grows = (before, after) => after.items.length >= before.items.length;
	const titles = (root) => root.items.map((item) => item.title);
	const addsTea = () => sends("add", { title: "tea" });
	const one = story("one", {
		make,
		values: { n: 1 },
		acts: [elapses(1), [holds("it is empty", isEmpty)]],
		rules: [agrees(null, "by titles", titles)],
	});
	assert.ok(one instanceof Story);
	assert.equal(one.acts.length, 2);
	assert.deepEqual(one.start, new NamedStart("one", { n: 1 }));
	assert.equal(typeof one.acts[1].name, "string");
	assert.equal(one.names.starts.one, make);
	const target = () => null;
	const on = { saved: () => {} };
	const all = book("All", {
		target,
		on,
		stories: [one, story("made", { start: start("Cart") })],
		rules: [always(changes("it only grows", grows))],
		moves: [move("adds tea", addsTea)],
		bounds: holds("it is small", isEmpty),
		names: { checks: { "said apart": isEmpty } },
	});
	assert.ok(all instanceof Book);
	assert.equal(one.fullTitle, "All › one");
	assert.ok(all.names instanceof Names);
	assert.deepEqual(all.names.starts, { one: make });
	assert.deepEqual(all.names.checks, {
		"said apart": isEmpty,
		"it is empty": isEmpty,
		"it only grows": grows,
		"it is small": isEmpty,
	});
	assert.deepEqual(all.names.views, { "by titles": titles });
	assert.deepEqual(all.names.moves, { "adds tea": addsTea });
	assert.equal(all.names.target, target);
	assert.deepEqual(all.names.on, on);
	assert.deepEqual(book("None").stories, []);
	// What nobody gave a function for has to be named: the book says what isn't.
	assert.throws(
		() => book("Lost", { stories: [story("s", { make, acts: [holds("nobody said")] })] }),
		/Lost: nothing is named "nobody said" among the checks/,
	);
});

test("two things of one name written with two functions are told apart", () => {
	const first = () => 1;
	const second = () => 2;
	const yes = () => true;
	const no = () => false;
	const all = book("All", {
		stories: [
			story("same", { make: first, acts: [holds("it holds", yes)] }),
			story("same", { make: second, acts: [holds("it holds", no)] }),
			story("other", { make: first, acts: [holds("it holds", yes)] }),
		],
	});
	assert.deepEqual(
		all.stories.map((one) => one.start.name),
		["same", "same (2)", "other"],
	);
	assert.deepEqual(all.names.starts, { same: first, "same (2)": second, other: first });
	assert.deepEqual(
		all.stories.map((one) => one.acts[0].name),
		["it holds", "same: it holds", "it holds"],
	);
	assert.deepEqual(all.names.checks, { "it holds": yes, "same: it holds": no });
});

test("anything a story is made of is written as it is written short, and reads the same", () => {
	const box = byPlaceholder("Add one");
	const at = path(index("items", 0), "main", key("byId", "a"));
	const written = story("everything", {
		start: start("Cart", { status: "new" }),
		acts: [
			sends("add", { text: "a" }),
			sends("inc", {}, at),
			applies(at, "add", { by: 2 }),
			applies(at, "reset"),
			fires(box, "blur"),
			fires(box, "wheel", { delta: 3 }),
			clicks(byRole("button", "Add")),
			types(byLabel("Email"), "a@b.c"),
			presses(box, "Enter", { value: "milk" }),
			presses(box, "s", { ctrl: true }),
			checks(nth(byTag("input"), 1)),
			checks(within(byTag("li"), byRole("checkbox")), false),
			elapses(300),
			answers("save").ok({ id: 3 }),
			answers("save").ok(),
			answers("save").error(new Error("No")),
			answers("save").unhandled(),
			inside(byTag("li"), [shows(byText(/^milk/i)), clicks(byAttr("data-id", "3"))]),
			shows(box, { value: "milk", text: "", attrs: { class: "on" }, count: 2 }),
			shows(byAttr("checked")),
			showsNo(byText("tea")),
			has({ count: 1 }),
			has({ count: 1 }, at),
			queries("total", 3),
			queries("priceOf", 3, { path: at, args: ["tea"] }),
			holds("it is empty"),
			receives("saved", { id: 3 }),
			receives("saved"),
			asks("now", { zone: "utc" }),
			asks("now"),
			arrives("add"),
			arrives("add", at),
		],
		rules: [
			always(changes("it only grows")),
			never(has({ count: -1 })),
			leadsTo(asks("save"), shows(byText("saved")), { ms: 500 }),
			leadsTo(asks("save"), shows(byText("saved"))),
			onlyAfter(shows(byText("saved")), asks("save")),
			canAlways(has({ items: [] })),
			agrees(),
			agrees(start("Cart"), "by titles"),
			agrees(new NamedStart("one", { n: 1 })),
			handled(),
			endsClean(),
		],
		expect: never(has({ count: 4 })),
	});
	const source = sourceOf(written);
	assert.match(
		source,
		/^story\("everything", \{\n\tstart: start\("Cart", \{ status: "new" \}\),\n\tacts: \[\n\t\tsends\("add", \{ text: "a" \}\),\n/,
	);
	assert.ok(
		source.includes('\t\tpresses(byPlaceholder("Add one"), "Enter", { value: "milk" }),\n'),
	);
	assert.ok(source.includes('\t\tanswers("save").error(new Error("No")),\n'));
	assert.ok(
		source.includes('\t\tsends("inc", {}, path(index("items", 0), "main", key("byId", "a"))),\n'),
	);
	assert.ok(source.includes("\texpect: never(has({ count: 4 })),\n"));
	const scope = { ...porcelain, path, index, key, NamedStart };
	const evaluate = (text) =>
		// biome-ignore lint/nursery/noImpliedEval: what was written is read as it would be in a file
		new Function(...Object.keys(scope), `return ${text};`)(...Object.values(scope));
	const back = evaluate(source);
	assert.equal(sourceOf(back), source);
	const vocabulary = new Vocabulary([...STORY_KINDS, ...MOVE_KINDS]);
	assert.deepEqual(vocabulary.said(back), vocabulary.said(written));
	// Moves too.
	const moves = weighted(
		[3, anyMessage("Cart")],
		[2, anyEvent()],
		[1, when(has({ status: "saving" }), anyAnswer())],
		[1, anyTimer()],
		[1, move("adds tea")],
	);
	assert.equal(
		sourceOf(moves),
		'weighted([3, anyMessage("Cart")], [2, anyEvent()], [1, when(has({ status: "saving" }), anyAnswer())], [1, anyTimer()], [1, move("adds tea")])',
	);
	assert.deepEqual(vocabulary.said(evaluate(sourceOf(moves))), vocabulary.said(moves));
	assert.throws(() => sourceOf({}), /No way to write a Object/);
});
