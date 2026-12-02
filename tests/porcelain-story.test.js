import assert from "node:assert/strict";
import { test } from "node:test";
import { Ask } from "../src/ask.js";
import {
	Answers,
	Applies,
	Asks,
	Book,
	Elapses,
	Fires,
	Holds,
	Inside,
	Receives,
	Sends,
	Shows,
	ShowsNo,
	Story,
} from "../src/extra/story.js";
import { Message } from "../src/message.js";
import { FieldStep, Path } from "../src/path.js";
import {
	answers,
	applies,
	asks,
	book,
	byAttr,
	byLabel,
	byPlaceholder,
	byRole,
	byTag,
	byText,
	checks,
	clicks,
	elapses,
	fires,
	holds,
	inside,
	nth,
	presses,
	receives,
	sends,
	shows,
	showsNo,
	story,
	types,
	within,
} from "../src/porcelain/story.js";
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

test("what is expected written short, and a story and a book", () => {
	const box = byPlaceholder("Add one");
	assert.deepEqual(shows(box, { value: "milk" }), new Shows(box, { value: "milk" }));
	assert.deepEqual(shows(box), new Shows(box));
	assert.deepEqual(showsNo(box), new ShowsNo(box));
	const isEmpty = (root) => root.items.length === 0;
	assert.deepEqual(holds("it is empty", isEmpty), new Holds("it is empty", isEmpty));
	assert.deepEqual(receives("saved", { id: 3 }), new Receives(new Message("saved", { id: 3 })));
	assert.deepEqual(receives(new Message("saved")), new Receives(new Message("saved")));
	assert.deepEqual(asks("now", { zone: "utc" }), new Asks("now", { zone: "utc" }));
	assert.deepEqual(asks("now"), new Asks("now"));
	const make = () => null;
	const one = story("one", { make, acts: [elapses(1)] });
	assert.ok(one instanceof Story);
	assert.equal(one.acts.length, 1);
	const all = book("All", { stories: [one] });
	assert.ok(all instanceof Book);
	assert.equal(one.fullTitle, "All › one");
	assert.deepEqual(book("None").stories, []);
});
